import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryStorage } from '../test/memoryStorage';
import { accountStorage, setAccountScope } from './accountStorage';
import {
  collectAppStorage,
  createBackupJson,
  createStorageRows,
  defaultUiPreferences,
  extractBackupData,
  normalizeUiPreferences,
} from './appSettings';
import { personalKeyForStorage } from './personalization';
import {
  accountProfileStorageKey,
  defaultAccountProfile,
  normalizeAccountProfile,
  readAccountProfile,
} from './accountProfile';
import { sectionGroup, searchableSections, topNavigation } from './navigationMeta';

beforeEach(() => { vi.stubGlobal('window', { localStorage: createMemoryStorage() }); setAccountScope(null); });
afterEach(() => vi.unstubAllGlobals());

describe('shared settings and profile contracts', () => {
  it('preserves the saved appearance fields and falls back independently for invalid fields', () => {
    expect(defaultUiPreferences.accent).toBe('emerald');
    expect(normalizeUiPreferences({ accent: 'blue', density: 'bad', textScale: 'large', reduceMotion: true })).toEqual({ ...defaultUiPreferences, accent: 'blue', textScale: 'large', reduceMotion: true });
    expect(normalizeUiPreferences(null)).toEqual(defaultUiPreferences);
  });

  it('shares account bounds and trims names for both header and sidebar', () => {
    const value = normalizeAccountProfile({ agentName: '  Agent  ', agentLevel: '9999', vip: -2 });
    expect(value).toEqual({ agentName: 'Agent', agentLevel: 999, vip: 0 });
    window.localStorage.setItem(accountProfileStorageKey, JSON.stringify(value));
    expect(readAccountProfile()).toEqual(value);
    window.localStorage.setItem(accountProfileStorageKey, '{');
    expect(readAccountProfile()).toEqual(defaultAccountProfile);
  });

  it('exports only this app’s keys, including new feature keys without a manual allowlist', () => {
    window.localStorage.setItem('unrelated:key', 'private');
    window.localStorage.setItem('mff-data-hub:new-feature:v1', '{"test":1}');
    expect(collectAppStorage()).toEqual({ 'mff-data-hub:new-feature:v1': '{"test":1}' });
    const backup = JSON.parse(createBackupJson());
    expect(backup.app).toBe('mff-data-hub');
    expect(backup.version).toBe(1);
    expect(extractBackupData(JSON.stringify(backup))).toEqual(collectAppStorage());
  });

  it('accepts both wrapped and legacy backups without importing other applications or non-string data', () => {
    const data = { 'mff-data-hub:test:v1': '[]', other: 'secret', 'mff-data-hub:bad': {} };
    expect(extractBackupData(JSON.stringify(data))).toEqual({ 'mff-data-hub:test:v1': '[]' });
    expect(extractBackupData(JSON.stringify({ data }))).toEqual({ 'mff-data-hub:test:v1': '[]' });
    for (const invalid of ['{', '[]', 'null']) expect(() => extractBackupData(invalid)).toThrow();
  });

  it('labels and filters known storage while keeping larger payloads first', () => {
    const rows = createStorageRows({ 'mff-data-hub:world-boss-account-stats:v1': 'long value', 'mff-data-hub:other:v1': 'x' }, '월드보스');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ label: '월드보스 계정 수치', bytes: 10 });
  });

  it('keeps retired checklist values in local backups without scheduling sync', () => {
    const key = 'mff-data-hub:daily-tasks:2026-10-17';
    const value = '{"abx":true,"abl":false}';
    accountStorage.setItem(key, value);
    expect(extractBackupData(createBackupJson())).toEqual({ [key]: value });
    expect(personalKeyForStorage(key)).toBeUndefined();
  });

  it('shares top navigation grouping and keeps admin out of menu search', () => {
    expect(topNavigation.find(item => item.label === 'X-소드')?.section).toBe('accountXSwords');
    expect(sectionGroup('accountXSwords')).toBe('캐릭터 정보');
    expect(sectionGroup('worldBoss')).toBe('PVE');
    expect(sectionGroup('timeline')).toBe('PVP');
    expect(searchableSections.some(([section]) => section === 'admin')).toBe(false);
  });
});
