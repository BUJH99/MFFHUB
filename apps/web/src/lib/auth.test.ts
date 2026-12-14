import { describe, expect, it } from 'vitest';
import { loginIdToAuthEmail, normalizeLoginId, signInEmail, validateContactEmail, validateLoginId, validateNewPassword, validatePassword, validateSignupCode } from './auth';

describe('auth helpers', () => {
  it('normalizes login IDs for username-style Supabase auth', () => {
    expect(normalizeLoginId(' Agent_99 ')).toBe('agent_99');
    expect(loginIdToAuthEmail(' Agent_99 ')).toBe('agent_99@mffdatahub.com');
  });

  it('validates login ID and password rules used by signup and login', () => {
    expect(validateLoginId('agent-99')).toBeNull();
    expect(validateLoginId('ab')).toContain('3~32자');
    expect(validateLoginId('_agent')).toContain('영문/숫자로 시작');
    expect(validatePassword('123456')).toBeNull();
    expect(validatePassword('12345')).toContain('6자 이상');
    expect(validateNewPassword('abc12345')).toBeNull();
    expect(validateNewPassword('abcdefgh')).toContain('영문+숫자');
    expect(validateNewPassword('1234567')).toContain('8자 이상');
    expect(validateNewPassword(`a1${'x'.repeat(71)}`)).not.toBeNull();
  });

  it('checks the one-time invitation format before server validation', () => {
    expect(validateSignupCode('  ' + 'ab'.repeat(16) + ' ')).toBeNull();
    expect(validateSignupCode('0000')).toContain('초대 코드');
    expect(validateSignupCode('z'.repeat(32))).toContain('초대 코드');
  });

  it('supports both login forms and requires a contact address for email delivery', () => {
    expect(signInEmail(' Agent_99 ')).toBe('agent_99@mffdatahub.com');
    expect(signInEmail(' Player@example.test ')).toBe('player@example.test');
    expect(signInEmail('Player@')).toBeNull();
    expect(validateContactEmail('Player@example.test')).toBeNull();
    expect(validateContactEmail('agent_99@mffdatahub.com')).toContain('이메일 주소');
  });
});
