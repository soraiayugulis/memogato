import test from 'node:test';
import assert from 'node:assert/strict';
import { createFlashSession } from '../src/challenges/flash-session.js';
import { CHALLENGES } from '../src/challenges/definitions.js';
import { createFlashController } from '../src/challenges/flash-controller.js';

function context(options = {}) {
  let time = 0;
  const pending = new Set();
  const calls = [];
  const results = [];
  const session = createFlashSession({ config: CHALLENGES.flash, random: () => 0, now: () => time });
  const view = {
    mount: prepared => calls.push(['mount', prepared]),
    render: state => calls.push(['render', state]),
    clear: () => calls.push(['clear'])
  };
  const controller = createFlashController({
    session, targetsView: view,
    setTimeout(callback, ms) { const timer = { callback, ms }; pending.add(timer); return timer; },
    clearTimeout: timer => pending.delete(timer),
    onFinish: result => results.push(result),
    ...options,
    timing: { startDelayMs: 0, ...options.timing }
  });
  function tick() {
    const timer = [...pending][0];
    assert.ok(timer, 'a timer must be pending');
    pending.delete(timer);
    time += timer.ms;
    timer.callback();
    return timer.ms;
  }
  function presentation(length) {
    const keys = [];
    for (let index = 0; index < length; index += 1) {
      keys.push(session.snapshot().highlightedKey);
      assert.equal(tick(), 600);
      assert.equal(session.snapshot().highlightedKey, null);
      assert.equal(tick(), 250);
    }
    assert.equal(session.snapshot().phase, 'awaiting-input');
    return keys;
  }
  return { session, controller, calls, results, pending, tick, presentation };
}

test('initial countdown keeps all targets unmarked and starts once after three seconds', () => {
  const ctx = context({ timing: { startDelayMs: 3000 } });
  ctx.controller.mount({ items: [] });
  const state = () => ctx.calls.filter(([type]) => type === 'render').at(-1)[1];
  for (const remaining of [3, 2, 1]) {
    assert.equal(state().phase, 'countdown');
    assert.equal(state().countdown, remaining);
    assert.equal(state().highlightedKey, null);
    assert.equal(ctx.controller.select(ctx.session.snapshot().targets[0].key, 100).type, 'ignored');
    assert.equal(ctx.controller.mount({ items: [] }), null);
    assert.equal(ctx.pending.size, 1);
    assert.equal(ctx.tick(), 1000);
  }
  assert.equal(state().phase, 'presenting');
  assert.notEqual(state().highlightedKey, null);
  ctx.presentation(4);
  ctx.controller.select(ctx.session.snapshot().targets[1].key, 7000);
  assert.equal(ctx.results[0].durationMs, 4000);
});

test('cancelling the countdown invalidates queued callbacks without starting presentation', () => {
  const ctx = context({ timing: { startDelayMs: 3000 } });
  ctx.controller.mount({ items: [] });
  const stale = [...ctx.pending][0].callback;
  ctx.controller.cancel();
  const count = ctx.calls.length;
  stale();
  assert.equal(ctx.calls.length, count);
  assert.equal(ctx.pending.size, 0);
  assert.equal(ctx.session.snapshot().phase, 'cancelled');
  assert.equal(ctx.session.snapshot().highlightedKey, null);
  assert.equal(ctx.results.length, 0);
});

test('zero preparation starts one presentation and ignores duplicate mount and early selection', () => {
  const ctx = context();
  ctx.controller.mount({ items: [] });
  const key = ctx.session.snapshot().highlightedKey;
  assert.equal(ctx.controller.select(key).type, 'ignored');
  assert.equal(ctx.controller.mount({ items: [] }), null);
  assert.equal(ctx.pending.size, 1);
  assert.equal(ctx.calls.filter(([type]) => type === 'mount').length, 1);
  ctx.presentation(4);
  assert.equal(ctx.pending.size, 0);
});

