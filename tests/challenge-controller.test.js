import test from 'node:test';
import assert from 'node:assert/strict';
import { createChallengeController, ECO_OBSERVE_MS, ECO_RESOLVE_MS } from '../src/challenges/challenge-controller.js';
import { createChallengeSession } from '../src/challenges/challenge-session.js';
import { CHALLENGES } from '../src/challenges/definitions.js';
import { UNFLIP_DELAY_MS } from '../src/game/memory-game.js';

function seededRandom(seed = 7) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

const t = (key, params) => `${key}${params ? JSON.stringify(params) : ''}`;

function fakeClassList() {
  const set = new Set();
  return {
    add: (...names) => names.forEach(name => set.add(name)),
    remove: (...names) => names.forEach(name => set.delete(name)),
    toggle: (name, force) => { (force ?? !set.has(name)) ? set.add(name) : set.delete(name); },
    contains: name => set.has(name)
  };
}

function fakeElement(key) {
  const attributes = new Map();
  return {
    key,
    classList: fakeClassList(),
    style: {},
    tabIndex: -1,
    setAttribute: (name, value) => attributes.set(name, String(value)),
    getAttribute: name => attributes.get(name) ?? null,
    removeAttribute: name => attributes.delete(name),
    getBoundingClientRect: () => ({ left: 0, top: 0 })
  };
}

function makeBoardView() {
  const calls = [];
  const elements = new Map();
  return {
    calls,
    mount(prepared, options) {
      calls.push(['mount', options.rows, options.columns, options.order.length]);
      elements.clear();
      for (const item of prepared.items) elements.set(item.card.key, fakeElement(item.card.key));
    },
    reorder(keys) { calls.push(['reorder', [...keys]]); },
    getElement: key => elements.get(key),
    setFlipped() {},
    markMatched(keys) { calls.push(['matched', [...keys]]); },
    setKeyboardSelectable(key, selectable) {
      calls.push(['keyboard', key, selectable]);
      const element = elements.get(key);
      if (element) element.tabIndex = selectable ? 0 : -1;
    },
    clear() { calls.push(['clear']); }
  };
}

function makeTimers() {
  const pending = [];
  const intervals = [];
  return {
    pending,
    intervals,
    set: (callback, ms) => { const entry = { callback, ms }; pending.push(entry); return entry; },
    clear: entry => { const i = pending.indexOf(entry); if (i >= 0) pending.splice(i, 1); },
    setInt: callback => { intervals.push(callback); return callback; },
    clearInt: callback => { const i = intervals.indexOf(callback); if (i >= 0) intervals.splice(i, 1); },
    fire(ms) {
      const entries = pending.filter(e => e.ms === ms);
      entries.forEach(e => pending.splice(pending.indexOf(e), 1));
      for (const e of entries) e.callback();
    },
    fireAll() { const entries = pending.splice(0); for (const e of entries) e.callback(); }
  };
}

function makeCtx(challengeId = 'eco', overrides = {}) {
  const config = CHALLENGES[challengeId];
  const session = createChallengeSession({ config, random: seededRandom() });
  const boardView = makeBoardView();
  const timers = makeTimers();
  const events = { finish: [], notice: [], hideNotice: 0, restarted: [], denied: [] };
  const body = { classList: fakeClassList() };
  const prepared = { items: session.snapshot().cards.map(card => ({ card })) };
  const controller = createChallengeController({
    session,
    config,
    t,
    boardView,
    body,
    prefersReducedMotion: () => false,
    setTimeout: timers.set,
    clearTimeout: timers.clear,
    setInterval: timers.setInt,
    clearInterval: timers.clearInt,
    sequenceHud: overrides.sequenceHud ?? null,
    consumeRestartAttempt: overrides.consumeRestartAttempt ?? null,
    onFinish: result => events.finish.push(result),
    onNotice: text => events.notice.push(text),
    onHideNotice: () => { events.hideNotice += 1; },
    onRestarted: used => events.restarted.push(used),
    onRestartDenied: reason => events.denied.push(reason)
  });
  return { session, boardView, timers, events, body, prepared, controller };
}

