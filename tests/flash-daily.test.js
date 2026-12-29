import test from 'node:test';
import assert from 'node:assert/strict';
import { createDailyChallengeProgress, DAILY_ATTEMPTS_STORAGE_KEY, DAILY_STORAGE_KEY } from '../src/daily/daily-progress.js';
import { challengeForDateKey } from '../src/daily/calendar.js';
import { createDailyController } from '../src/app/daily-controller.js';

function context() {
  const records = new Map();
  const events = [];
  const timers = new Set();
  let date = new Date(2026, 11, 25, 23, 59);
  let timestamp = 0;
  let state = null;
  let failWrites = false;
  let preload = () => Promise.resolve();
  const storage = {
    getItem: key => records.get(key) ?? null,
    setItem(key, value) {
      if (failWrites) throw new Error('storage unavailable');
      records.set(key, value);
      events.push('persist');
    },
    removeItem: key => records.delete(key)
  };
  const daily = createDailyChallengeProgress({ storage, now: () => date, challengeOverride: 'flash' });
  const view = {
    prepare(targets) { events.push('prepare'); return { targets, preload: () => preload() }; },
    mount() { events.push('mount'); },
    render(snapshot) { state = snapshot; },
    clear() { events.push('clear'); },
    getElement: key => key
  };
  const controller = createDailyController({
    daily, t: key => key, flashTargetsView: view,
    boardView: { prepare() { throw new Error('pair view must not prepare flash'); } },
    random: () => 0, now: () => timestamp,
    setTimeout(callback, ms) { const timer = { callback, ms }; timers.add(timer); return timer; },
    clearTimeout: timer => timers.delete(timer),
    onPreparing: () => events.push('preparing'),
    onAdmissionError: reason => events.push(`denied:${reason}`),
    onRestartDenied: reason => events.push(`restart-denied:${reason}`),
    onRestarted: () => events.push('restarted'),
    onLoadFailed: () => events.push('load-failed'),
    onFinish: result => { events.push(result.status); controller.complete(result); }
  });
  function tick() {
    const timer = [...timers][0];
    assert.ok(timer);
    timers.delete(timer);
    timestamp += timer.ms;
    timer.callback();
  }
  function presentation(length) {
    while (state.phase === 'countdown') tick();
    const keys = [];
    for (let index = 0; index < length; index += 1) {
      keys.push(state.highlightedKey);
      tick();
      tick();
    }
    return keys;
  }
  return {
    records, storage, daily, controller, events, timers, view, tick, presentation,
    get state() { return state; },
    get timestamp() { return timestamp; },
    advance: ms => { timestamp += ms; },
    setDate: value => { date = value; },
    failWrites: value => { failWrites = value; },
    setPreload: value => { preload = value; }
  };
}

const used = ctx => ctx.daily.admissionStatus('2026-12-25', 'flash').used;

test('FLA-AC-10/15/17: flash persists before mount, deduplicates requests and caps at three', async () => {
  const ctx = context();
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const admission = await ctx.controller.prepare('flash');
    assert.equal(admission.status, 'ready');
    assert.equal(admission.attempt, attempt);
    assert.equal(used(ctx), attempt);
    ctx.controller.cancel();
    assert.equal(ctx.timers.size, 0);
  }
  assert.equal((await ctx.controller.prepare('flash')).reason, 'exhausted');
  assert.ok(ctx.events.indexOf('persist') < ctx.events.indexOf('mount'));
  const restored = createDailyChallengeProgress({ storage: ctx.storage });
  assert.equal(restored.admissionStatus('2026-12-25', 'flash').remaining, 0);
  const second = context();
  const receipt = second.daily.consumeAttempt('2026-12-25', 'flash', 'same');
  assert.deepEqual(second.daily.consumeAttempt('2026-12-25', 'flash', 'same'), receipt);
  assert.equal(used(second), 1);
});

test('FLA-AC-11: corrupt payloads are quarantined; unavailable storage still fails closed', () => {
  for (const key of [DAILY_ATTEMPTS_STORAGE_KEY, DAILY_STORAGE_KEY]) {
    const ctx = context();
    ctx.records.set(key, '{invalid');
    assert.equal(ctx.daily.consumeAttempt('2026-12-25', 'flash', 'request').admitted, true);
    assert.equal(ctx.records.get(`${key}.corrupt`), '{invalid');
  }
  const progress = createDailyChallengeProgress({ storage: null });
  assert.equal(progress.admissionStatus('2026-12-25', 'flash').reason, 'storage');
});

