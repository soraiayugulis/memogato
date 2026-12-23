import { createInitialProgress, isValidProgress, applyCompletion } from './achievements.js';

export const PROGRESS_KEY = 'memogato.progress.v1';

export function createAchievementProgress({ storage } = {}) {
  let progress = createInitialProgress();
  let persistenceStatus = 'temporary';

  try {
    const raw = storage.getItem(PROGRESS_KEY);
    if (raw === null) {
      persistenceStatus = 'saved';
    } else {
      const parsed = JSON.parse(raw);
      if (isValidProgress(parsed)) {
        progress = parsed;
        persistenceStatus = 'saved';
      }
    }
  } catch {}

  function getSnapshot() {
    return {
      snapshot: {
        version: progress.version,
        completions: { ...progress.completions },
        unlockedAt: { ...progress.unlockedAt }
      },
      persistenceStatus
    };
  }

  const rounds = new WeakMap();
  let activeRound = null;

  function beginRound(level) {
    if (!Object.keys(progress.completions).includes(level)) return null;
    if (activeRound) rounds.get(activeRound).status = 'cancelled';
    const handle = Object.freeze({});
    rounds.set(handle, { level, status: 'active' });
    activeRound = handle;
    return handle;
  }

  function cancelRound(handle) {
    const round = rounds.get(handle);
    if (round?.status !== 'active') return false;
    round.status = 'cancelled';
    if (activeRound === handle) activeRound = null;
    return true;
  }

  function completeRound(handle, completedAt) {
    const round = rounds.get(handle);
    if (handle !== activeRound || round?.status !== 'active') {
      return { ...getSnapshot(), newlyUnlocked: [] };
    }
    const result = applyCompletion(progress, { level: round.level, completedAt });
    if (result.progress === progress) return { ...getSnapshot(), newlyUnlocked: [] };

    round.status = 'consumed';
    activeRound = null;
    progress = result.progress;
    if (persistenceStatus !== 'temporary') {
      persistenceStatus = 'pending-write';
      try {
        storage.setItem(PROGRESS_KEY, JSON.stringify(progress));
        persistenceStatus = 'saved';
      } catch {}
    }
    return { ...getSnapshot(), newlyUnlocked: result.newlyUnlocked };
  }

  return { getSnapshot, beginRound, cancelRound, completeRound };
}
