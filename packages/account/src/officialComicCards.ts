import type { ComicCardDefinition, ComicCardType } from './types';

const fantasticFourSource = 'https://forum.netmarble.com/futurefight_jp/view/1236/1512822';
const warOfKingsSource = 'https://forum.netmarble.com/futurefight_en/view/2196/1897819';
const tenthAnniversarySource = 'https://forum.netmarble.com/futurefight_en/view/2196/1837237';

function officialCard(
  id: string, name: string, sourceUrl: string, image: string,
  fixedStats: string[], optionalStats: ComicCardDefinition['optionalStats'],
  type: ComicCardType = optionalStats.stat3 ? 'Normal' : 'Premium',
): ComicCardDefinition {
  const locale = sourceUrl === fantasticFourSource ? 'jp' : 'en';
  return {
    id, name, fixedStats, optionalStats, sourceUrl, type,
    sourceImageUrl: `https://hedwig-cf.netmarble.com/forum-common/mherosgb/futurefight_${locale}/thumbnail/${image}_d.jpg`,
    localImageUrl: `/mff-assets/cards/${id}.webp`,
    note: 'Card options transcribed from the official Netmarble update table.',
  };
}

/** Read from the in-game card screens (both locked stats and every ★3–★6 option list); no public table lists this card yet. */
const rivalsInfinityComic: ComicCardDefinition = {
  id: 'marvelrivalsinfinitycomic202419',
  name: 'MARVEL RIVALS INFINITY COMIC (2024) #19',
  type: 'Event',
  fixedStats: ['Energy Attack', 'Dodge'],
  optionalStats: {
    stat3: ['All Basic Attacks', 'Max HP', 'Critical Rate', 'Recovery Rate', 'Cold Resist'],
    stat4: ['Physical Attack', 'Ignore Defense', 'Critical Damage', 'Movement Speed', 'Attack Speed Proc (When Hit)'],
    stat5: ['All Basic Defenses', 'Attack Speed', 'Physical Defense', 'Energy Defense', 'Debuff Duration'],
    stat6: ['All Resistances', 'Mind Resist', 'Poison Resist', 'Lightning Resist', 'Fire Resist'],
  },
  sourceImageUrl: '',
  localImageUrl: '/mff-assets/cards/marvelrivalsinfinitycomic202419.webp',
  sourceUrl: 'https://www.marvel.com/comics/issue/131414',
  note: 'Card options transcribed from the in-game card screens.',
};