test('FLA-AC-10/11: failed preload or consumption never mounts or starts presentation', async () => {
  for (const failure of ['preload', 'storage']) {
    const ctx = context();
    if (failure === 'preload') ctx.setPreload(() => Promise.reject(new Error('image')));
    else ctx.failWrites(true);
    assert.notEqual((await ctx.controller.prepare('flash')).status, 'ready');
    assert.equal(ctx.events.includes('mount'), false);
    assert.equal(ctx.timers.size, 0);
    assert.equal(used(ctx), 0);
  }
});

test('FLA-AC-10: superseded preload cannot charge or publish a stale attempt', async () => {
  const ctx = context();
  let release;
  ctx.setPreload(() => new Promise(resolve => { release = resolve; }));
  const old = ctx.controller.prepare('flash');
  ctx.setPreload(() => Promise.resolve());
  await ctx.controller.prepare('flash');
  release();
  assert.equal((await old).status, 'cancelled');
  assert.equal(used(ctx), 1);
  ctx.controller.dispose();
});

test('FLA-AC-12/16: failed restart preserves active presentation; success replaces it after persistence', async () => {
  const ctx = context();
  const original = await ctx.controller.prepare('flash');
  const highlighted = ctx.state.highlightedKey;
  ctx.failWrites(true);
  assert.equal((await ctx.controller.restart()).status, 'denied');
  assert.equal(ctx.state.highlightedKey, highlighted);
  assert.equal(ctx.timers.size, 1);
  assert.equal(used(ctx), 1);
  assert.ok(ctx.events.includes('restart-denied:storage'));
  ctx.failWrites(false);
  const result = await ctx.controller.restart();
  assert.equal(result.status, 'restarted');
  assert.equal(result.attempt, 2);
  assert.notEqual(result.controller, original.controller);
  assert.equal(ctx.timers.size, 1);
  assert.equal(ctx.state.stepsCompletedInStage, 0);
  ctx.controller.dispose();
});

test('duplicate restart and cancellation during preload cannot consume or revive a stale round', async () => {
  const ctx = context();
  await ctx.controller.prepare('flash');
  let release;
  ctx.setPreload(() => new Promise(resolve => { release = resolve; }));
  const pending = ctx.controller.restart();
  assert.equal((await ctx.controller.restart()).status, 'ignored');
  ctx.controller.cancel();
  release();
  assert.equal((await pending).status, 'cancelled');
  assert.equal(used(ctx), 1);
  assert.equal(ctx.timers.size, 0);
});

test('an obsolete restart cannot unlock duplicate requests for a newer active round', async () => {
  const ctx = context();
  await ctx.controller.prepare('flash');
  let releaseOld;
  ctx.setPreload(() => new Promise(resolve => { releaseOld = resolve; }));
  const oldRestart = ctx.controller.restart();
  ctx.controller.cancel();
  ctx.setPreload(() => Promise.resolve());
  await ctx.controller.prepare('flash');
  let releaseNew;
  ctx.setPreload(() => new Promise(resolve => { releaseNew = resolve; }));
  const newRestart = ctx.controller.restart();
  releaseOld();
  await oldRestart;
  assert.deepEqual(ctx.controller.restart(), { status: 'ignored' });
  ctx.controller.cancel();
  releaseNew();
  await newRestart;
});

test('victory during restart preload invalidates replacement without another charge', async () => {
  const ctx = context();
  await ctx.controller.prepare('flash');
  let release;
  ctx.setPreload(() => new Promise(resolve => { release = resolve; }));
  const pending = ctx.controller.restart();
  for (const [stage, length] of [4, 6, 8].entries()) {
    if (stage > 0) ctx.tick();
    ctx.presentation(length).forEach((key, index) => ctx.controller.select(key, stage * 10000 + index * 100));
  }
  release();
  assert.equal((await pending).status, 'cancelled');
  assert.equal(used(ctx), 0);
  assert.equal(JSON.parse(ctx.records.get(DAILY_ATTEMPTS_STORAGE_KEY)).attempts['2026-12-25'].used, 1);
  assert.equal(ctx.daily.admissionStatus('2026-12-25', 'flash').reason, 'completed');
  ctx.controller.dispose();
});

