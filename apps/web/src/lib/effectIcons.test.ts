import { describe, expect, it } from 'vitest';
import { FAMILY, MARK } from './effectArt';
import { EFFECT_ASSET, effectAssetNames, effectAssetSource, effectAssetUrl } from './effectAssets';
import { catalogCharacters } from '@mff-data-hub/data';
import { resolveMffImageUrl } from '@mff-data-hub/data/images';
import { catalogArtifactSkillLine, catalogArtifactStars, catalogTeamEffects } from './characterCatalog';
import { E, art, cats, chip, effectFamily, parseCatalogSkill, parseSkill, parseTargets } from './effectParse';

const cached = /^\/mff-assets\/cache\/[0-9a-f]{24}\.(?:png|webp)$/;
const norm = (line: string) => line.replace(/\\n|\r?\n/g, ' | ');
const skillLines = catalogCharacters.flatMap((character) => character.uniforms.flatMap((uniform) => [...(uniform.leader ?? []), ...(uniform.passive ?? []), ...(uniform.uniformEffect ?? [])]));

describe('effect icons from game assets', () => {
  it('serves every effect asset from the synced image cache', () => {
    expect(effectAssetNames).toEqual(expect.arrayContaining(['strong', 'energyprojection', 'buff_burn', 'buff_snare', 'buff_fracture', 'flame', 'chill']));
    for (const name of effectAssetNames) expect(effectAssetUrl(name), name).toMatch(/^\/mff-assets\/cache\/[0-9a-f]{24}\.(?:png|webp)$/);
    expect(effectAssetSource('flame')).toBe('/mff-assets/attributes/flame.png');
    expect(effectAssetSource('buff_burn')).toBe('https://thanosvibs.money/images/attributes/buff_burn.png');
  });

  it('maps only real effect keys to assets', () => {
    for (const key of Object.keys(EFFECT_ASSET)) expect(E[key], key).toBeDefined();
  });

  it('draws the original icon where it exists and a coloured tile elsewhere', () => {
    expect(art('phys', 24)).toContain(`<img src="${effectAssetUrl('strong')}"`);
    const tile = art('critDmg', 24);
    expect(tile).toContain(FAMILY.crit.core);
    expect(tile).not.toContain('<img');
    expect(art('cooldown', 24)).not.toBe(art('cooldown', 24, { mark: null }));
  });

  it('gives every effect its own picture without shared SVG ids', () => {
    const keys = Object.keys(E);
    expect(new Set(keys.map((key) => art(key, 24))).size).toBe(keys.length);
    // Unknown keys fall back to the 기타 picture; a known effect must never do so.
    for (const key of keys) if (key !== 'etc') expect(art(key, 24, { family: 'ele', mark: null }), key).not.toBe(art('etc', 24, { mark: null }));
    for (const key of keys) expect(art(key, 24), key).not.toMatch(/ id=|url\(#|NaN|undefined/);
  });

  it('colours tiles by effect category', () => {
    expect(['allAtk', 'critRate', 'atkSpd', 'dmgRed', 'revive', 'immune', 'bleed', 'allElem', 'vsDebuff'].map(effectFamily)).toEqual(['atk', 'crit', 'spd', 'def', 'hp', 'imm', 'deb', 'ele', 'atk']);
    expect(Object.keys(FAMILY).sort()).toEqual(Object.keys(cats).sort());
    expect(MARK).toMatchObject({ debuffDur: 'down', durUp: 'up', gCrit: 'check' });
    for (const key of Object.keys(MARK)) expect(E[key], key).toBeDefined();
  });

  it('parses burn and snare into their own effects', () => {
    const burn = parseSkill('Stunning Grace | Target: Self | Activation: 5 % chance when attacking | Cooldown 5s | Burn: Deals additional 30% Flame Damage every 1 sec.');
    expect(burn.effects).toEqual([expect.objectContaining({ key: 'burn', v: 30 })]);
    const snare = parseSkill('Repulsion | Cooldown 3s | Snare');
    expect(snare.effects).toEqual([expect.objectContaining({ key: 'snare', v: null })]);
  });

  it('shows the sub icon next to the main icon in a chip', () => {
    const html = chip({ key: 'resist', v: 20, sub: 'cold' });
    expect(html).toContain(FAMILY.def.core);
    expect(html).toContain(effectAssetUrl('chill'));
    expect(html).toContain('저항 · 냉기 20%');
  });
});

describe('effect targets', () => {
  it('splits "first effect / second effect" targets per effect (마일즈 모랄레스 Ancient Curse)', () => {
    const skill = parseSkill('True Courage | Target: All Allies for the first effect, Self for the second effect | Cooldown 0s | Increases All Speeds by 6%. | Increases all Basic Attacks by 70%');
    expect(skill.target).toBeNull();
    expect(skill.effects.map((effect) => [effect.key, effect.to?.label])).toEqual([['allSpd', '전체 팀원'], ['allAtk', '자신']]);
  });

  it('gives every later effect the second target', () => {
    const skill = parseSkill('Natural Born Leader?! | Target: All Allies for the first effect, Self for the second effect | Cooldown 0s | 6% increase of Recovery Rate. | Increases all Basic Attacks by 35%, all Basic Defenses by 35%, and all Speeds by 10%.');
    expect(skill.effects.map((effect) => effect.to?.kind)).toEqual(['all', 'self', 'self', 'self']);
  });

  it('applies every split stage target in the synced catalog per published effect', () => {
    let stages = 0;
    for (const uniform of catalogCharacters.flatMap((character) => character.uniforms)) for (const skill of uniform.skills ?? []) {
      const parsed = parseCatalogSkill(skill);
      skill.stages.forEach((stage, stageIndex) => {
        if (!stage.target || !/for the first effect/i.test(stage.target)) return;
        stages += 1;
        const [first, second] = parseTargets(stage.target);
        for (const effect of parsed.effects.filter((entry) => entry.at?.[0] === stageIndex && entry.to?.kind !== 'enemy')) {
          expect(effect.to, `${uniform.portraitId} ${skill.name} #${effect.at?.[1]}`).toEqual(effect.at?.[1] === 0 ? first : second);
        }
      });
    }
    expect(stages).toBeGreaterThanOrEqual(40);
  });

  it('gives the next stage to the receiver of "Acquires the following effect" (Merc With A Mouth, Witchcraft)', () => {
    const skill = (portrait: string, name: string) => catalogCharacters.flatMap((character) => character.uniforms).find((uniform) => uniform.portraitId === portrait)!.skills!.find((entry) => entry.name === name)!;
    const merc = parseCatalogSkill(skill('deadpool2', 'Merc With A Mouth'));
    expect(merc.effects.map((effect) => [effect.key, effect.to?.label, Boolean(effect.timed)])).toEqual([
      ['skill', '자신', false], ['bonus', '자신', false], ['gCrit', '자신', false],
      ['heal', '전체 팀원', true], ['allAtk', '자신', true], ['def', '자신', true], ['allSpd', '자신', true],
    ]);
    const witchcraft = parseCatalogSkill(skill('weaponhex', 'Witchcraft'));
    expect(witchcraft.effects.map((effect) => [effect.key, effect.to?.label, effect.when?.when])).toEqual([
      ['summon', '전체 팀원', '상시 · 해제 3초 후 재발동'], ['heal', '자신', 'HP 99% 이하'],
    ]);
    expect(witchcraft.trigger).toBeNull();
  });

  it('reads every synced activation condition', () => {
    const unread = new Set<string>();
    for (const uniform of catalogCharacters.flatMap((character) => character.uniforms)) for (const skill of uniform.skills ?? []) {
      for (const effect of parseCatalogSkill(skill).effects) if (effect.when?.when === '발동') unread.add(effect.when.raw ?? '');
    }
    expect([...unread]).toEqual([]);
  });

  it('resolves every named target in skills and artifacts to an icon', () => {
    const phrases = new Set<string>();
    for (const line of skillLines) for (const match of norm(line).matchAll(/Target: ([^|]+)/g)) phrases.add(match[1].trim());
    for (const uniform of catalogCharacters.flatMap((character) => character.uniforms)) for (const skill of uniform.skills ?? []) for (const stage of skill.stages) if (stage.target) phrases.add(stage.target);
    for (const character of catalogCharacters) if (character.artifact) for (const star of catalogArtifactStars) {
      const match = /Target: ([^|]+)/.exec(catalogArtifactSkillLine(character.artifact, star));
      if (match) phrases.add(match[1].trim());
    }
    for (const phrase of phrases) for (const target of parseTargets(phrase)) {
      if (/^Target ID:/i.test(phrase)) expect(target.kind).toBe('unknown');
      else {
        expect(target.kind, phrase).not.toBe('unknown');
        if (target.kind === 'attr') expect(resolveMffImageUrl(target.icon!), phrase).toMatch(cached);
      }
    }
    expect(parseTargets('Blast Type Allies')[0]).toMatchObject({ kind: 'attr', label: '블래스트 팀원' });
    expect(parseTargets('Allies with FLAME Ability')[0]).toMatchObject({ kind: 'attr', label: '화염 팀원' });
    expect(parseTargets('Super Villain Allies')[0]).toMatchObject({ kind: 'attr', label: '슈퍼빌런 팀원' });
    expect(parseTargets('Target ID: 183')[0]).toMatchObject({ kind: 'unknown', label: '대상 미확인 · ID 183' });
  });

  it('lands ailments on the enemy and passives without a target on the character', () => {
    const skill = parseSkill('Skilled Assassin | Target: Self | Activation: when attacking | Cooldown 5s | Bleed: Deals additional 40% Damage every 1 sec. | Silence');
    expect(skill.target).toMatchObject({ kind: 'enemy', label: '적' });
    expect(parseSkill('Combat Sense | Cooldown 0s | Decreases basic damage received by 15%.').target).toMatchObject({ kind: 'self', implicit: true });
  });

  it('reads an ally-entry trigger', () => {
    const skill = parseSkill('Relentless | Target: All Allies | Activates when: Combat Type Ally enters | Cooldown 0s | Dodge Rate increases by 6%.');
    expect(skill.trigger?.when).toBe('컴뱃 팀원 등장 시');
    expect(skill.target?.label).toBe('전체 팀원');
  });
});

describe('artifact effects', () => {
  it('turns faction damage with Instinct scaling into a hero or villain chip', () => {
    const skill = parseSkill('Power Cosmic | Target: Self | Cooldown Time 10 seconds | Activation Rate: when HP is below 50% | Increases Basic Damage Dealt to SUPER HERO faction by 20%, and an additional 0.5% of total Instinct. (Up to 200%) | Decreases Basic Damage Received from SUPER VILLAIN faction by 10%, and an additional 0.2% of total Instinct. (Up to 100%) (5 sec.)');
    expect(skill.cooldown).toBe(10);
    expect(skill.trigger?.when).toBe('HP 50% 이하');
    expect(skill.effects).toEqual([
      expect.objectContaining({ key: 'faction', v: 20, vs: 'hero', inst: 0.5, cap: 200 }),
      expect.objectContaining({ key: 'dmgRed', v: 10, vs: 'villain', inst: 0.2, cap: 100, dur: 5 }),
    ]);
    const html = chip(skill.effects[0]);
    expect(html).toContain(effectAssetUrl('hero'));
    for (const vs of ['hero', 'villain', 'alien', 'creature']) expect(effectAssetUrl(vs), vs).toMatch(cached);
    expect(html).toContain('영웅 대상 피해 20% · 총 천성의 0.5% 추가 · 최대 200%');
  });

  it('converts most artifact sentences to icons', () => {
    let total = 0; let matched = 0;
    for (const character of catalogCharacters) if (character.artifact) for (const star of catalogArtifactStars) {
      for (const effect of parseSkill(norm(catalogArtifactSkillLine(character.artifact, star))).effects) { total += 1; if (effect.key !== 'etc') matched += 1; }
    }
    expect(matched / total).toBeGreaterThan(0.9);
  });
});

describe('team effects from synced stages', () => {
  it('names the villain faction on the Avengers: Doomsday M\'Baku team passive', () => {
    const uniform = catalogCharacters.flatMap((character) => character.uniforms).find((entry) => entry.portraitId === 'mbaku2')!;
    expect(uniform.skills!.filter((skill) => skill.name === "Hanuman's blessing").flatMap((skill) => parseCatalogSkill(skill).effects)).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: 'faction', v: 50, vs: 'villain' }),
      expect.objectContaining({ key: 'dmgRed', v: 40, vs: 'villain' }),
      expect.objectContaining({ key: 'hp', v: 30 }),
    ]));
  });

  it('reads both published wordings of damage against debuffed targets', () => {
    for (const wording of ['damage', 'Skill damage']) {
      expect(parseSkill(`Test | Cooldown 0s | Increases ${wording} dealt to targets with 206 effect by 30%`).effects)
        .toEqual([expect.objectContaining({ key: 'vsDebuff', v: 30 })]);
    }
  });

  it('lists only what teammates receive (마일즈 모랄레스 Ancient Curse)', () => {
    const uniform = catalogCharacters.flatMap((character) => character.uniforms).find((entry) => entry.portraitId === 'milesmorales5')!;
    const leader = catalogTeamEffects(uniform).find((group) => group.key === 'leader');
    expect(leader?.effects).toHaveLength(1);
    expect(leader?.effects[0].target).toBe('전체 팀원');
    expect(leader?.effects[0].summary).not.toMatch(/공격력|Attacks/);
  });
});
