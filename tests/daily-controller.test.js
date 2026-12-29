import test from 'node:test';
import assert from 'node:assert/strict';
import { createDailyController } from '../src/app/daily-controller.js';
import { createDailyChallengeProgress, DAILY_ATTEMPTS_STORAGE_KEY, DAILY_STORAGE_KEY } from '../src/daily/daily-progress.js';
import { CHALLENGES, dailyAttemptLimit } from '../src/challenges/definitions.js';
import { createChallengeSession } from '../src/challenges/challenge-session.js';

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

function metricsContext(id, records = new Map(), options = {}) {
  let date = new Date(2026, 11, 25, 23, 59);
  let timestamp = 0;
  let failWrites = false;
  let preload = () => Promise.resolve();
  let cards = [];
  const restarts = [];
  const storage = {
    getItem: key => records.get(key) ?? null,
    setItem(key, value) {
      if (failWrites) throw new Error('storage unavailable');
      records.set(key, value);
    }
  };
  const daily = createDailyChallengeProgress({ storage, now: () => date, challengeOverride: id });
  const boardView = makeBoardView();
  const prepare = boardView.prepare.bind(boardView);
  boardView.prepare = (nextCards, options) => {
    cards = nextCards;
    return { ...prepare(nextCards, options), preload: () => preload() };
  };
  const controller = createDailyController({
    daily, boardView, t, random: () => 0.5, now: () => timestamp,
    flashTargetsView: { prepare: () => ({ preload: () => preload() }), mount() {}, render() {}, clear() {} },
    body: { classList: fakeClassList() },
    setTimeout: () => 1, clearTimeout() {},
    onRestarted: attempt => restarts.push(attempt),
    onFinish: result => controller.complete(result),
    ...options
  });
  return {
    controller, daily, records, restarts, boardView,
    get cards() { return cards; },
    setTime: value => { timestamp = value; },
    setDate: value => { date = value; },
    setPreload: value => { preload = value; },
    failWrites: value => { failWrites = value; }
  };
}

for (const id of ['eco', 'darkness', 'sequence', 'triplet', 'flash']) {
  test(`REF-AC-09/12/13: ${id} exposes a detached normalized model without starting its clock`, async () => {
    const ctx = metricsContext(id);
    assert.equal(ctx.controller.metrics(), null);
    await ctx.controller.prepare(id);
    ctx.setTime(100000);
    assert.deepEqual(ctx.controller.metrics(), {
      attempt: 1, limit: dailyAttemptLimit(id), moves: 0, timeMs: 0, penaltyMs: 0
    });
    ctx.controller.metrics().attempt = 999;
    assert.equal(ctx.controller.metrics().attempt, 1);
    ctx.controller.cancel();
    assert.equal(ctx.controller.metrics(), null);
    ctx.controller.dispose();
  });
}

for (const id of ['eco', 'darkness', 'triplet']) {
  test(`REF-AC-12/14: ${id} counts successful start, direct restart and reentry only in memory`, async () => {
    const ctx = metricsContext(id);
    const first = await ctx.controller.prepare(id);
    assert.equal(first.attempt, 1);
    assert.deepEqual(first.controller.restart(), { status: 'restarted', attempt: 2 });
    assert.equal(ctx.controller.metrics().attempt, 2);
    assert.deepEqual(ctx.restarts, [2]);
    ctx.controller.cancel();
    assert.equal(first.controller.restart().status, 'ignored');
    assert.equal((await ctx.controller.prepare(id)).attempt, 3);
    assert.equal(ctx.controller.metrics().limit, null);
    assert.equal(ctx.records.size, 0);
    ctx.controller.dispose();
    const reloaded = metricsContext(id, ctx.records);
    assert.equal((await reloaded.controller.prepare(id)).attempt, 1);
    reloaded.controller.dispose();
  });

  test(`REF-AC-08/14: ${id} does not count failed, cancelled, superseded or denied preparations`, async () => {
    const ctx = metricsContext(id);
    ctx.setPreload(() => Promise.reject(new Error('image unavailable')));
    assert.equal((await ctx.controller.prepare(id)).status, 'load-failed');
    let release;
    ctx.setPreload(() => new Promise(resolve => { release = resolve; }));
    const old = ctx.controller.prepare(id);
    ctx.setPreload(() => Promise.resolve());
    assert.equal((await ctx.controller.prepare(id)).attempt, 1);
    release();
    assert.equal((await old).status, 'cancelled');
    assert.equal(ctx.controller.metrics().attempt, 1);
    ctx.controller.cancel();
    ctx.daily.offeredChallengeId = () => 'sequence';
    assert.equal((await ctx.controller.prepare(id)).reason, 'changed');
    ctx.daily.offeredChallengeId = () => id;
    assert.equal((await ctx.controller.prepare(id)).attempt, 2);
    assert.equal(ctx.records.size, 0);
    ctx.controller.dispose();
  });

  for (const persisted of [true, false]) {
    test(`REF-AC-14/21: ${id} victory blocks replay with persistence ${persisted}`, async () => {
      const ctx = metricsContext(id);
      await ctx.controller.prepare(id);
      ctx.failWrites(!persisted);
      const groups = new Map();
      for (const card of ctx.cards) groups.set(card.pairId, [...(groups.get(card.pairId) ?? []), card.key]);
      for (const keys of groups.values()) for (const key of keys) ctx.controller.select(key);
      assert.equal((await ctx.controller.prepare(id)).reason, 'completed');
      assert.equal(ctx.controller.metrics().attempt, 1);
      assert.equal(ctx.controller.restart().status, 'ignored');
      assert.equal(ctx.records.has(DAILY_ATTEMPTS_STORAGE_KEY), false);
      assert.equal(ctx.records.has(DAILY_STORAGE_KEY), persisted);
      ctx.controller.dispose();
      const reloaded = metricsContext(id, ctx.records);
      const next = await reloaded.controller.prepare(id);
      assert.equal(next.status, persisted ? 'denied' : 'ready');
      if (!persisted) assert.equal(next.attempt, 1);
      reloaded.controller.dispose();
    });
  }
}

