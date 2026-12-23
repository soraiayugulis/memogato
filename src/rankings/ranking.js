import { LEVELS } from '../game/levels.js';

export const RANKING_MAX = 5;

export function computeScore(round) {
  return round.attempts + Math.floor(round.durationMs / 1000);
}

export function compareRankings(a, b) {
  return computeScore(a) - computeScore(b)
      || a.attempts - b.attempts;
}

export function emptyRankings() {
  return { easy: [], medium: [], hard: [] };
}

export function isValidPayload(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
  return Object.keys(LEVELS)
    .every(level => parsed[level] === undefined || Array.isArray(parsed[level]));
}

export function initialRankingsLevel(rankings) {
  if (rankings.medium.length) return 'medium';
  if (rankings.easy.length) return 'easy';
  if (rankings.hard.length) return 'hard';
  return 'medium';
}
