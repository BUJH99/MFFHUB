import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STUDIO_IMAGE_MAX_BYTES, type StudioAssetChanges } from '../../packages/data/src/syncStudioTypes';
import { getOption, hasFlag } from '../cli/arguments';
import { collectDoctorChecks } from '../cli/diagnostics';
import { openTarget, ROOT } from '../cli/runtime';
import {
  AssetInputError, applySheetAssetOverride, readAssetOverrides, revertAssetOverride, validateSheetSource,
  writeAssetOverrides, type ApplySheetAssetParams,
} from '../assets/overrides';
import { isMissing, PUBLIC_ROOT, resolveInside, SHEET_LIBRARY, UnsafePathError, workspacePath } from '../assets/files';
import {
  getReviewManifestDetail, getStudioAssetEditKey, getStudioOverview, getStudioReviews, getUnifiedAssetById, invalidateStudioIndexCache,
  isStudioAssetCategory, queryUnifiedAssets, searchOverrideTargets,
} from './catalogIndex';
import { saveStudioAsset, STUDIO_IMAGE_FILENAME, STUDIO_IMAGES_DIR, StudioAssetConflict } from './assetEdits';
import { createStudioJobRunner, isStudioJobName, JobConflictError } from './jobRunner';

const LOCAL_ORIGIN = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/;
const LOCAL_HOST = /^(127\.0\.0\.1|localhost)(:\d+)?$/;
const MAX_BODY = 1024 * 1024;
const MAX_EDIT_BODY = Math.ceil(STUDIO_IMAGE_MAX_BYTES / 3) * 4 + 4096;
const WEB_OUT = 'apps/web/out';
const DEV_URL = 'http://127.0.0.1:3700/sync';
const mimeTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.json': 'application/json; charset=utf-8', '.map': 'application/json',
  '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.svg': 'image/svg+xml', '.avif': 'image/avif', '.ico': 'image/x-icon',
};

class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

function sendJson(response: ServerResponse, status: number, data: unknown) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(data));
}

function redirect(response: ServerResponse, location: string) {
  response.writeHead(302, { Location: location, 'Cache-Control': 'no-store' });
  response.end();
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new HttpError(400, 'Expected a JSON object');
  return value as Record<string, unknown>;
}

async function readBody(request: IncomingMessage, maxBytes = MAX_BODY): Promise<unknown> {
  const tooLarge = maxBytes === MAX_BODY ? 'Request body exceeds 1 MB' : '8MB 이하의 이미지를 선택해 주세요.';
  if (Number(request.headers['content-length']) > maxBytes) {
    request.resume();
    throw new HttpError(413, tooLarge);
  }
  const contentType = request.headers['content-type']?.split(';', 1)[0].trim().toLowerCase();
  if (contentType && contentType !== 'application/json') {
    request.resume();
    throw new HttpError(400, 'Expected application/json');
  }
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of request.iterator({ destroyOnReturn: false }) as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > maxBytes) {
      request.resume();
      throw new HttpError(413, tooLarge);
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'Invalid JSON body');
  }
}

function stringField(body: Record<string, unknown>, key: string): string;
function stringField(body: Record<string, unknown>, key: string, optional: true): string | undefined;
function stringField(body: Record<string, unknown>, key: string, optional = false): string | undefined {
  const value = body[key];
  if (optional && value === undefined) return;
  if (typeof value !== 'string' || !value.trim()) throw new HttpError(400, 'Expected a non-empty ' + key);
  return value;
}

function booleanField(body: Record<string, unknown>, key: string): boolean | undefined {
  const value = body[key];
  if (value === undefined || typeof value === 'boolean') return value;
  throw new HttpError(400, 'Expected a boolean ' + key);
}

function dimension(body: Record<string, unknown>, key: string): number | undefined {
  const value = body[key];
  if (value === undefined) return;
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return value;
  throw new HttpError(400, 'Expected a positive integer ' + key);
}

function overrideParams(value: unknown): ApplySheetAssetParams {
  const body = object(value);
  return {
    sheetPath: stringField(body, 'sheetPath'), sheetCell: stringField(body, 'sheetCell'),
    category: stringField(body, 'category'), label: stringField(body, 'label', true),
    replacesSource: stringField(body, 'replacesSource', true), targetPublicUrl: stringField(body, 'targetPublicUrl', true),
    characterId: stringField(body, 'characterId', true), sheetSha256: stringField(body, 'sheetSha256', true),
    width: dimension(body, 'width'), height: dimension(body, 'height'), format: stringField(body, 'format', true),
  };
}

