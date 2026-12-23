import test from 'node:test';
import assert from 'node:assert/strict';
import { createNormalRoundController } from '../src/game/normal-round-controller.js';
import { LEVELS } from '../src/game/levels.js';

function seededRandom(seed = 42) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function pairsOf(deck) {
  const byPair = new Map();
  for (const card of deck) {
    const group = byPair.get(card.pairId) || [];
    group.push(card.key);
    byPair.set(card.pairId, group);
  }
  return [...byPair.values()];
}

function makeBoard() {
  const calls = [];
  let lastPrepared = null;
  return {
    calls,
    get lastPrepared() { return lastPrepared; },
    preparedList: [],
    prepare(cards) {
      calls.push(['prepare', cards.length]);
      let resolvePreload;
      const gate = new Promise(resolve => { resolvePreload = resolve; });
      lastPrepared = { cards, resolvePreload, preload: () => gate };
      this.preparedList.push(lastPrepared);
      return lastPrepared;
    },
    resolveAll() { this.preparedList.forEach(p => p.resolvePreload?.()); },
    failNextPrepare() {
      this.prepare = () => {
        calls.push(['prepare']);
        lastPrepared = { cards: [], preload: () => Promise.reject(new Error('img')) };
        return lastPrepared;
      };
    },
    mount(prepared, options) { calls.push(['mount', options]); },
    getElement: key => ({ key }),
    setFlipped(key, flipped) { calls.push(['flip', key, flipped]); },
    markMatched(keys) { calls.push(['matched', keys]); },
    reorder(keys) { calls.push(['reorder', keys]); },
    clear() { calls.push(['clear']); }
  };
}

function makeProgress() {
  const calls = [];
  const rounds = new Map();
  let next = 0;
  return {
    calls,
    beginRound(level) {
      const handle = `round-${++next}`;
      rounds.set(handle, { level, status: 'active' });
      calls.push(['beginRound', level]);
      return handle;
    },
    cancelRound(handle) {
      calls.push(['cancelRound', handle]);
      const round = rounds.get(handle);
      if (round) round.status = 'cancelled';
      return Boolean(round);
    },
    completeRound(handle, completedAt) {
      calls.push(['completeRound', handle, completedAt]);
      return { newlyUnlocked: ['a1'], persisted: true };
    }
  };
}

function makeStorage() {
  const saved = [];
  return {
    saved,
    getItem: () => null,
    setItem(key, value) { saved.push([key, JSON.parse(value)]); }
  };
}

function makeTimers() {
  const pending = [];
  return {
    pending,
    set: (callback, ms) => { const entry = { callback, ms }; pending.push(entry); return entry; },
    clear: entry => { const i = pending.indexOf(entry); if (i >= 0) pending.splice(i, 1); },
    fire() { const entries = pending.splice(0); for (const e of entries) e.callback(); }
  };
}

function makeController(overrides = {}) {
  const board = makeBoard();
  const progress = makeProgress();
  const storage = makeStorage();
  const timers = makeTimers();
  const finishes = [];
  let ms = 0;
  let date = new Date(2026, 11, 20, 10, 0, 0);
  const controller = createNormalRoundController({
    board,
    random: overrides.random ?? seededRandom(),
    saveRound: round => {
      const rankings = { easy: [], medium: [], hard: [] };
      rankings[round.level] = [{ date: round.date, attempts: round.attempts, durationMs: round.durationMs }];
      storage.setItem('memogato.rankings', JSON.stringify(rankings));
    },
    achievementProgress: progress,
    now: () => date,
    nowMs: () => ms,
    setTimeout: timers.set,
    clearTimeout: timers.clear,
    onFinish: result => finishes.push(result)
  });
  return { board, progress, storage, timers, finishes, controller, tick: v => { ms += v; }, setMs: v => { ms = v; } };
}

async function prepare(ctx, levelId = 'easy') {
  const promise = ctx.controller.prepare(levelId);
  ctx.board.lastPrepared.resolvePreload();
  return promise;
}

test('prepare resolves ready after preload, mounts the grid and begins the achievement round', async () => {
  const ctx = makeController();
  assert.equal((await prepare(ctx)).status, 'ready');
  const mount = ctx.board.calls.find(c => c[0] === 'mount');
  assert.equal(mount[1].columns, LEVELS.easy.columns);
  assert.equal(mount[1].rows, LEVELS.easy.rows);
  assert.deepEqual(ctx.progress.calls.filter(c => c[1] !== null), [['beginRound', 'easy']]);
  assert.equal(ctx.finishes.length, 0);
});

test('prepare resolves cancelled when superseded by a newer prepare', async () => {
  const ctx = makeController();
  const first = ctx.controller.prepare('easy');
  const second = ctx.controller.prepare('medium');
  ctx.board.resolveAll();
  assert.equal((await second).status, 'ready');
  assert.equal((await first).status, 'cancelled');
});

