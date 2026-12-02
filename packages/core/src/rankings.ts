import type { Character, ContentType } from '@mff-data-hub/types';

type ModeScoreContent = keyof Character['scores'];

export function getTopCharacters(content: ContentType, characters: Character[], count = 6) {
  const scoreKey = isModeScoreContent(content) ? content : undefined;
  return characters
    .map((character) => ({ character, score: content === 'PVE Overall' ? pveOverallScore(character) : scoreKey ? character.scores[scoreKey] : 0 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, count);
}

function isModeScoreContent(content: ContentType): content is ModeScoreContent {
  return content !== 'PVP' && content !== 'PVE Overall';
}

export function pveOverallScore(character: Character) {
  const scores = character.scores;
  return Math.round(((scores['World Boss'] * 0.34) + (scores['Infinity Challenge'] * 0.26) + (scores.ABL * 0.22) + (scores.ABX * 0.18)) * 10) / 10;
}

export function getModeTop3(characters: Character[]) {
  return {
    pve: [
      { label: 'PVE 종합', rows: getTopCharacters('PVE Overall', characters, 3) },
      { label: '인피니티 챌린지', rows: getTopCharacters('Infinity Challenge', characters, 3) },
      { label: 'ABX', rows: getTopCharacters('ABX', characters, 3) },
      { label: 'ABL', rows: getTopCharacters('ABL', characters, 3) }
    ],
    pvp: [
      { label: '팀 배틀 아레나', rows: getTopCharacters('Team Battle Arena', characters, 3) },
      { label: '아더월드', rows: getTopCharacters('Otherworld', characters, 3) },
      { label: '타임라인', rows: getTopCharacters('Timeline Battle', characters, 3) }
    ]
  };
}