// Netmarble's published card tables cover these cards ahead of the catalog API.
export const officialComicCards = [
  rivalsInfinityComic,
  officialCard('deathofdoctorstrangewhitefox20211', 'DEATH OF DOCTOR STRANGE: WHITE FOX (2021) #1', tenthAnniversarySource, 'd649dfec1aa04503be814bb937304a18_1745833391829',
    ['Physical Attack', 'Dodge'], {
      stat3: ['All Basic Attacks', 'Max HP', 'Critical Rate', 'Recovery Rate', 'Cold Resist'],
      stat4: ['Energy Attack', 'Ignore Defense', 'Critical Damage', 'Movement Speed', 'Recovery Rate Proc (When Attacking)'],
      stat5: ['All Basic Defenses', 'Attack Speed', 'Physical Defense', 'Energy Defense', 'Debuff Duration'],
      stat6: ['All Resistances', 'Mind Resist', 'Poison Resist', 'Lightning Resist', 'Fire Resist'],
    }, 'Event'),
  officialCard('fantasticfour196149', 'FANTASTIC FOUR (1961) #49', fantasticFourSource, '7cd5ffa91816488da6019a55c052e148_1762237275561',
    ['All Basic Attacks', 'All Basic Defenses', 'Cooldown Duration'], {
      stat4: ['Energy Defense', 'Attack Speed', 'Max HP', 'Cold Resist', 'Instinct Attack Proc (When Attacking)'],
      stat5: ['Debuff Duration', 'Critical Rate', 'Movement Speed', 'Ignore Defense', 'Fire Resist'],
      stat6: ['Recovery Rate', 'Physical Defense', 'Critical Damage', 'Dodge', 'All Resistances'],
    }),
  officialCard('fantasticfour19615', 'FANTASTIC FOUR (1961) #5', fantasticFourSource, '39daeb63da84411685b82fdc797a3aa9_1762237282550',
    ['Energy Attack', 'Ignore Defense'], {
      stat3: ['Debuff Duration', 'Critical Damage', 'Max HP', 'Cold Resist', 'Poison Resist'],
      stat4: ['Attack Speed', 'Movement Speed', 'Energy Defense', 'Fire Resist', 'Critical Damage Proc (When Attacking)'],
      stat5: ['Physical Defense', 'Critical Rate', 'All Basic Defenses', 'Dodge', 'Mind Resist'],
      stat6: ['Cooldown Duration', 'Recovery Rate', 'All Basic Attacks', 'Physical Attack', 'Lightning Resist'],
    }),
  officialCard('fantasticfour196146', 'FANTASTIC FOUR (1961) #46', fantasticFourSource, 'cae13aa75e5b4b6a82eab18b257d6a79_1762237291112',
    ['Physical Attack', 'Debuff Duration'], {
      stat3: ['Movement Speed', 'Cooldown Duration', 'Physical Defense', 'Attack Speed', 'Ignore Dodge'],
      stat4: ['Ignore Defense', 'Fire Resist', 'Energy Defense', 'Energy Attack', 'Physical Attack Proc (When Attacking)'],
      stat5: ['Dodge', 'Max HP', 'All Basic Attacks', 'All Basic Defenses', 'Recovery Rate'],
      stat6: ['Critical Damage', 'Cold Resist', 'Critical Rate', 'Mind Resist', 'Poison Resist'],
    }),
  officialCard('fantasticfour19614', 'FANTASTIC FOUR (1961) #4', fantasticFourSource, '769c13442ab646199b6121123ec505c6_1762237297701',
    ['Max HP', 'Energy Attack'], {
      stat3: ['Cooldown Duration', 'All Basic Defenses', 'Energy Defense', 'All Basic Attacks', 'Lightning Resist'],
      stat4: ['Ignore Defense', 'Physical Defense', 'Movement Speed', 'Mind Resist', 'Energy Attack Proc (When Attacking)'],
      stat5: ['Attack Speed', 'Dodge', 'Recovery Rate', 'Poison Resist', 'Fire Resist'],
      stat6: ['Critical Damage', 'Critical Rate', 'Debuff Duration', 'Physical Attack', 'Cold Resist'],
    }),
  officialCard('fantasticfour196152', 'FANTASTIC FOUR (1961) #52', fantasticFourSource, '2866768db266482c8270d7be23fd7649_1762237303792',
    ['Mind Resist', 'Dodge'], {
      stat3: ['Energy Attack', 'All Basic Defenses', 'Debuff Duration', 'Critical Damage', 'Critical Rate'],
      stat4: ['Energy Defense', 'Ignore Defense', 'All Basic Attacks', 'Movement Speed', 'All Basic Defenses Proc (When Attacking)'],
      stat5: ['Lightning Resist', 'Physical Defense', 'Poison Resist', 'Attack Speed', 'Cooldown Duration'],
      stat6: ['Max HP', 'Cold Resist', 'Fire Resist', 'Recovery Rate', 'Physical Attack'],
    }),
  officialCard('warofkings20091', 'WAR OF KINGS (2009) #1', warOfKingsSource, 'e610651174c94225b9e30cdc4e0b0c36_1794890677636',
    ['Energy Attack', 'Critical Rate', 'Max HP'], {
      stat4: ['Physical Defense', 'Critical Damage', 'Cold Resist', 'Debuff Duration', 'Energy Attack Proc (When Attacking)'],
      stat5: ['Physical Attack', 'All Basic Defenses', 'Movement Speed', 'Cooldown Duration', 'Poison Resist'],
      stat6: ['Ignore Defense', 'Energy Defense', 'Attack Speed', 'Dodge', 'All Basic Attacks'],
    }),
  officialCard('warofkings20093', 'WAR OF KINGS (2009) #3', warOfKingsSource, 'c4f6fefe48894c5a8d4785b24f2c8ead_1794890690841',
    ['Dodge', 'Cooldown Duration'], {
      stat3: ['Physical Attack', 'All Basic Defenses', 'Lightning Resist', 'Critical Rate', 'Recovery Rate'],
      stat4: ['Attack Speed', 'Energy Attack', 'All Basic Attacks', 'Fire Resist', 'All Basic Attacks Proc (When Attacking)'],
      stat5: ['Mind Resist', 'Critical Damage', 'Max HP', 'Movement Speed', 'Cold Resist'],
      stat6: ['Poison Resist', 'Physical Defense', 'Energy Defense', 'Ignore Defense', 'Debuff Duration'],
    }),
  officialCard('warofkings20094', 'WAR OF KINGS (2009) #4', warOfKingsSource, 'f12b153d88974853a3da447cdf4b3680_1794890710728',
    ['Physical Attack', 'Energy Attack'], {
      stat3: ['Critical Damage', 'All Basic Defenses', 'Dodge', 'Fire Resist', 'Recovery Rate'],
      stat4: ['Critical Rate', 'Energy Defense', 'All Basic Attacks', 'Lightning Resist', 'Attack Speed Proc (When Hit)'],
      stat5: ['Ignore Defense', 'Poison Resist', 'Attack Speed', 'Debuff Duration', 'Physical Defense'],
      stat6: ['Mind Resist', 'Movement Speed', 'Cold Resist', 'Max HP', 'Cooldown Duration'],
    }),
  officialCard('warofkings20095', 'WAR OF KINGS (2009) #5', warOfKingsSource, '797d561dd7d544438828bf1842f2596f_1794890717474',
    ['Ignore Defense', 'All Basic Attacks'], {
      stat3: ['Poison Resist', 'Energy Attack', 'Physical Attack', 'Debuff Duration', 'Physical Defense'],
      stat4: ['Cold Resist', 'Attack Speed', 'Recovery Rate', 'Energy Defense', 'All Basic Defenses Proc (When Attacking)'],
      stat5: ['Critical Rate', 'Cooldown Duration', 'Critical Damage', 'Dodge', 'All Basic Defenses'],
      stat6: ['Fire Resist', 'Mind Resist', 'Movement Speed', 'Lightning Resist', 'Max HP'],
    }),
  officialCard('warofkings20096', 'WAR OF KINGS (2009) #6', warOfKingsSource, '5f34a733c6c94d3385b0ffb062ae599a_1794890723261',
    ['Recovery Rate', 'Cooldown Duration'], {
      stat3: ['Energy Defense', 'Ignore Defense', 'Physical Defense', 'Poison Resist', 'Cold Resist'],
      stat4: ['Attack Speed', 'Fire Resist', 'All Basic Defenses', 'Debuff Duration', 'Max HP Proc (When Attacking)'],
      stat5: ['All Basic Attacks', 'Movement Speed', 'Lightning Resist', 'Dodge', 'Critical Damage'],
      stat6: ['Critical Rate', 'Physical Attack', 'Mind Resist', 'Max HP', 'Energy Attack'],
    }),
];