test('REF-AC-13/14: unlimited counters are isolated by challenge and date, preserving the active number until restart', async () => {
  const ctx = metricsContext('eco');
  await ctx.controller.prepare('eco');
  ctx.controller.restart();
  ctx.daily.offeredChallengeId = () => 'darkness';
  assert.equal((await ctx.controller.prepare('darkness')).attempt, 1);
  ctx.daily.offeredChallengeId = () => 'eco';
  assert.equal((await ctx.controller.prepare('eco')).attempt, 3);
  ctx.setDate(new Date(2026, 11, 26));
  assert.equal(ctx.controller.metrics().attempt, 3);
  assert.equal(ctx.controller.activeDateKey, '2026-12-25');
  assert.equal(ctx.controller.restart().attempt, 1);
  assert.equal(ctx.controller.activeDateKey, '2026-12-26');
  assert.equal(ctx.controller.metrics().attempt, 1);
  assert.equal(ctx.records.size, 0);
  ctx.controller.dispose();
});

test('REF-AC-09/15: sequence normalizes raw duration plus penalties without renaming domain attempts', async () => {
  const ctx = metricsContext('sequence');
  await ctx.controller.prepare('sequence');
  const targets = createChallengeSession({ config: CHALLENGES.sequence, random: () => 0.5 }).snapshot().targets;
  ctx.setTime(1000);
  for (const card of ctx.cards.filter(card => card.pairId === targets[1].pairId)) ctx.controller.select(card.key);
  ctx.setTime(3500);
  assert.deepEqual(ctx.controller.metrics(), { attempt: 1, limit: 3, moves: 1, timeMs: 22500, penaltyMs: 20000 });
  ctx.controller.pause();
  ctx.setTime(6000);
  assert.equal(ctx.controller.metrics().timeMs, 22500);
  ctx.controller.resume();
  ctx.setTime(6500);
  assert.equal(ctx.controller.metrics().timeMs, 23000);
  ctx.failWrites(true);
  assert.equal(ctx.controller.restart().status, 'denied');
  assert.equal(ctx.controller.metrics().attempt, 1);
  assert.equal(ctx.controller.metrics().moves, 1);
  ctx.failWrites(false);
  ctx.setDate(new Date(2026, 11, 26));
  assert.equal(ctx.controller.restart().attempt, 1);
  assert.equal(ctx.controller.activeDateKey, '2026-12-26');
  assert.deepEqual(ctx.controller.metrics(), { attempt: 1, limit: 3, moves: 0, timeMs: 0, penaltyMs: 0 });
  ctx.controller.dispose();
});

async function finishSequence(ctx, { violate } = {}) {
  const targets = createChallengeSession({ config: CHALLENGES.sequence, random: () => 0.5 }).snapshot().targets;
  const groups = new Map();
  for (const card of ctx.cards) groups.set(card.pairId, [...(groups.get(card.pairId) ?? []), card.key]);
  const targetIds = targets.map(target => target.pairId);
  const ordered = violate ? [targetIds[1], targetIds[0], targetIds[2]] : targetIds;
  const rest = [...groups.keys()].filter(pairId => !targetIds.includes(pairId));
  for (const pairId of [...ordered, ...rest]) for (const key of groups.get(pairId)) ctx.controller.select(key);
}

