import test from 'node:test';
import assert from 'node:assert/strict';
import { createDailyController } from '../src/app/daily-controller.js';

const t = key => key;

function fakeClassList() {
  const set = new Set();
  return {
    add: (...names) => names.forEach(name => set.add(name)),
    remove: (...names) => names.forEach(name => set.delete(name)),
    toggle: (name, force) => { (force ?? !set.has(name)) ? set.add(name) : set.delete(name); },
    contains: name => set.has(name)
  };
}

function fakeElement() {
  return {
    classList: fakeClassList(),
    style: {},
    tabIndex: -1,
    setAttribute() {},
    getAttribute: () => null
  };
}

function makeBoardView() {
  const calls = [];
  const elements = new Map();
  let failPreload = false;
  return {
    calls,
    failPreload() { failPreload = true; },
    prepare(cards, options) {
      calls.push(['prepare', cards.length, options?.backSrc ?? null]);
      const items = cards.map(card => ({ card }));
      for (const item of items) elements.set(item.card.key, fakeElement());
      return {
        items,
        preload: () => failPreload ? Promise.reject(new Error('img')) : Promise.resolve()
      };
    },
    mount(prepared, options) { calls.push(['mount', options.rows, options.columns]); },
    reorder(keys) { calls.push(['reorder', keys.length]); },
    getElement: key => elements.get(key),
    setFlipped() {},
    markMatched() {},
    setKeyboardSelectable() {},
    clear() {}
  };
}

function makeDaily(overrides = {}) {
  const calls = [];
  const state = { offered: 'eco', available: true, reason: null, admitted: true, persisted: true };
  return {
    calls,
    state,
    offeredChallengeId: () => state.offered,
    currentDateKey: () => '2026-12-20',
    admissionStatus: () => ({ available: state.available, reason: state.reason, used: 0, remaining: null }),
    consumeAttempt(dateKey, challengeId, requestId) {
      calls.push(['consume', challengeId, requestId]);
      return state.admitted
        ? { admitted: true, dateKey, challengeId, used: 1 }
        : { admitted: false, reason: state.reason };
    },
    complete(dateKey, challengeId) {
      calls.push(['complete', dateKey, challengeId]);
      return { persisted: state.persisted };
    },
    retryComplete: () => ({ persisted: true })
  };
}

function makeCtx(overrides = {}) {
  const daily = makeDaily();
  const boardView = makeBoardView();
  const events = { preparing: 0, admissionError: [], loadFailed: 0, finish: [], notice: [] };
  const controller = createDailyController({
    daily,
    t,
    boardView,
    random: () => 0.5,
    devMode: overrides.devMode ?? false,
    body: { classList: fakeClassList() },
    setTimeout: (cb) => setTimeout(cb, 0),
    clearTimeout,
    setInterval,
    clearInterval,
    onPreparing: () => { events.preparing += 1; },
    onAdmissionError: reason => events.admissionError.push(reason),
    onLoadFailed: () => { events.loadFailed += 1; },
    onFinish: result => events.finish.push(result),
    onNotice: text => events.notice.push(text)
  });
  return { daily, boardView, events, controller };
}

test('prepare validates offer, preloads, consumes the attempt and mounts', async () => {
  const ctx = makeCtx();
  const result = await ctx.controller.prepare('eco');
  assert.equal(result.status, 'ready');
  assert.equal(result.attempt, 1);
  assert.equal(result.dateKey, '2026-12-20');
  assert.deepEqual(ctx.daily.calls, [['consume', 'eco', 'admission-1']]);
  assert.equal(ctx.events.preparing, 1);
  assert.ok(ctx.boardView.calls.some(c => c[0] === 'mount'));
});

test('prepare denies without preloading when the offer changed', async () => {
  const ctx = makeCtx();
  const result = await ctx.controller.prepare('triplet');
  assert.deepEqual(result, { status: 'denied', reason: 'changed' });
  assert.deepEqual(ctx.events.admissionError, ['changed']);
  assert.equal(ctx.boardView.calls.filter(c => c[0] === 'prepare').length, 0);
});

test('prepare denies when admission is unavailable', async () => {
  const ctx = makeCtx();
  ctx.daily.state.available = false;
  ctx.daily.state.reason = 'completed';
  const result = await ctx.controller.prepare('eco');
  assert.deepEqual(result, { status: 'denied', reason: 'completed' });
  assert.equal(ctx.boardView.calls.filter(c => c[0] === 'prepare').length, 0);
});

test('revalidation after preload denies a changed offer without consuming an attempt', async () => {
  const ctx = makeCtx();
  const board = ctx.boardView;
  const originalPrepare = board.prepare.bind(board);
  board.prepare = (cards, options) => {
    const prepared = originalPrepare(cards, options);
    prepared.preload = () => {
      ctx.daily.state.offered = 'darkness';
      return Promise.resolve();
    };
    return prepared;
  };
  const result = await ctx.controller.prepare('eco');
  assert.deepEqual(result, { status: 'denied', reason: 'changed' });
  assert.equal(ctx.daily.calls.filter(c => c[0] === 'consume').length, 0);
});

test('preload failure reports load-failed without consuming an attempt', async () => {
  const ctx = makeCtx();
  ctx.boardView.failPreload();
  const result = await ctx.controller.prepare('eco');
  assert.equal(result.status, 'load-failed');
  assert.equal(ctx.events.loadFailed, 1);
  assert.equal(ctx.daily.calls.filter(c => c[0] === 'consume').length, 0);
});

test('cancel during preload cancels the admission without consuming', async () => {
  const ctx = makeCtx();
  ctx.boardView.prepare = () => ({
    items: [],
    preload: () => {
      ctx.controller.cancel();
      return Promise.resolve();
    }
  });
  const result = await ctx.controller.prepare('eco');
  assert.equal(result.status, 'cancelled');
  assert.equal(ctx.daily.calls.filter(c => c[0] === 'consume').length, 0);
});

test('sequence restart consumes an attempt through the challenge controller', async () => {
  const ctx = makeCtx({ devMode: true });
  ctx.daily.state.offered = 'sequence';
  const result = await ctx.controller.prepare('sequence');
  assert.equal(result.status, 'ready');
  assert.deepEqual(ctx.controller.restart(), { status: 'restarted', attempt: 1 });
  const consumes = ctx.daily.calls.filter(c => c[0] === 'consume');
  assert.equal(consumes.length, 2);
  assert.ok(consumes.every(c => c[1] === 'sequence'));
  assert.match(consumes[1][2], /^restart-/);
});

test('complete persists through the daily progress with the active dateKey', async () => {
  const ctx = makeCtx();
  await ctx.controller.prepare('eco');
  assert.deepEqual(ctx.controller.complete({ challengeId: 'eco' }), { persisted: true });
  assert.deepEqual(ctx.daily.calls.find(c => c[0] === 'complete'), ['complete', '2026-12-20', 'eco']);
});

test('dispose is idempotent and cancels the active round', async () => {
  const ctx = makeCtx();
  const result = await ctx.controller.prepare('eco');
  ctx.controller.dispose();
  ctx.controller.dispose();
  assert.equal((await ctx.controller.prepare('eco')).status, 'cancelled');
  assert.equal(result.controller.restart().status, 'ignored');
});
