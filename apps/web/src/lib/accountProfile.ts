import { accountStorage } from '@/lib/accountStorage';
import { clampInteger, isRecord } from './valueGuards';
import { account } from '@/lib/data';

export type AccountProfile = { agentName: string; agentLevel: number; vip: number };

export const accountProfileStorageKey = 'mff-data-hub:sidebar-account-profile:v1';

export const defaultAccountProfile: AccountProfile = {
  agentName: account.agentName,
  agentLevel: account.agentLevel,
  vip: account.vip,
};

export function normalizeAccountProfile(value: unknown): AccountProfile {
  if (!isRecord(value)) return defaultAccountProfile;
  return {
    agentName: typeof value.agentName === 'string' && value.agentName.trim() ? value.agentName.trim() : defaultAccountProfile.agentName,
    agentLevel: clampInteger(value.agentLevel, defaultAccountProfile.agentLevel, 1, 999),
    vip: clampInteger(value.vip, defaultAccountProfile.vip, 0, 30),
  };
}

export function readAccountProfile(): AccountProfile {
  try {
    return normalizeAccountProfile(JSON.parse(accountStorage.getItem(accountProfileStorageKey) ?? '{}'));
  } catch {
    return defaultAccountProfile;
  }
}