function mount(ctx, used = 0) {
  return ctx.controller.mount(ctx.prepared, { used });
}

function mismatchPair(session) {
  const cards = session.snapshot().cards;
  const first = cards[0];
  const other = cards.find(card => card.pairId !== first.pairId);
  return [first.key, other.key];
}

test('mount applies grid and darkness theme without a notice callback', () => {
  const ctx = makeCtx('darkness');
  const mounted = mount(ctx);
  assert.deepEqual(ctx.boardView.calls[0], ['mount', 3, 4, 12]);
  assert.ok(ctx.body.classList.contains('theme-darkness'));
  assert.ok(!ctx.body.classList.contains('theme-sequence'));
  assert.equal(mounted.focusKey, null);
  assert.equal(ctx.events.hideNotice, 0);
});

test('mount enables keyboard affordances and returns the first key for sequence', () => {
  const ctx = makeCtx('sequence');
  const mounted = mount(ctx, 2);
  assert.ok(ctx.body.classList.contains('theme-sequence'));
  assert.equal(mounted.focusKey, ctx.session.snapshot().order[0]);
  assert.equal(ctx.boardView.calls.filter(c => c[0] === 'keyboard').length, 18);
  assert.equal(ctx.boardView.getElement(mounted.focusKey).getAttribute('aria-label'), 'sequence.cardHidden');
});

test('mismatch on eco runs the two-phase swap and resolves the session', () => {
  const ctx = makeCtx('eco');
  mount(ctx);
  const [a, b] = mismatchPair(ctx.session);
  ctx.controller.select(a);
  ctx.controller.select(b);
  assert.equal(ctx.session.snapshot().phase, 'observing');
  const [elA, elB] = [ctx.boardView.getElement(a), ctx.boardView.getElement(b)];

  ctx.timers.fire(ECO_OBSERVE_MS);
  assert.equal(ctx.session.snapshot().phase, 'resolving');
  assert.ok(elA.classList.contains('eco-swapping'));
  assert.ok(!elA.classList.contains('flip'));

  ctx.timers.fire(ECO_RESOLVE_MS);
  assert.equal(ctx.session.snapshot().phase, 'awaiting-selection');
  assert.ok(!elA.classList.contains('eco-swapping'));
  assert.ok(ctx.boardView.calls.some(c => c[0] === 'reorder'));
});

test('stale eco timers from a previous generation cannot resolve a newer round', () => {
  const ctx = makeCtx('eco');
  mount(ctx);
  const [a, b] = mismatchPair(ctx.session);
  ctx.controller.select(a);
  ctx.controller.select(b);
  ctx.controller.restart();
  assert.equal(ctx.session.snapshot().phase, 'awaiting-selection');
  ctx.timers.fireAll();
  assert.equal(ctx.session.snapshot().phase, 'awaiting-selection');
});

test('darkness mismatch unflips after the shared delay', () => {
  const ctx = makeCtx('darkness');
  mount(ctx);
  const [a, b] = mismatchPair(ctx.session);
  ctx.controller.select(a);
  ctx.controller.select(b);
  ctx.timers.fire(UNFLIP_DELAY_MS);
  assert.equal(ctx.session.snapshot().phase, 'awaiting-selection');
  assert.ok(!ctx.boardView.getElement(a).classList.contains('flip'));
  assert.ok(!ctx.boardView.getElement(b).classList.contains('flip'));
});

test('victory finishes once with the session result', () => {
  const ctx = makeCtx('darkness');
  mount(ctx);
  const byPair = new Map();
  for (const card of ctx.session.snapshot().cards) {
    const group = byPair.get(card.pairId) || [];
    group.push(card.key);
    byPair.set(card.pairId, group);
  }
  for (const [first, second] of byPair.values()) {
    ctx.controller.select(first);
    ctx.controller.select(second);
  }
  assert.equal(ctx.events.finish.length, 1);
  assert.equal(ctx.events.finish[0].challengeId, 'darkness');
  assert.equal(ctx.events.finish[0].status, 'completed');
  ctx.controller.select([...byPair.values()][0][0]);
  assert.equal(ctx.events.finish.length, 1);
});

