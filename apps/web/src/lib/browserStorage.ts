import { accountStorage } from '@/lib/accountStorage';
export function readStoredJson(key: string): unknown {
  try {
    return typeof window === 'undefined' ? undefined : JSON.parse(accountStorage.getItem(key) ?? 'null');
  } catch {
    return undefined;
  }
}

export function readStoredList<T>(key: string, normalize: (value: unknown) => T | null): T[] {
  const value = readStoredJson(key);
  return Array.isArray(value) ? value.map(normalize).filter((item): item is T => item !== null) : [];
}