test('FLA-AC-02/04/05: scheduler separates repeats and advances through preserved prefixes', () => {
  const ctx = context({ timing: { startDelayMs: 3000 } });
  ctx.controller.mount({ items: [] });
  for (let second = 0; second < 3; second += 1) assert.equal(ctx.tick(), 1000);
  const prefixes = [];
  for (const [stage, length] of [4, 6, 8].entries()) {
    if (stage > 0) assert.equal(ctx.tick(), 900);
    const keys = ctx.presentation(length);
    prefixes.push(keys);
    keys.forEach((key, index) => ctx.controller.select(key, stage * 10000 + index * 100));
    if (stage < 2) {
      assert.equal(ctx.session.snapshot().phase, 'stage-break');
      assert.equal(ctx.controller.select(keys[0]).type, 'ignored');
    }
  }
  assert.deepEqual(prefixes[1].slice(0, 4), prefixes[0]);
  assert.deepEqual(prefixes[2].slice(0, 6), prefixes[1]);
  assert.equal(ctx.results.length, 1);
  assert.equal(ctx.results[0].status, 'completed');
  assert.equal(ctx.pending.size, 0);
  assert.equal(ctx.controller.select(prefixes[0][0]).type, 'ignored');
  ctx.controller.dispose();
  assert.equal(ctx.results.length, 1);
});

test('timings are injectable and reject negative or nonfinite durations', () => {
  const ctx = context({ timing: { highlightMs: 20, gapMs: 10 } });
  ctx.controller.mount({ items: [] });
  assert.equal(ctx.tick(), 20);
  assert.equal(ctx.tick(), 10);
  ctx.controller.cancel();
  for (const value of [-1, NaN, Infinity]) {
    for (const field of ['gapMs', 'startDelayMs']) {
      assert.throws(() => context({ timing: { [field]: value } }), /timing/);
    }
  }
});

test('cancellation from a state observer does not schedule another timer', () => {
  let controller;
  const ctx = context({ onStateChange: () => controller.cancel() });
  controller = ctx.controller;
  controller.mount({ items: [] });
  assert.equal(ctx.pending.size, 0);
  assert.equal(ctx.session.snapshot().phase, 'cancelled');
});

test('layout theme is owned until cancellation and released once even after a terminal result', () => {
  const classes = new Set();
  const body = { classList: { add: name => classes.add(name), remove: name => classes.delete(name) } };
  const ctx = context({ body });
  ctx.controller.mount({ items: [] });
  assert.equal(classes.has('theme-flash'), true);
  const keys = ctx.presentation(4);
  const wrong = ctx.session.snapshot().targets.find(target => target.key !== keys[0]).key;
  ctx.controller.select(wrong, 5000);
  ctx.controller.cancel();
  assert.equal(classes.has('theme-flash'), false);
  assert.equal(ctx.calls.filter(([type]) => type === 'clear').length, 1);
  ctx.controller.dispose();
  assert.equal(ctx.calls.filter(([type]) => type === 'clear').length, 1);
});

test('first incorrect selection finishes once and stops all scheduling', () => {
  const ctx = context();
  ctx.controller.mount({ items: [] });
  const keys = ctx.presentation(4);
  const wrong = ctx.session.snapshot().targets.find(target => target.key !== keys[0]).key;
  ctx.controller.select(wrong, 5000);
  ctx.controller.select(wrong, 5100);
  assert.equal(ctx.results.length, 1);
  assert.equal(ctx.results[0].status, 'failed');
  assert.equal(ctx.pending.size, 0);
});

test('FLA-AC-13/14: cancellation invalidates even an already queued callback in every phase', () => {
  for (const phase of ['presenting', 'awaiting-input', 'stage-break']) {
    const ctx = context();
    ctx.controller.mount({ items: [] });
    if (phase !== 'presenting') {
      const keys = ctx.presentation(4);
      if (phase === 'stage-break') keys.forEach((key, index) => ctx.controller.select(key, 5000 + index * 100));
    }
    const stale = [...ctx.pending].map(timer => timer.callback);
    ctx.controller.cancel();
    const callCount = ctx.calls.length;
    stale.forEach(callback => callback());
    assert.equal(ctx.calls.length, callCount);
    assert.equal(ctx.session.snapshot().phase, 'cancelled');
    assert.equal(ctx.pending.size, 0);
    assert.equal(ctx.results.length, 0);
    ctx.controller.dispose();
    assert.equal(ctx.controller.mount({ items: [] }), null);
  }
});
