const LEVEL_IDS = Object.freeze(['easy', 'medium', 'hard']);

export const ACHIEVEMENTS = Object.freeze([
  Object.freeze({
    id: 'first-hard-completion',
    nameKey: 'achievement.first-hard-completion.name',
    descriptionKey: 'achievement.first-hard-completion.description',
    isSatisfied: completions => completions.hard >= 1
  }),
  Object.freeze({
    id: 'five-games-one-level',
    nameKey: 'achievement.five-games-one-level.name',
    descriptionKey: 'achievement.five-games-one-level.description',
    isSatisfied: completions => LEVEL_IDS.some(level => completions[level] >= 5)
  }),
  Object.freeze({
    id: 'all-levels-played',
    nameKey: 'achievement.all-levels-played.name',
    descriptionKey: 'achievement.all-levels-played.description',
    isSatisfied: completions => LEVEL_IDS.every(level => completions[level] >= 1)
  })
]);

export function createInitialProgress() {
  return {
    version: 1,
    completions: { easy: 0, medium: 0, hard: 0 },
    unlockedAt: {}
  };
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasExactKeys(value, keys) {
  return isRecord(value) && Object.keys(value).length === keys.length
    && keys.every(key => Object.hasOwn(value, key));
}

function isCanonicalDate(value) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString() === value;
}

export function isValidProgress(value) {
  if (!hasExactKeys(value, ['version', 'completions', 'unlockedAt']) || value.version !== 1
      || !hasExactKeys(value.completions, LEVEL_IDS) || !isRecord(value.unlockedAt)) return false;

  return LEVEL_IDS.every(level => Number.isSafeInteger(value.completions[level]) && value.completions[level] >= 0)
    && Object.entries(value.unlockedAt).every(([id, date]) =>
      ACHIEVEMENTS.some(achievement => achievement.id === id) && isCanonicalDate(date))
    && ACHIEVEMENTS.every(achievement =>
      achievement.isSatisfied(value.completions) === Object.hasOwn(value.unlockedAt, achievement.id));
}

export function applyCompletion(progress, completion) {
  if (!isValidProgress(progress) || !isRecord(completion) || !LEVEL_IDS.includes(completion.level)
      || !isCanonicalDate(completion.completedAt)) return { progress, newlyUnlocked: [] };

  const { level, completedAt } = completion;
  const completions = {
    ...progress.completions,
    [level]: Math.min(Number.MAX_SAFE_INTEGER, progress.completions[level] + 1)
  };
  const unlockedAt = { ...progress.unlockedAt };
  const newlyUnlocked = [];

  for (const achievement of ACHIEVEMENTS) {
    if (achievement.isSatisfied(completions) && !Object.hasOwn(unlockedAt, achievement.id)) {
      unlockedAt[achievement.id] = completedAt;
      newlyUnlocked.push(achievement.id);
    }
  }

  return { progress: { version: 1, completions, unlockedAt }, newlyUnlocked };
}