function studioAssetChanges(value: unknown): StudioAssetChanges {
  const body = object(value);
  const { title, category, image } = body;
  if (title !== undefined && typeof title !== 'string') throw new HttpError(400, '이름을 입력해 주세요.');
  if (category !== undefined && (typeof category !== 'string' || !isStudioAssetCategory(category))) {
    throw new HttpError(400, '등록된 분류를 선택해 주세요.');
  }
  if (image !== undefined && image !== null && typeof image !== 'string') throw new HttpError(400, '이미지 파일을 선택해 주세요.');
  if (title === undefined && category === undefined && image === undefined) throw new HttpError(400, '변경 사항이 없어요.');
  return { title, category, image };
}

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    throw new HttpError(400, 'Invalid URL encoding');
  }
}

async function sendFile(
  root: string, relative: string, request: IncomingMessage, response: ServerResponse, imagesOnly = false, download = false,
): Promise<boolean> {
  const mime = mimeTypes[path.posix.extname(relative).toLowerCase()];
  if (!mime || (imagesOnly && !mime.startsWith('image/'))) return false;
  const file = await workspacePath(root, relative);
  const info = await stat(file).catch((error: unknown) => {
    if (!isMissing(error)) throw error;
  });
  if (!info?.isFile()) return false;
  const filename = encodeURIComponent(path.posix.basename(relative))
    .replace(/['()*]/g, (character) => '%' + character.charCodeAt(0).toString(16).toUpperCase());
  response.writeHead(200, {
    'Content-Type': mime, 'Content-Length': info.size, 'Cache-Control': 'no-cache',
    ...(download ? { 'Content-Disposition': "attachment; filename*=UTF-8''" + filename } : {}),
    ...(mime === 'image/svg+xml' ? { 'Content-Security-Policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'" } : {}),
  });
  if (request.method === 'HEAD') response.end();
  else await pipeline(createReadStream(file), response);
  return true;
}

function errorStatus(error: unknown): number {
  if (error instanceof HttpError) return error.status;
  if (error instanceof JobConflictError || error instanceof StudioAssetConflict) return 409;
  if (error instanceof UnsafePathError || error instanceof AssetInputError) return 400;
  return 500;
}

export async function createStudioServer(options: { root?: string; host?: string; port?: number } = {}) {
  const root = path.resolve(options.root ?? ROOT);
  const host = options.host ?? '127.0.0.1';
  const requestedPort = options.port ?? 3710;
  if (host !== '127.0.0.1' && host !== 'localhost') throw new Error('Studio host must be 127.0.0.1 or localhost');
  if (!Number.isInteger(requestedPort) || requestedPort < 0 || requestedPort > 65535) throw new Error('Invalid Studio port');

  const jobs = createStudioJobRunner(root, invalidateStudioIndexCache);
  const events = new Set<ServerResponse>();
  let writing = false;
  let port = requestedPort;
  let doctor: { expires: number; checks: ReturnType<typeof collectDoctorChecks> } | undefined;

  function doctorChecks() {
    if (!doctor || doctor.expires < Date.now()) {
      doctor = { expires: Date.now() + 15_000, checks: collectDoctorChecks('127.0.0.1', 3700) };
    }
    return doctor.checks;
  }

  async function mutate<T>(action: () => Promise<T>): Promise<T> {
    if (writing || jobs.activeJobId()) throw new JobConflictError('Studio assets are being updated');
    writing = true;
    try {
      const result = await action();
      invalidateStudioIndexCache();
      jobs.publish({ type: 'assets:updated', data: {} });
      return result;
    } finally {
      writing = false;
    }
  }

  function subscribe(response: ServerResponse) {
    response.writeHead(200, {
      'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive',
    });
    response.write(': connected\n\n');
    events.add(response);
    const unlisten = jobs.subscribe(({ type, data }) => {
      if (!response.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`)) response.destroy();
    });
    const heartbeat = setInterval(() => {
      if (!response.write(': heartbeat\n\n')) response.destroy();
    }, 15_000);
    heartbeat.unref();
    response.on('close', () => {
      clearInterval(heartbeat);
      unlisten();
      events.delete(response);
    });
  }

  async function api(request: IncomingMessage, response: ServerResponse, route: string, params: URLSearchParams) {
    if (request.method === 'GET') {
      const query = Object.fromEntries(params);
      if (route === '/health') return sendJson(response, 200, { ok: true, service: 'mff-sync-studio', version: 1, port, activeJobId: jobs.activeJobId() });
      if (route === '/overview') {
        return sendJson(response, 200, await getStudioOverview(root, { ...jobs.snapshot(), doctorChecks: await doctorChecks() }));
      }
      if (route === '/assets') return sendJson(response, 200, await queryUnifiedAssets(root, query));
      if (route.startsWith('/assets/')) {
        const asset = await getUnifiedAssetById(root, decode(route.slice('/assets/'.length)));
        if (!asset) throw new HttpError(404, 'Asset not found');
        return sendJson(response, 200, asset);
      }
      if (route === '/targets') return sendJson(response, 200, await searchOverrideTargets(root, query));
      if (route === '/reviews') return sendJson(response, 200, await getStudioReviews(root));
      if (route.startsWith('/reviews/')) {
        const review = await getReviewManifestDetail(root, decode(route.slice('/reviews/'.length)));
        if (!review) throw new HttpError(404, 'Review not found');
        return sendJson(response, 200, review);
      }
      if (route === '/doctor') return sendJson(response, 200, await doctorChecks());
      if (route === '/jobs') return sendJson(response, 200, jobs.snapshot());
      if (route === '/events') return subscribe(response);
    }

    if (request.method === 'POST') {
      const edit = route.match(/^\/assets\/([^/]+)\/edit$/);
      if (route === '/assets/create' || edit) {
        const body = object(await readBody(request, MAX_EDIT_BODY));
        const changes = studioAssetChanges(body.changes);
        let id = edit ? decode(edit[1]) : '';
        if (edit) {
          const version = body.expectedVersion === null ? null : stringField(body, 'expectedVersion');
          await mutate(async () => {
            const key = await getStudioAssetEditKey(root, id);
            if (!key) throw new HttpError(404, '에셋을 찾을 수 없어요.');
            await saveStudioAsset(root, { key, expectedVersion: version }, changes);
          });
        } else {
          const createId = stringField(body, 'createId');
          id = await mutate(() => saveStudioAsset(root, { createId }, changes));
        }
        return sendJson(response, edit ? 200 : 201, await getUnifiedAssetById(root, id));
      }
      if (route === '/jobs') {
        const body = object(await readBody(request));
        if (!isStudioJobName(body.target)) throw new HttpError(400, 'Unknown job target');
        if (writing) throw new JobConflictError('Studio assets are being updated');
        return sendJson(response, 202, jobs.startJob(body.target, {
          offline: booleanField(body, 'offline'), refresh: booleanField(body, 'refresh'),
        }));
      }
      const cancel = route.match(/^\/jobs\/([^/]+)\/cancel$/);
      if (cancel) {
        const job = await jobs.cancelJob(decode(cancel[1]));
        if (!job) throw new HttpError(404, 'Active job not found');
        return sendJson(response, 200, job);
      }
      if (route === '/overrides/apply') {
        const params = overrideParams(await readBody(request));
        return sendJson(response, 200, await mutate(() => applySheetAssetOverride(root, params)));
      }
      if (route === '/overrides/batch-apply') {
        const value = await readBody(request);
        const items = Array.isArray(value) ? value : object(value).items;
        if (!Array.isArray(items) || !items.length || items.length > 100) {
          throw new HttpError(400, 'Provide between 1 and 100 override items');
        }
        const batch = items.map(overrideParams);
        const results = await mutate(async () => {
          const outcomes = [];
          for (const item of batch) {
            try {
              const { publicUrl, cachedUrl, overrideKey } = await applySheetAssetOverride(root, item);
              outcomes.push({ ok: true, sheetCell: item.sheetCell, publicUrl, cachedUrl, overrideKey });
            } catch (error) {
              const status = errorStatus(error);
              if (status === 500) console.error(error);
              outcomes.push({ ok: false, sheetCell: item.sheetCell, status, error: status === 500 ? 'Studio update failed' : String(error) });
            }
          }
          return outcomes;
        });
        return sendJson(response, results.every(({ ok }) => ok) ? 200 : 207, { results });
      }
      if (route === '/overrides/revert') {
        const sourceKey = stringField(object(await readBody(request)), 'sourceKey');
        return sendJson(response, 200, await mutate(() => revertAssetOverride(root, sourceKey)));
      }
      if (route === '/config/sheets') {
        const body = object(await readBody(request));
        const spreadsheetId = stringField(body, 'spreadsheetId', true);
        const tab = stringField(body, 'tab', true);
        const gid = body.gid;
        if (gid !== undefined && (typeof gid !== 'number' || !Number.isSafeInteger(gid) || gid < 0)) {
          throw new HttpError(400, 'Expected a non-negative integer gid');
        }
        const source = await mutate(async () => {
          const manifest = await readAssetOverrides(root);
          manifest.sheetSource = validateSheetSource({
            spreadsheetId: spreadsheetId ?? manifest.sheetSource.spreadsheetId,
            gid: gid ?? manifest.sheetSource.gid,
            tab: tab ?? manifest.sheetSource.tab,
          });
          await writeAssetOverrides(root, manifest);
          return manifest.sheetSource;
        });
        return sendJson(response, 200, { sheetSource: source });
      }
    }
    throw new HttpError(404, 'Studio API route not found');
  }

  async function handler(request: IncomingMessage, response: ServerResponse) {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    if (!LOCAL_HOST.test(request.headers.host ?? '')) throw new HttpError(403, 'Studio requires a localhost Host header');
    const rawUrl = request.url ?? '/';
    if (!rawUrl.startsWith('/') || rawUrl.startsWith('//')) throw new HttpError(400, 'Invalid request path');
    const separator = rawUrl.indexOf('?');
    const pathname = separator === -1 ? rawUrl : rawUrl.slice(0, separator);
    if (pathname.startsWith('/api/')) {
      response.setHeader('Vary', 'Origin');
      const origin = request.headers.origin;
      if (origin !== undefined && !LOCAL_ORIGIN.test(origin)) throw new HttpError(403, 'Studio only accepts localhost origins');
      if (origin) response.setHeader('Access-Control-Allow-Origin', origin);
      if (request.method === 'OPTIONS') {
        response.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' });
        return response.end();
      }
      if (!pathname.startsWith('/api/studio/')) throw new HttpError(404, 'Studio API route not found');
      return api(request, response, pathname.slice('/api/studio'.length), new URLSearchParams(separator === -1 ? '' : rawUrl.slice(separator + 1)));
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') throw new HttpError(405, 'Expected GET or HEAD');
    if (pathname === '/') {
      if (await sendFile(root, WEB_OUT + '/index.html', request, response)) return;
      return redirect(response, '/sync');
    }

    const media = pathname.match(/^\/media\/(sheets|public|studio)\/(.*)$/);
    if (media) {
      const relative = decode(media[2]);
      if (media[1] === 'studio' && !STUDIO_IMAGE_FILENAME.test(relative)) throw new HttpError(404, 'Media file not found');
      const mediaRoot = media[1] === 'studio' ? STUDIO_IMAGES_DIR : media[1] === 'sheets' ? SHEET_LIBRARY : PUBLIC_ROOT;
      resolveInside(mediaRoot, relative);
      const download = separator !== -1 && new URLSearchParams(rawUrl.slice(separator + 1)).get('download') === '1';
      if (await sendFile(root, mediaRoot + '/' + relative, request, response, true, download)) return;
      throw new HttpError(404, 'Media file not found');
    }

    if (pathname === '/sync' || pathname === '/sync/') {
      for (const file of ['sync.html', 'sync/index.html']) {
        if (await sendFile(root, WEB_OUT + '/' + file, request, response)) return;
      }
      const dev = await fetch(DEV_URL, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(750) }).catch(() => undefined);
      if (dev && dev.status < 400) return redirect(response, DEV_URL);
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return response.end('<!doctype html><html lang="en"><meta charset="utf-8"><title>MFF Sync Studio</title><h1>MFF Sync Studio</h1><p>The local Studio API is running. Build the web app with the Sync page or start the web dev server on port 3700 to use the dashboard.</p></html>');
    }
    if (/^\/(?:_next|fonts|mff-assets|brand)\//.test(pathname) || ['/icon.svg', '/sync.txt', '/sync/index.txt', '/index.txt', '/manifest.webmanifest'].includes(pathname)) {
      const relative = decode(pathname.slice(1));
      resolveInside(WEB_OUT, relative);
      if (relative.startsWith('mff-assets/') && await sendFile(root, PUBLIC_ROOT + '/' + relative, request, response, true)) return;
      if (await sendFile(root, WEB_OUT + '/' + relative, request, response)) return;
    }
    throw new HttpError(404, 'File not found');
  }

  const server = createServer((request, response) => {
    void handler(request, response).catch((error: unknown) => {
      if (response.headersSent || response.destroyed) {
        response.destroy();
        return;
      }
      const status = errorStatus(error);
      if (status === 500) console.error(error);
      sendJson(response, status, {
        error: status === 500 ? 'Studio request failed' : (error as Error).message,
        code: error instanceof StudioAssetConflict ? 'asset-version-conflict' : undefined,
      });
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(requestedPort, host, () => {
      server.off('error', reject);
      resolve();
    });
  });
  port = (server.address() as { port: number }).port;
  const url = `http://${host}:${port}`;
  let closing: Promise<void> | undefined;
  return {
    server, host, port, url,
    close() {
      closing ??= (async () => {
        for (const response of events) response.end();
        const stopped = new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
        await Promise.all([jobs.close(), stopped]);
      })();
      return closing;
    },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const main = async () => {
    const args = process.argv.slice(2);
    const host = getOption(args, ['--host']);
    const portOption = getOption(args, ['--port', '-p']);
    if (portOption !== undefined && !/^\d+$/.test(portOption)) throw new Error('Invalid Studio port');
    const studio = await createStudioServer({ host, port: portOption === undefined ? undefined : Number(portOption) });
    console.log(`MFF Sync Studio listening at ${studio.url}/sync`);
    if (hasFlag(args, ['--open'])) openTarget(studio.url + '/sync');
    const shutdown = () => { void studio.close().catch((error: unknown) => { console.error(error); process.exitCode = 1; }); };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  };
  void main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