test('prepare resolves load-failed when preload rejects without consuming anything', async () => {
  const ctx = makeController();
  ctx.board.failNextPrepare();
  assert.equal((await ctx.controller.prepare('easy')).status, 'load-failed');
  assert.equal(ctx.finishes.length, 0);
  assert.equal(ctx.progress.calls.filter(c => c[1] !== null).length, 0);
  assert.equal(ctx.board.calls.filter(c => c[0] === 'mount').length, 0);
});

test('cancel during pending preload invalidates it without mounting or finishing', async () => {
  const ctx = makeController();
  const promise = ctx.controller.prepare('easy');
  ctx.controller.cancel();
  ctx.board.lastPrepared.resolvePreload();
  assert.equal((await promise).status, 'cancelled');
  assert.equal(ctx.board.calls.filter(c => c[0] === 'mount').length, 0);
  assert.equal(ctx.finishes.length, 0);
});

test('mismatch flips back after the delay only for the current generation', async () => {
  const ctx = makeController();
  await prepare(ctx);
  const deck = ctx.board.lastPrepared.cards;
  const [a] = [deck[0].key];
  const b = deck.find(c => c.pairId !== deck[0].pairId).key;
  ctx.controller.select(a);
  ctx.tick(10);
  ctx.controller.select(b);
  assert.deepEqual(ctx.board.calls.filter(c => c[0] === 'flip'), [['flip', a, true], ['flip', b, true]]);

  ctx.timers.fire();
  const unflips = ctx.board.calls.filter(c => c[0] === 'flip' && !c[2]);
  assert.equal(unflips.length, 2);
  ctx.controller.select(deck[0].key);
  assert.equal(ctx.board.calls.filter(c => c[0] === 'flip' && c[2]).length, 3);
});

test('restart during a pending mismatch discards the stale timer', async () => {
  const ctx = makeController();
  await prepare(ctx);
  const deck = ctx.board.lastPrepared.cards;
  ctx.controller.select(deck[0].key);
  ctx.controller.select(deck.find(c => c.pairId !== deck[0].pairId).key);
  const restart = ctx.controller.restart();
  ctx.board.lastPrepared.resolvePreload();
  assert.equal((await restart).status, 'ready');
  ctx.timers.fire();
  const unflips = ctx.board.calls.filter(c => c[0] === 'flip' && !c[2]);
  assert.equal(unflips.length, 0);
});

test('victory completes once with a single civil timestamp for ranking and achievements', async () => {
  const ctx = makeController();
  await prepare(ctx);
  const deck = ctx.board.lastPrepared.cards;
  ctx.setMs(1000);
  for (const [first, second] of pairsOf(deck)) {
    ctx.controller.select(first);
    ctx.tick(50);
    ctx.controller.select(second);
    ctx.tick(50);
  }
  assert.equal(ctx.finishes.length, 1);
  const completed = ctx.progress.calls.find(c => c[0] === 'completeRound');
  const [key, rankings] = ctx.storage.saved[0];
  assert.equal(key, 'memogato.rankings');
  assert.equal(completed[2], rankings.easy[0].date);
  ctx.controller.select(deck[0].key);
  assert.equal(ctx.finishes.length, 1);
  assert.equal(ctx.storage.saved.length, 1);
});

test('pause/resume discount paused time from the round duration', async () => {
  const ctx = makeController();
  await prepare(ctx);
  const deck = ctx.board.lastPrepared.cards;
  const pairs = pairsOf(deck);
  ctx.setMs(1000);
  ctx.controller.select(pairs[0][0]);
  ctx.tick(500);
  ctx.controller.select(pairs[0][1]);
  ctx.tick(300);
  ctx.controller.pause();
  ctx.tick(5000);
  ctx.controller.resume();
  for (const [first, second] of pairs.slice(1)) {
    ctx.controller.select(first);
    ctx.tick(100);
    ctx.controller.select(second);
    ctx.tick(100);
  }
  const [, rankings] = ctx.storage.saved[0];
  // last selection at 7700; duration = 7700 - 1000 - 5000 = 1700
  assert.equal(rankings.easy[0].durationMs, 1700);
});

test('calls without an active round are ignored', async () => {
  const ctx = makeController();
  ctx.controller.select('card-0');
  ctx.controller.pause();
  ctx.controller.resume();
  ctx.controller.restart();
  ctx.controller.cancel();
  ctx.controller.dispose();
  assert.equal(ctx.finishes.length, 0);
  assert.equal((await ctx.controller.prepare('easy')).status, 'cancelled');
});

test('dispose is idempotent and invalidates pending work', async () => {
  const ctx = makeController();
  const promise = ctx.controller.prepare('easy');
  ctx.controller.dispose();
  ctx.controller.dispose();
  ctx.board.lastPrepared.resolvePreload();
  assert.equal((await promise).status, 'cancelled');
  assert.ok(ctx.progress.calls.filter(c => c[0] === 'cancelRound').length >= 1);
  assert.equal(ctx.finishes.length, 0);
});