test('sequence victory zeroes the persisted counter; a violating finish keeps attempts and admission', async () => {
  const ctx = metricsContext('sequence');
  await ctx.controller.prepare('sequence');
  await finishSequence(ctx, { violate: true });
  assert.equal(ctx.daily.admissionStatus('2026-12-25', 'sequence').available, true);
  assert.equal(JSON.parse(ctx.records.get(DAILY_ATTEMPTS_STORAGE_KEY)).attempts['2026-12-25'].used, 1);
  assert.equal(ctx.records.has(DAILY_STORAGE_KEY), false);
  assert.equal((await ctx.controller.prepare('sequence')).attempt, 2);
  await finishSequence(ctx);
  assert.equal(ctx.daily.admissionStatus('2026-12-25', 'sequence').reason, 'completed');
  assert.equal(JSON.parse(ctx.records.get(DAILY_ATTEMPTS_STORAGE_KEY)).attempts['2026-12-25'].used, 0);
  assert.equal((await ctx.controller.prepare('sequence')).reason, 'completed');
  ctx.controller.dispose();
});

for (const id of ['sequence', 'flash']) {
  test(`REF-AC-13/22: ${id} uses persisted admitted numbers and preserves the third round when restart is denied`, async () => {
    const ctx = metricsContext(id);
    assert.equal((await ctx.controller.prepare(id)).attempt, 1);
    for (const attempt of [2, 3]) {
      assert.equal((await ctx.controller.restart()).attempt, attempt);
      assert.equal(ctx.controller.metrics().attempt, attempt);
    }
    assert.equal((await ctx.controller.restart()).reason, 'exhausted');
    assert.equal(ctx.controller.metrics().attempt, 3);
    assert.deepEqual(JSON.parse(ctx.records.get(DAILY_ATTEMPTS_STORAGE_KEY)), {
      version: 1, attempts: { '2026-12-25': { challengeId: id, used: 3 } }
    });
    assert.equal(ctx.records.size, 1);
    ctx.controller.dispose();
  });
}

for (const id of ['eco', 'darkness', 'triplet']) {
  test(`REF-AC-14/21: ${id} completion after midnight keeps the admitted date while the next day starts at one`, async () => {
    const ctx = metricsContext(id);
    await ctx.controller.prepare(id);
    ctx.controller.restart();
    ctx.setDate(new Date(2026, 11, 26));
    const groups = new Map();
    for (const card of ctx.cards) groups.set(card.pairId, [...(groups.get(card.pairId) ?? []), card.key]);
    for (const keys of groups.values()) for (const key of keys) ctx.controller.select(key);
    assert.equal(ctx.controller.metrics().attempt, 2);
    assert.deepEqual(JSON.parse(ctx.records.get(DAILY_STORAGE_KEY)), {
      version: 1, completions: { '2026-12-25': { challengeId: id, ruleVersion: 1 } }
    });
    assert.equal((await ctx.controller.prepare(id)).attempt, 1);
    assert.equal(ctx.controller.activeDateKey, '2026-12-26');
    assert.equal(ctx.records.has(DAILY_ATTEMPTS_STORAGE_KEY), false);
    ctx.controller.dispose();
  });
}

function statusContext(id, options = {}) {
  const models = [];
  const intervals = new Map();
  const statusView = { render: model => models.push({ ...model }), reset() {}, stopFeedback() {} };
  const ctx = metricsContext(id, new Map(), {
    statusView,
    setInterval(callback, ms) { const timer = { callback, ms }; intervals.set(timer, timer); return timer; },
    clearInterval: timer => intervals.delete(timer),
    ...options
  });
  return Object.assign(ctx, { models, intervals, tick: () => [...intervals.values()].forEach(timer => timer.callback()) });
}

for (const id of ['eco', 'darkness', 'sequence', 'triplet', 'flash']) {
  test(`REF-AC-15/24: ${id} owns one injected 250 ms status timer and ignores obsolete callbacks`, async () => {
    const ctx = statusContext(id);
    await ctx.controller.prepare(id);
    assert.equal(ctx.models.at(-1).attempt, 1);
    assert.equal(ctx.intervals.size, 1);
    const old = [...ctx.intervals.values()][0];
    assert.equal(old.ms, 250);
    ctx.setTime(1000);
    ctx.tick();
    assert.equal(ctx.models.at(-1).timeMs, 0);
    ctx.controller.cancel();
    assert.equal(ctx.intervals.size, 0);
    const count = ctx.models.length;
    old.callback();
    assert.equal(ctx.models.length, count);
    await ctx.controller.prepare(id);
    assert.equal(ctx.intervals.size, 1);
    const nextCount = ctx.models.length;
    old.callback();
    assert.equal(ctx.models.length, nextCount);
    ctx.controller.dispose();
    assert.equal(ctx.intervals.size, 0);
  });
}

