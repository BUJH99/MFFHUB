import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getOption, hasFlag } from './arguments';
import { assertInsideRoot, cleanTargets } from './clean';
import { commandCheck, commandData, commandDb, commandStudio, commandSync, commandTest } from './commands';
import { listSourceReviewManifests } from '../../packages/data/scripts/sourceReview';
import { parseEnv, ROOT, runNpm, runSequence } from './runtime';

vi.mock('./runtime', async importOriginal => ({
  ...await importOriginal<typeof import('./runtime')>(),
  runNpm: vi.fn(async () => 0),
  runSequence: vi.fn(async () => 0),
  projectEnv: vi.fn(() => ({})),
  executablePath: vi.fn(() => '/test/ffmpeg'),
  openTarget: vi.fn(),
}));
vi.mock('../../packages/data/scripts/sourceReview', () => ({ listSourceReviewManifests: vi.fn(async () => []) }));

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.restoreAllMocks());

describe('project CLI contracts without executing child commands', () => {
  it('keeps the repository root stable after separating the CLI modules', () => {
    expect(ROOT).toBe(path.resolve(__dirname, '../..'));
  });

  it('supports long, short and equals-style options', () => {
    expect(getOption(['--port', '3701'], ['--port', '-p'])).toBe('3701');
    expect(getOption(['-p=3702'], ['--port', '-p'])).toBe('3702');
    expect(getOption([], ['--port'], '3700')).toBe('3700');
    expect(hasFlag(['--open'], ['--open', '-o'])).toBe(true);
  });

  it('parses quoted values without exposing real project credentials', () => {
    expect(parseEnv('# comment\nA="with = inside"\nB=\'quoted\'\nEMPTY=\ninvalid\nA=last')).toEqual({ A: 'last', B: 'quoted', EMPTY: '' });
  });

  it('forwards test reporter/filter flags through the maintained aliases', async () => {
    await commandTest(['analysis', '--reporter=dot']);
    expect(runNpm).toHaveBeenCalledWith(['test', '--', 'apps/web/src/lib/characterAnalysis', 'apps/web/src/lib/analysisBoards', 'apps/web/src/components/analysis', 'apps/web/src/components/sections/AnalysisSection.test.ts', '--reporter=dot']);
    await commandTest(['all', '--reporter=json', '--outputFile=output/test.json']);
    expect(runNpm).toHaveBeenLastCalledWith(['test', '--', '--reporter=json', '--outputFile=output/test.json']);
  });

  it('preserves scoped World Boss arguments and does not run a sync during tests', async () => {
    await commandSync(['worldboss', '--boss', 'annihilus']);
    expect(runNpm).toHaveBeenCalledWith(['run', 'sync:worldboss', '--', '--boss', 'annihilus'], { env: {} });
  });

  it('forwards asset cache refresh and the chosen report path', async () => {
    await commandSync(['assets', '--refresh', '--report', 'output/cache/qa/result.json']);
    expect(runNpm).toHaveBeenCalledWith(['run', 'sync:assets', '--', '--refresh', '--report', 'output/cache/qa/result.json'], { env: {} });
  });

  it('forwards offline Sheets and Studio options to npm', async () => {
    expect(await commandSync(['sheets', '--offline'])).toBe(0);
    expect(runNpm).toHaveBeenCalledWith(['run', 'sync:sheets', '--', '--offline'], { env: {} });
    expect(await commandStudio(['--port', '3715'])).toBe(0);
    expect(runNpm).toHaveBeenLastCalledWith(['run', 'studio', '--', '--port', '3715'], { env: {} });
  });

  it('runs all sources, then rebuilds the runtime and asset cache', async () => {
    expect(await commandSync(['all'])).toBe(0);
    expect(vi.mocked(runSequence).mock.calls[0][0].map((step) => step.args)).toEqual([
      ['run', 'sync:thanosvibs'], ['run', 'sync:worldboss'], ['run', 'sync:sheets'],
      ['run', 'build:runtime', '-w', '@mff-data-hub/data'], ['run', 'sync:assets'],
    ]);
  });

  it('lists review manifests without triggering collection or database writes', async () => {
    const print = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    expect(await commandData(['review', '--json'])).toBe(0);
    expect(listSourceReviewManifests).toHaveBeenCalledWith(ROOT);
    expect(print).toHaveBeenCalledWith('[]');
    expect(runNpm).not.toHaveBeenCalled();
  });

  it('keeps fast checks bounded and full checks ordered through the build', async () => {
    await commandCheck(['--fast']);
    expect(vi.mocked(runSequence).mock.calls[0][0].map(step => step.label)).toEqual(['typecheck', 'test']);
    await commandCheck(['--full']);
    expect(vi.mocked(runSequence).mock.calls[1][0].map(step => step.label)).toEqual(['typecheck', 'lint', 'test', 'build']);
  });

  it('does not dispatch a database mutation without configured credentials', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await commandDb(['push'])).toBe(1);
    expect(runNpm).not.toHaveBeenCalled();
  });

  it('rejects the root, parent and prefix-lookalike paths before cleanup', () => {
    for (const target of [ROOT, path.dirname(ROOT), ROOT + '-other', path.join(ROOT, '..', 'outside')]) expect(() => assertInsideRoot(target)).toThrow();
    const child = path.join(ROOT, 'output', 'example');
    expect(assertInsideRoot(child)).toBe(child);
    expect(cleanTargets('unknown')).toEqual([]);
    for (const target of cleanTargets('debug')) expect(assertInsideRoot(target)).toBe(target);
  });
});
