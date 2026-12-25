import { LEVELS } from './levels.js';
import { createDeck } from './deck.js';
import {
  UNFLIP_DELAY_MS,
  createGameState,
  selectCard,
  resolveMismatch,
  startRound,
  pauseRound,
  resumeRound
} from './memory-game.js';
export function createNormalRoundController({
  board,
  random = Math.random,
  saveRound = null,
  achievementProgress = null,
  now = () => new Date(),
  nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
  setTimeout: schedule = (callback, ms) => setTimeout(callback, ms),
  clearTimeout: cancelSchedule = id => clearTimeout(id),
  onFinish
} = {}) {
  let disposed = false;
  let generation = 0;
  let state = null;
  let levelId = null;
  let logicCards = [];
  let mismatchTimer = null;
  let achievementRound = null;

  function invalidate() {
    generation += 1;
    if (mismatchTimer !== null) {
      cancelSchedule(mismatchTimer);
      mismatchTimer = null;
    }
    achievementProgress?.cancelRound(achievementRound);
    achievementRound = null;
  }

  function finishRound() {
    const completedAt = now().toISOString();
    const attempts = state.attempts;
    const durationMs = state.lastDurationMs;
    const level = levelId;
    const handle = achievementRound;
    achievementRound = null;
    const progressResult = achievementProgress?.completeRound(handle, completedAt) ?? null;
    saveRound?.({ date: completedAt, attempts, durationMs, level });
    state = null;
    onFinish?.({ completedAt, attempts, durationMs, level, progressResult });
  }

  async function prepare(id) {
    if (disposed) return { status: 'cancelled' };
    invalidate();
    const gen = generation;
    const deck = createDeck(id, random);
    const prepared = board.prepare(deck);
    try {
      await prepared.preload();
    } catch {
      return gen === generation && !disposed ? { status: 'load-failed' } : { status: 'cancelled' };
    }
    if (gen !== generation || disposed) return { status: 'cancelled' };
    const level = LEVELS[id];
    board.mount(prepared, { rows: level.rows, columns: level.columns });
    logicCards = deck.map(({ key, pairId }) => ({ key, pairId }));
    state = createGameState(level.pairs);
    levelId = id;
    startRound(state);
    achievementRound = achievementProgress?.beginRound(id) ?? null;
    return { status: 'ready' };
  }

  function select(key) {
    if (!state || disposed) return;
    const outcome = selectCard(state, logicCards, key, nowMs());
    if (outcome.type === 'ignored') return;

    board.setFlipped(key, true);
    if (outcome.type === 'first-card-selected') return;

    if (outcome.type === 'match' || outcome.type === 'victory') {
      board.markMatched(outcome.cardKeys);
      if (outcome.type === 'victory') finishRound();
      return;
    }

    if (outcome.type === 'mismatch') {
      const gen = generation;
      mismatchTimer = schedule(() => {
        if (gen !== generation || !state) return;
        mismatchTimer = null;
        outcome.cardKeys.forEach(cardKey => board.setFlipped(cardKey, false));
        resolveMismatch(state);
      }, UNFLIP_DELAY_MS);
    }
  }

  function pause() {
    if (state) pauseRound(state, nowMs());
  }

  function resume() {
    if (state) resumeRound(state, nowMs());
  }

  function restart() {
    if (!levelId || disposed) return Promise.resolve({ status: 'cancelled' });
    return prepare(levelId);
  }

  function cancel() {
    invalidate();
    state = null;
    levelId = null;
    logicCards = [];
    board.clear();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancel();
  }

  return { prepare, select, pause, resume, restart, cancel, dispose, get levelId() { return levelId; } };
}