test('REF-AC-15/16: status uses monotonic reads, immediate moves and penalties, and pause/restart without duplicate timers', async () => {
  const ctx = statusContext('sequence');
  await ctx.controller.prepare('sequence');
  const targets = createChallengeSession({ config: CHALLENGES.sequence, random: () => 0.5 }).snapshot().targets;
  ctx.setTime(1000);
  for (const card of ctx.cards.filter(card => card.pairId === targets[1].pairId)) ctx.controller.select(card.key);
  assert.equal(ctx.models.at(-1).moves, 1);
  assert.equal(ctx.models.at(-1).timeMs, 20000);
  ctx.setTime(3456);
  ctx.tick();
  assert.equal(ctx.models.at(-1).timeMs, 22456);
  ctx.controller.pause();
  assert.equal(ctx.intervals.size, 0);
  ctx.setTime(10000);
  ctx.controller.resume();
  ctx.controller.resume();
  assert.equal(ctx.intervals.size, 1);
  assert.equal(ctx.models.at(-1).timeMs, 22456);
  ctx.controller.restart();
  assert.equal(ctx.models.at(-1).attempt, 2);
  assert.equal(ctx.models.at(-1).timeMs, 0);
  assert.equal(ctx.intervals.size, 1);
  ctx.controller.dispose();
  assert.equal(ctx.intervals.size, 0);
});

test('REF-AC-15/24: final status is rendered between ticks before finish notification and no terminal timer survives', async () => {
  let notified;
  const ctx = statusContext('eco', { onFinish: result => {
    notified = { timeMs: ctx.models.at(-1).timeMs, timers: ctx.intervals.size };
    ctx.controller.complete(result);
  } });
  await ctx.controller.prepare('eco');
  const old = [...ctx.intervals.values()][0];
  ctx.setTime(127);
  const first = ctx.cards[0].key;
  ctx.controller.select(first);
  ctx.setTime(1127);
  const groups = new Map();
  for (const card of ctx.cards) groups.set(card.pairId, [...(groups.get(card.pairId) ?? []), card.key]);
  for (const keys of groups.values()) for (const key of keys) ctx.controller.select(key);
  assert.equal(ctx.models.at(-1).timeMs, 1000);
  assert.equal(ctx.models.at(-1).moves, 9);
  assert.deepEqual(notified, { timeMs: 1000, timers: 0 });
  assert.equal(ctx.intervals.size, 0);
  const count = ctx.models.length;
  ctx.setTime(100000);
  old.callback();
  assert.equal(ctx.models.length, count);
  ctx.controller.dispose();
});

test('REF-AC-15/24: a denied sequence restart resumes one status timer without changing the admitted model', async () => {
  const ctx = statusContext('sequence');
  await ctx.controller.prepare('sequence');
  ctx.controller.restart();
  ctx.controller.restart();
  ctx.controller.pause();
  assert.equal(ctx.intervals.size, 0);
  assert.equal(ctx.controller.restart().reason, 'exhausted');
  assert.equal(ctx.intervals.size, 1);
  assert.equal(ctx.models.at(-1).attempt, 3);
  ctx.controller.dispose();
});

test('REF-AC-15/24: flash keeps its status timer during failed replacement and never pauses it', async () => {
  const ctx = statusContext('flash');
  await ctx.controller.prepare('flash');
  const old = [...ctx.intervals.values()][0];
  ctx.controller.pause();
  assert.equal(ctx.intervals.size, 1);
  ctx.setPreload(() => Promise.reject(new Error('image unavailable')));
  assert.equal((await ctx.controller.restart()).reason, 'load-failed');
  assert.equal(ctx.intervals.size, 1);
  assert.equal(ctx.models.at(-1).attempt, 1);
  ctx.setPreload(() => Promise.resolve());
  await ctx.controller.restart();
  assert.equal(ctx.models.at(-1).attempt, 2);
  assert.equal(ctx.intervals.size, 1);
  const count = ctx.models.length;
  old.callback();
  assert.equal(ctx.models.length, count);
  ctx.controller.dispose();
  assert.equal(ctx.intervals.size, 0);
});
