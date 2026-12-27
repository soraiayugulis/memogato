import test from 'node:test';
import assert from 'node:assert/strict';
import { CHALLENGES, CHALLENGE_IDS } from '../src/challenges/definitions.js';
import { CARD_CATALOG } from '../src/game/levels.js';
import { createFlashSession } from '../src/challenges/flash-session.js';

const makeSession = (options = {}) => createFlashSession({ config: CHALLENGES.flash, random: () => 0, ...options });

function present(session, length) {
  const keys = [];
  for (let index = 0; index < length; index += 1) {
    keys.push(session.presentStep(index).key);
    session.clearHighlight();
  }
  session.completePresentation();
  return keys;
}

function answer(session, keys, start = 0) {
  return keys.map((key, index) => session.input(key, start + index * 100)).at(-1);
}

test('flash definition is immutable and independent of pair challenges', () => {
  assert.ok(CHALLENGE_IDS.includes('flash'));
  assert.equal(CHALLENGES.flash.targetCount, 5);
  assert.deepEqual(CHALLENGES.flash.stageLengths, [4, 6, 8]);
  assert.ok(Object.isFrozen(CHALLENGES.flash.stageLengths));
  assert.equal(CHALLENGES.sequence.pairCount, 9);
});

test('invalid flash configuration and interval fail explicitly', () => {
  assert.throws(() => createFlashSession(), /config/);
  for (const config of [{}, CHALLENGES.sequence, { ...CHALLENGES.flash, targetCount: 4 }]) {
    assert.throws(() => makeSession({ config }), /config/);
  }
  assert.throws(() => makeSession({ minInputIntervalMs: -1 }), /interval/);
});

test('FLA-AC-01: constant random terminates with five distinct targets and bounded repetition', () => {
  const session = makeSession();
  const { targets } = session.snapshot();
  assert.equal(targets.length, 5);
  assert.equal(new Set(targets.map(target => target.imageId)).size, 5);
  assert.equal(new Set(targets.map(target => target.position)).size, 5);
  assert.ok(targets.every(target => CARD_CATALOG.includes(target.imageId)));
  const first = present(session, 4);
  answer(session, first);
  session.beginStage();
  const second = present(session, 6);
  answer(session, second, 1000);
  session.beginStage();
  const third = present(session, 8);
  assert.deepEqual(second.slice(0, 4), first);
  assert.deepEqual(third.slice(0, 6), second);
  for (let index = 2; index < third.length; index += 1) {
    assert.ok(third[index] !== third[index - 1] || third[index] !== third[index - 2]);
  }
  assert.deepEqual(session.snapshot().targets, targets);
});

test('identical random sources reproduce targets and presentations', () => {
  const first = makeSession({ random: () => 0.7 });
  const second = makeSession({ random: () => 0.7 });
  assert.deepEqual(first.snapshot(), second.snapshot());
  assert.deepEqual(present(first, 4), present(second, 4));
});

test('FLA-AC-03: early input is discarded and presentation advances only in order', () => {
  const session = makeSession();
  const key = session.snapshot().targets[0].key;
  assert.equal(session.input(key, 0).type, 'ignored');
  assert.equal(session.presentStep(1).type, 'ignored');
  assert.equal(session.completePresentation().type, 'ignored');
  const keys = present(session, 4);
  assert.equal(session.snapshot().stepsCompletedInStage, 0);
  answer(session, keys);
  assert.equal(session.snapshot().phase, 'stage-break');
  assert.equal(session.input(key, 500).type, 'ignored');
});

test('FLA-AC-07: minimum interval accepts the boundary and ignores earlier and unknown input', () => {
  const session = makeSession();
  const keys = present(session, 4);
  session.input(keys[0], 0);
  assert.equal(session.input(keys[1], 99).type, 'ignored');
  assert.equal(session.input('unknown', 100).type, 'ignored');
  assert.equal(session.input(keys[1], 100).type, 'correct');
  assert.equal(session.snapshot().stepsCompletedInStage, 2);
});

test('FLA-AC-08: three stages win once and duration includes presentation and stage breaks', () => {
  let timestamp = 100;
  const session = makeSession({ now: () => timestamp });
  session.presentStep(0);
  for (const [index, length] of [4, 6, 8].entries()) {
    if (index > 0) session.beginStage();
    const keys = [];
    if (index === 0) {
      keys.push(session.snapshot().highlightedKey);
      session.clearHighlight();
      for (let step = 1; step < length; step += 1) {
        keys.push(session.presentStep(step).key);
        session.clearHighlight();
      }
      session.completePresentation();
    } else keys.push(...present(session, length));
    timestamp = 1000 * (index + 1);
    const event = answer(session, keys, timestamp);
    if (index === 2) {
      assert.equal(event.type, 'victory');
      assert.deepEqual(event.result, {
        challengeId: 'flash', ruleVersion: 1, status: 'completed', stagesCompleted: 3,
        stepsCompletedInStage: 0, durationMs: 3600, moves: 18
      });
    }
  }
  assert.equal(session.input(session.snapshot().targets[0].key, 5000).type, 'ignored');
  assert.equal(session.beginStage().type, 'ignored');
  session.cancel();
  assert.equal(session.snapshot().phase, 'completed');
});

