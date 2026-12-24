import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PvpCtpPicker } from '@/components/pvp/PvpCtpPicker';
import { ctpDefinitions } from './ctpInventory';
import { deckMemberFromSelection, pvpCatalogOptions } from './pvpDeck';
import { ctpForCharacter, pvpCtpRoleGroups, pvpMemberCharacterId, withCharacterCtp } from './pvpCtp';

const jean = pvpCatalogOptions.find((option) => option.catalogCharacter.id === 'jeangrey')!;
const member = deckMemberFromSelection(jean, jean.uniforms[0]);

describe('PvP deck CTP badges', () => {
  it('finds the My Characters build key for app, catalog-only and legacy members', () => {
    expect(pvpMemberCharacterId(member, pvpCatalogOptions)).toBe('jeangrey');
    expect(pvpMemberCharacterId({ id: 'catalog-jeangrey', name: '진 그레이', portraitUrl: '' })).toBe('jeangrey');
    expect(pvpMemberCharacterId({ id: 'old-id', name: '진 그레이', portraitUrl: '' })).toBe('jeangrey');
    expect(pvpMemberCharacterId({ id: 'kang', name: 'Kang', portraitUrl: '' }, pvpCatalogOptions)).toBe('kangtheconqueror');
    expect(pvpMemberCharacterId({ id: 'nobody', name: '없는 캐릭터', portraitUrl: '' })).toBeUndefined();
    expect(pvpMemberCharacterId(null)).toBeUndefined();
  });

  it('shows the saved CTP, else the roster default, and writes only the CTP', () => {
    const builds = { jeangrey: { tier: 'T4', ctp: 'Brilliant Greed', artifactStars: 6 } };
    expect(ctpForCharacter(builds, 'jeangrey')).toBe('Brilliant Greed');
    expect(ctpForCharacter({}, 'not-a-character')).toBe('미장착');
    const next = withCharacterCtp(builds, 'jeangrey', 'Mighty Conquest');
    expect(next.jeangrey).toEqual({ tier: 'T4', ctp: 'Mighty Conquest', artifactStars: 6 });
    expect(builds.jeangrey.ctp).toBe('Brilliant Greed');
    expect(withCharacterCtp({}, 'thor', 'Ultimate Obelisk')).toEqual({ thor: { ctp: 'Ultimate Obelisk' } });
  });

  it('lists every CTP once, PvP roles first', () => {
    expect(pvpCtpRoleGroups.map((group) => group.label)).toEqual(['PVP', 'SEMI PVP', 'PVE', 'SEMI PVE', 'SUPPORT', '기타']);
    expect(pvpCtpRoleGroups.flatMap((group) => group.ctps.map((ctp) => ctp.id)).sort()).toEqual(ctpDefinitions.map((ctp) => ctp.id).sort());
  });

  it('marks the current CTP and grade, and locks grades without a CTP', () => {
    const props = { member, ready: true, onChange: vi.fn(() => true), onClose: vi.fn() };
    const html = renderToStaticMarkup(createElement(PvpCtpPicker, { ...props, value: 'Mighty Greed' }));
    expect(html).toContain('aria-label="진 그레이 CTP 선택"');
    expect(html).toMatch(/aria-pressed="true"[^>]*title="탐욕"/);
    expect(html).toMatch(/aria-pressed="true"[^>]*>(<img[^>]*>)?강력/);
    expect(html).not.toMatch(/disabled=""[^>]*>(<img[^>]*>)?강력/);

    const empty = renderToStaticMarkup(createElement(PvpCtpPicker, { ...props, value: '미장착' }));
    expect(empty).toContain('CTP 미장착');
    expect(empty.match(/aria-pressed="false" disabled=""/g)).toHaveLength(3);

    const obelisk = renderToStaticMarkup(createElement(PvpCtpPicker, { ...props, value: 'Ultimate Obelisk (One-Hit Damage)' }));
    expect(obelisk).toMatch(/aria-pressed="true"[^>]*><img[^>]*ultimate-obelisk-damage-once[^>]*>오벨리스크 · 1회 데미지 증가/);
    expect(obelisk.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(obelisk.match(/aria-pressed="false" disabled=""/g)).toHaveLength(3);
  });
});
