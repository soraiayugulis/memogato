import { LEVELS } from '../game/levels.js';
import { RANKING_MAX, compareRankings, emptyRankings, isValidPayload } from './ranking.js';

export const RANKING_KEY = 'memogato.rankings';

function persistRankings(storage, rankings) {
  try {
    storage.setItem(RANKING_KEY, JSON.stringify(rankings));
    return true;
  } catch (error) {
    console.error('memogato: failed to save record', error);
    return false;
  }
}

export function loadRankings(storage) {
  let raw;
  try {
    raw = storage.getItem(RANKING_KEY);
  } catch {
    return emptyRankings();
  }
  if (!raw) return emptyRankings();

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }
  if (!isValidPayload(parsed)) {
    persistRankings(storage, emptyRankings());
    return emptyRankings();
  }

  return Object.fromEntries(
    Object.keys(LEVELS).map(level => [
      level,
      (parsed[level] || [])
        .filter(entry => entry && typeof entry === 'object')
        .sort(compareRankings)
        .slice(0, RANKING_MAX)
    ])
  );
}

export function saveRound(storage, round) {
  const level = round && LEVELS[round.level] ? round.level : null;
  if (!level) return;
  const rankings = loadRankings(storage);
  rankings[level] = [
    ...rankings[level],
    { date: round.date, attempts: round.attempts, durationMs: round.durationMs }
  ].sort(compareRankings).slice(0, RANKING_MAX);
  persistRankings(storage, rankings);
}

export function clearRankings(storage, level) {
  if (!LEVELS[level]) return;
  const rankings = loadRankings(storage);
  rankings[level] = [];
  persistRankings(storage, rankings);
}