test('FLA-AC-06/09: every error position is terminal with exact progress', () => {
  for (const [stage, length] of [4, 6, 8].entries()) {
    for (let mistake = 0; mistake < length; mistake += 1) {
      const session = makeSession();
      for (let previous = 0; previous < stage; previous += 1) {
        answer(session, present(session, [4, 6][previous]), previous * 1000);
        session.beginStage();
      }
      const keys = present(session, length);
      answer(session, keys.slice(0, mistake), stage * 1000);
      const wrong = session.snapshot().targets.find(target => target.key !== keys[mistake]).key;
      const event = session.input(wrong, stage * 1000 + mistake * 100);
      assert.equal(event.type, 'failure');
      assert.equal(event.result.stagesCompleted, stage);
      assert.equal(event.result.stepsCompletedInStage, mistake);
      assert.equal(session.input(wrong, 10000).type, 'ignored');
      assert.equal(session.snapshot().phase, 'failed');
    }
  }
});

test('cancel is terminal in every active phase without a victory result', () => {
  for (const phase of ['presenting', 'awaiting-input', 'stage-break']) {
    const session = makeSession();
    if (phase !== 'presenting') {
      const keys = present(session, 4);
      if (phase === 'stage-break') answer(session, keys);
    }
    session.cancel();
    session.cancel();
    assert.equal(session.snapshot().phase, 'cancelled');
    assert.equal(session.snapshot().highlightedKey, null);
    assert.equal(session.snapshot().result, null);
    assert.equal(session.presentStep(0).type, 'ignored');
    assert.equal(session.beginStage().type, 'ignored');
  }
});

test('snapshots and terminal results cannot mutate internal state or disclose future steps', () => {
  const session = makeSession();
  const snapshot = session.snapshot();
  assert.equal(snapshot.sequence, undefined);
  snapshot.targets[0].imageId = 'changed';
  assert.notEqual(session.snapshot().targets[0].imageId, 'changed');
  const keys = present(session, 4);
  const wrong = session.snapshot().targets.find(target => target.key !== keys[0]).key;
  const event = session.input(wrong, 100);
  event.result.status = 'completed';
  assert.equal(session.snapshot().result.status, 'failed');
});

test('REF-AC-10/11: flash counts accepted input across stages, including terminal error but not rejected input', () => {
  const session = makeSession();
  const key = session.snapshot().targets[0].key;
  session.input(key, 0);
  assert.equal(session.snapshot().moves, 0);
  const first = present(session, 4);
  session.input('unknown', 0);
  assert.equal(session.snapshot().moves, 0);
  session.input(first[0], 100);
  session.input(first[1], 199);
  assert.equal(session.snapshot().moves, 1);
  answer(session, first.slice(1), 200);
  assert.equal(session.snapshot().moves, 4);
  session.input(key, 1000);
  assert.equal(session.snapshot().moves, 4);
  session.beginStage();
  const second = present(session, 6);
  const wrong = session.snapshot().targets.find(target => target.key !== second[0]).key;
  const final = session.input(wrong, 2000);
  assert.equal(final.type, 'failure');
  assert.equal(final.result.moves, 5);
  assert.equal(session.snapshot().moves, 5);
  final.result.moves = 999;
  session.input(wrong, 3000);
  session.snapshot().moves = 999;
  assert.equal(session.snapshot().result.moves, 5);
  assert.equal(session.snapshot().moves, 5);
  assert.equal(makeSession().snapshot().moves, 0);
});

test('REF-AC-15: flash time starts on the first highlight, grows during presentation and breaks, and freezes on every terminal', () => {
  let timestamp = 1000;
  const session = makeSession({ now: () => timestamp });
  assert.equal(session.snapshot().durationMs, 0);
  timestamp = 4000;
  const keys = present(session, 4);
  timestamp = 5000;
  assert.equal(session.snapshot().durationMs, 1000);
  answer(session, keys, 5000);
  timestamp = 6000;
  assert.equal(session.snapshot().durationMs, 2000);
  session.cancel();
  timestamp = 100000;
  session.cancel();
  assert.equal(session.snapshot().durationMs, 2000);
  assert.equal(session.snapshot().result, null);
  assert.equal(session.pause, undefined);
  const failed = makeSession({ now: () => timestamp });
  const presentation = present(failed, 4);
  const wrong = failed.snapshot().targets.find(target => target.key !== presentation[0]).key;
  const result = failed.input(wrong, timestamp + 500).result;
  timestamp += 10000;
  assert.equal(failed.snapshot().durationMs, result.durationMs);
  assert.equal(failed.snapshot(0).durationMs, result.durationMs);
  const fresh = makeSession({ now: () => 1000 });
  fresh.presentStep(0);
  assert.equal(fresh.snapshot(0).durationMs, 0);
});