test('flash success stays blocked in memory without a free retry or refunded attempt', () => {
  const ctx = context();
  ctx.daily.consumeAttempt('2026-12-25', 'flash', 'request');
  ctx.failWrites(true);
  assert.equal(ctx.daily.complete('2026-12-25', 'flash').persisted, false);
  assert.equal(ctx.daily.admissionStatus('2026-12-25', 'flash').reason, 'completed');
  ctx.setDate(new Date(2026, 11, 26));
  ctx.failWrites(false);
  assert.equal(ctx.daily.complete('2026-12-25', 'flash').persisted, false);
  assert.equal(ctx.daily.retryComplete, undefined);
  assert.equal(JSON.parse(ctx.records.get(DAILY_ATTEMPTS_STORAGE_KEY)).attempts['2026-12-25'].used, 1);
  assert.equal(ctx.records.has(DAILY_STORAGE_KEY), false);
});

test('FLA-AC-19: active completion keeps original date; a new admission uses current date', async () => {
  const ctx = context();
  await ctx.controller.prepare('flash');
  ctx.setDate(new Date(2026, 11, 26, 0, 1));
  for (const [stage, length] of [4, 6, 8].entries()) {
    if (stage > 0) ctx.tick();
    ctx.presentation(length).forEach((key, index) => ctx.controller.select(key, stage * 10000 + index * 100));
  }
  const completions = JSON.parse(ctx.records.get(DAILY_STORAGE_KEY)).completions;
  assert.equal(completions['2026-12-25'].challengeId, 'flash');
  assert.equal(completions['2026-12-26'], undefined);
  assert.equal((await ctx.controller.prepare('flash')).dateKey, '2026-12-26');
  ctx.controller.dispose();
});

test('midnight during preload is denied rather than silently charging a different date', async () => {
  const ctx = context();
  ctx.setPreload(() => { ctx.setDate(new Date(2026, 11, 26)); return Promise.resolve(); });
  assert.equal((await ctx.controller.prepare('flash')).reason, 'changed');
  assert.equal(ctx.records.has(DAILY_ATTEMPTS_STORAGE_KEY), false);
});

test('failed or foreign results cannot complete the active flash day', async () => {
  const ctx = context();
  await ctx.controller.prepare('flash');
  assert.equal(ctx.controller.complete({ challengeId: 'flash', status: 'failed' }).persisted, false);
  assert.equal(ctx.controller.complete({ challengeId: 'eco', status: 'completed' }).persisted, false);
  assert.equal(ctx.records.has(DAILY_STORAGE_KEY), false);
  ctx.controller.dispose();
});

test('FLA-AC-18: flash follows triplet in the existing five-day rotation without an activation gate', () => {
  const dates = ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04', '2026-01-05', '2026-01-06'];
  assert.deepEqual(dates.map(challengeForDateKey), ['eco', 'darkness', 'sequence', 'triplet', 'flash', 'eco']);
  const progress = createDailyChallengeProgress({ now: () => new Date(2026, 0, 5) });
  assert.equal(progress.offeredChallengeId(), 'flash');
});

test('REF-AC-10/15: the flash daily model follows monotonic time and all 18 moves, then freezes at victory', async () => {
  const ctx = context();
  await ctx.controller.prepare('flash');
  assert.deepEqual(ctx.controller.metrics(), { attempt: 1, limit: 3, moves: 0, timeMs: 0, penaltyMs: 0 });
  for (const [stage, length] of [4, 6, 8].entries()) {
    if (stage > 0) ctx.tick();
    const keys = ctx.presentation(length);
    assert.equal(ctx.controller.metrics().timeMs, ctx.timestamp - 3000);
    for (const key of keys) {
      ctx.advance(100);
      ctx.controller.select(key);
    }
    assert.equal(ctx.controller.metrics().moves, [4, 10, 18][stage]);
  }
  const final = ctx.controller.metrics();
  assert.equal(final.timeMs, ctx.timestamp - 3000);
  ctx.advance(100000);
  assert.deepEqual(ctx.controller.metrics(), final);
  assert.equal(ctx.timers.size, 0);
  assert.equal((await ctx.controller.prepare('flash')).reason, 'completed');
  ctx.controller.dispose();
});