test('sequence violation marks cards unselectable without a redundant notice', () => {
  const hud = { render() {}, reset() {} };
  const ctx = makeCtx('sequence', { sequenceHud: hud });
  mount(ctx, 1);
  const snapshot = ctx.session.snapshot();
  const wrongTarget = snapshot.targets.find(target => target.pairId !== snapshot.nextTargetId);
  const keys = snapshot.cards.filter(card => card.pairId === wrongTarget.pairId).map(card => card.key);
  ctx.controller.select(keys[0]);
  ctx.controller.select(keys[1]);
  assert.deepEqual(ctx.events.notice, []);
  assert.equal(ctx.session.snapshot().violations, 1);
  assert.equal(ctx.session.snapshot().penaltyMs, 20000);
  const matched = ctx.boardView.getElement(keys[0]);
  assert.equal(matched.tabIndex, -1);
  assert.ok(matched.getAttribute('aria-label').startsWith('sequence.cardFound'));
});

test('sequence restart denied resumes the session and reports the reason', () => {
  const ctx = makeCtx('sequence', {
    consumeRestartAttempt: () => ({ admitted: false, reason: 'exhausted' })
  });
  mount(ctx, 3);
  const result = ctx.controller.restart();
  assert.deepEqual(result, { status: 'denied', reason: 'exhausted' });
  assert.deepEqual(ctx.events.notice, []);
  assert.deepEqual(ctx.events.denied, ['exhausted']);
});

test('sequence restart admitted resets visuals and bumps the generation', () => {
  const ctx = makeCtx('sequence', {
    sequenceHud: { render() {}, reset() {} },
    consumeRestartAttempt: () => ({ admitted: true, used: 2 })
  });
  mount(ctx, 1);
  const cards = ctx.session.snapshot().cards;
  ctx.controller.select(cards[0].key);
  const result = ctx.controller.restart();
  assert.deepEqual(result, { status: 'restarted', attempt: 2 });
  assert.deepEqual(ctx.events.restarted, [2]);
  const element = ctx.boardView.getElement(cards[0].key);
  assert.ok(!element.classList.contains('flip'));
  assert.equal(element.getAttribute('aria-label'), 'sequence.cardHidden');
  assert.ok(ctx.boardView.calls.some(c => c[0] === 'reorder'));
});

test('pause and resume forward to the session', () => {
  const ctx = makeCtx('sequence');
  mount(ctx);
  const cards = ctx.session.snapshot().cards;
  ctx.controller.select(cards[0].key);
  ctx.controller.pause(1000);
  ctx.controller.resume(2000);
  const delta = ctx.session.snapshot(3000).durationMs - ctx.session.snapshot(2000).durationMs;
  assert.ok(Math.abs(delta - 1000) < 1, `expected ~1000ms elapsed, got ${delta}`);
});

test('cancel stops timers and removes theme classes', () => {
  const ctx = makeCtx('sequence', { sequenceHud: { render() {}, reset() {} } });
  mount(ctx, 1);
  const [a, b] = mismatchPair(ctx.session);
  ctx.controller.select(a);
  ctx.controller.select(b);
  ctx.controller.cancel();
  assert.ok(!ctx.body.classList.contains('theme-sequence'));
  assert.equal(ctx.session.snapshot().phase, 'cancelled');
  ctx.timers.fireAll();
  assert.equal(ctx.session.snapshot().phase, 'cancelled');
});

test('dispose is idempotent', () => {
  const ctx = makeCtx('darkness');
  mount(ctx);
  ctx.controller.dispose();
  ctx.controller.dispose();
  ctx.timers.fireAll();
  assert.equal(ctx.events.finish.length, 0);
});
