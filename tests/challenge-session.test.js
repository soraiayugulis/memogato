import test from 'node:test';
import assert from 'node:assert/strict';
import { createChallengeSession } from '../src/challenges/challenge-session.js';
import { CHALLENGES } from '../src/challenges/definitions.js';

const ECO_CONFIG = Object.freeze({
  id: 'eco',
  level: 'medium',
  rows: 6,
  columns: 3,
  pairCount: 9
});

const DARKNESS_CONFIG = Object.freeze({
  id: 'darkness',
  rows: 3,
  columns: 4,
  pairCount: 6
});

function seededRandom(seed = 42) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function makeSession(overrides = {}) {
  return createChallengeSession({ config: ECO_CONFIG, random: seededRandom(), ...overrides });
}

function pairsOf(snapshot) {
  const byPair = new Map();
  for (const card of snapshot.cards) {
    const group = byPair.get(card.pairId) || [];
    group.push(card.key);
    byPair.set(card.pairId, group);
  }
  return [...byPair.values()];
}

function playAllPairs(session, startTs = 0) {
  let ts = startTs;
  const outcomes = [];
  for (const [first, second] of pairsOf(session.snapshot())) {
    session.select(first, ts);
    outcomes.push(session.select(second, (ts += 100)));
    ts += 100;
  }
  return outcomes;
}

test('missing or invalid config fails explicitly', () => {
  assert.throws(() => createChallengeSession(), /config/);
  assert.throws(() => createChallengeSession({}), /config/);
  assert.throws(() => createChallengeSession({ config: { ...ECO_CONFIG, id: 'outro' } }), /id/);
  assert.throws(() => createChallengeSession({ config: { ...ECO_CONFIG, level: 'hard' } }), /level|pairCount/);
  assert.throws(() => createChallengeSession({ config: { ...ECO_CONFIG, columns: 4 } }), /grid|fit/);
  assert.throws(() => createChallengeSession({ config: { ...ECO_CONFIG, pairCount: 8 } }), /pairCount/);
});

test('ECO-AC-01: session has 18 cards, 9 pairs, 2 instances and unique keys', () => {
  const snapshot = makeSession().snapshot();
  assert.equal(snapshot.cards.length, 18);
  assert.equal(snapshot.order.length, 18);
  assert.equal(new Set(snapshot.order).size, 18);
  const pairs = pairsOf(snapshot);
  assert.equal(pairs.length, 9);
  for (const pair of pairs) assert.equal(pair.length, 2);
});

test('ECO-AC-01: same random source produces same composition and order', () => {
  const a = createChallengeSession({ config: ECO_CONFIG, random: seededRandom(7) }).snapshot();
  const b = createChallengeSession({ config: ECO_CONFIG, random: seededRandom(7) }).snapshot();
  assert.deepEqual(a.order, b.order);
  assert.deepEqual(a.cards, b.cards);
});

test('ECO-AC-02: first selection reveals card without counting an attempt and starts the timer', () => {
  const session = makeSession();
  const [first] = session.snapshot().order;
  const outcome = session.select(first, 1000);
  assert.equal(outcome.type, 'first');
  assert.equal(session.snapshot().attempts, 0);
  assert.deepEqual(session.snapshot().openKeys, [first]);
});

test('second valid selection counts one attempt', () => {
  const session = makeSession();
  const [[first, second]] = pairsOf(session.snapshot());
  session.select(first, 0);
  const outcome = session.select(second, 100);
  assert.equal(outcome.type, 'match');
  assert.equal(session.snapshot().attempts, 1);
  assert.deepEqual(session.snapshot().matchedKeys, [first, second]);
  assert.deepEqual(session.snapshot().openKeys, []);
});

test('ECO-AC-07: same, matched or unknown card are ignored without metrics', () => {
  const session = makeSession();
  const [[first, second]] = pairsOf(session.snapshot());
  assert.equal(session.select('desconhecida', 0).type, 'ignored');
  session.select(first, 0);
  assert.equal(session.select(first, 10).type, 'ignored');
  session.select(second, 20);
  assert.equal(session.select(first, 30).type, 'ignored');
  assert.equal(session.snapshot().attempts, 1);
});

test('ECO-AC-09: ninth match produces a single success with attempts and duration', () => {
  const session = makeSession();
  const outcomes = playAllPairs(session, 1000);
  const victories = outcomes.filter(o => o.type === 'victory');
  assert.equal(victories.length, 1);
  const { result } = victories[0];
  assert.equal(result.challengeId, 'eco');
  assert.equal(result.ruleVersion, 1);
  assert.equal(result.status, 'completed');
  assert.equal(result.attempts, 9);
  assert.equal(result.durationMs, 1700);
  assert.equal(session.snapshot().phase, 'completed');
  assert.equal(session.select(session.snapshot().order[0], 99999).type, 'ignored');
});

test('pause and resume discount paused time; out-of-order calls do not change duration', () => {
  const session = makeSession();
  session.pause(0);
  session.resume(0);
  session.resume(0);

  const [[first, second]] = pairsOf(session.snapshot());
  session.select(first, 1000);
  session.pause(2000);
  session.pause(2500);
  session.resume(4000);
  session.resume(4500);
  const outcome = session.select(second, 5000);
  assert.equal(outcome.type, 'match');

  const matched = new Set(session.snapshot().matchedKeys);
  let ts = 6000;
  let victory = null;
  for (const [a, b] of pairsOf(session.snapshot())) {
    if (matched.has(a)) continue;
    session.select(a, ts);
    const last = session.select(b, (ts += 100));
    ts += 100;
    if (last.type === 'victory') victory = last;
  }
  assert.ok(victory);
  // last selection at 7500; duration = 7500 - 1000 - (4000-2000) = 4500
  assert.equal(victory.result.durationMs, 4500);
});

test('cancelled session cannot be reactivated', () => {
  const session = makeSession();
  session.cancel();
  assert.equal(session.snapshot().phase, 'cancelled');
  assert.equal(session.select(session.snapshot().order[0], 0).type, 'ignored');
  session.cancel();
  assert.equal(session.snapshot().phase, 'cancelled');
});

test('snapshot returns copies that do not allow external mutation', () => {
  const session = makeSession();
  const snapshot = session.snapshot();
  snapshot.order[0] = 'adulterado';
  snapshot.cards[0].pairId = 'adulterado';
  snapshot.openKeys.push('adulterado');
  const fresh = session.snapshot();
  assert.notEqual(fresh.order[0], 'adulterado');
  assert.notEqual(fresh.cards[0].pairId, 'adulterado');
  assert.equal(fresh.openKeys.length, 0);
});

function mismatchPair(snapshot) {
  const seen = new Map();
  for (const key of snapshot.order) {
    const card = snapshot.cards.find(c => c.key === key);
    const existing = seen.get(card.pairId);
    if (existing !== undefined) return [existing, key];
    seen.set(card.pairId, key);
  }
  throw new Error('no mismatch pair');
}

function differentPairKeys(snapshot) {
  const [a, b] = snapshot.order;
  const cardA = snapshot.cards.find(c => c.key === a);
  const other = snapshot.order.find(key => {
    const card = snapshot.cards.find(c => c.key === key);
    return card.pairId !== cardA.pairId;
  });
  return [a, other];
}

test('mismatch enters observation without swapping the order', () => {
  const session = makeSession();
  const before = session.snapshot().order;
  const [a, b] = differentPairKeys(session.snapshot());
  session.select(a, 0);
  const outcome = session.select(b, 100);
  assert.equal(outcome.type, 'mismatch');
  assert.equal(session.snapshot().phase, 'observing');
  assert.deepEqual(session.snapshot().order, before);
  assert.deepEqual(session.snapshot().openKeys, [a, b]);
  assert.deepEqual(session.snapshot().pendingMismatch.keys, [a, b]);
});

test('ECO-AC-05: selection during observation and resolution is ignored', () => {
  const session = makeSession();
  const [a, b] = differentPairKeys(session.snapshot());
  session.select(a, 0);
  session.select(b, 100);
  const third = session.snapshot().order.find(k => k !== a && k !== b);
  assert.equal(session.select(third, 200).type, 'ignored');
  session.beginMismatchResolution();
  assert.equal(session.select(third, 300).type, 'ignored');
  assert.equal(session.snapshot().attempts, 1);
});

test('ECO-AC-04: resolution swaps only the two positions, closes and releases selection', () => {
  const session = makeSession();
  const before = [...session.snapshot().order];
  const [a, b] = differentPairKeys(session.snapshot());
  session.select(a, 0);
  session.select(b, 100);
  session.beginMismatchResolution();
  assert.equal(session.snapshot().phase, 'resolving');
  assert.deepEqual(session.snapshot().order, before);

  session.completeMismatchResolution();
  const after = session.snapshot();
  assert.equal(after.phase, 'awaiting-selection');
  assert.equal(after.openKeys.length, 0);
  assert.equal(after.pendingMismatch, null);
  const expected = [...before];
  expected[before.indexOf(a)] = b;
  expected[before.indexOf(b)] = a;
  assert.deepEqual(after.order, expected);

  const third = after.order.find(k => k !== a && k !== b);
  assert.equal(session.select(third, 500).type, 'first');
});

test('ECO-AC-06: repeated or out-of-order start/resolution are ignored', () => {
  const session = makeSession();
  const [a, b] = differentPairKeys(session.snapshot());
  assert.equal(session.beginMismatchResolution().type, 'ignored');
  assert.equal(session.completeMismatchResolution().type, 'ignored');

  session.select(a, 0);
  session.select(b, 100);
  assert.equal(session.completeMismatchResolution().type, 'ignored');
  session.beginMismatchResolution();
  assert.equal(session.beginMismatchResolution().type, 'ignored');
  session.completeMismatchResolution();
  const expected = [...session.snapshot().order];
  assert.equal(session.completeMismatchResolution().type, 'ignored');
  assert.deepEqual(session.snapshot().order, expected);
});

test('ECO-AC-10: restart restores initial order, keys and zeroes metrics', () => {
  const session = makeSession();
  const initial = session.snapshot();
  const [a, b] = differentPairKeys(initial);
  session.select(a, 0);
  session.select(b, 100);
  session.beginMismatchResolution();

  session.restart();
  const restarted = session.snapshot();
  assert.equal(restarted.phase, 'awaiting-selection');
  assert.deepEqual(restarted.order, initial.order);
  assert.deepEqual(restarted.cards, initial.cards);
  assert.equal(restarted.attempts, 0);
  assert.equal(restarted.openKeys.length, 0);
  assert.equal(restarted.matchedKeys.length, 0);
  assert.equal(restarted.pendingMismatch, null);
  assert.equal(restarted.result, null);
});

test('restart during resolution invalidates the pending effect without swapping', () => {
  const session = makeSession();
  const before = [...session.snapshot().order];
  const [a, b] = differentPairKeys(session.snapshot());
  session.select(a, 0);
  session.select(b, 100);
  session.beginMismatchResolution();
  session.restart();
  assert.equal(session.completeMismatchResolution().type, 'ignored');
  assert.deepEqual(session.snapshot().order, before);
});

test('restart after win is not allowed and cancellation remains', () => {
  const session = makeSession();
  playAllPairs(session, 0);
  assert.equal(session.snapshot().phase, 'completed');
  session.restart();
  assert.equal(session.snapshot().phase, 'completed');
  session.cancel();
  assert.equal(session.snapshot().phase, 'completed');
});

const SEQUENCE_CONFIG = Object.freeze({ id: 'sequence', level: 'medium', rows: 6, columns: 3, pairCount: 9 });

function makeOrdemSession(random = seededRandom()) {
  return createChallengeSession({ config: SEQUENCE_CONFIG, random });
}

function sequenceFixture(random) {
  const session = makeOrdemSession(random);
  const initial = session.snapshot(0);
  const targets = initial.targets.map(target => target.pairId);
  const free = [...new Set(initial.cards.map(card => card.pairId))].filter(id => !targets.includes(id));
  let timestamp = 1000;
  const match = id => {
    const keys = initial.cards.filter(card => card.pairId === id).map(card => card.key);
    session.select(keys[0], timestamp);
    return session.select(keys[1], timestamp += 100);
  };
  return { session, initial, targets, free, match };
}

test('SEQ-AC-01: given controlled random, generating sequence reproduces nine pairs and three present targets', () => {
  const a = makeOrdemSession().snapshot(0);
  const b = makeOrdemSession().snapshot(0);
  assert.deepEqual(a, b);
  assert.equal(a.cards.length, 18);
  assert.equal(new Set(a.order).size, 18);
  assert.equal(pairsOf(a).length, 9);
  assert.equal(new Set(a.targets.map(target => target.pairId)).size, 3);
  for (const target of a.targets) {
    assert.ok(a.cards.some(card => card.pairId === target.pairId));
    assert.equal(target.status, 'pending');
  }
  assert.equal(a.durationMs, 0);
  assert.equal(a.nextTargetId, a.targets[0].pairId);
  assert.throws(() => createChallengeSession({ config: { ...SEQUENCE_CONFIG, pairCount: 6 } }));
  assert.throws(() => createChallengeSession({ config: { ...SEQUENCE_CONFIG, rows: 3, columns: 6 } }));
});

for (const [sequence, violations] of [[[0, 1, 2], 0], [[1, 0, 2], 1], [[2, 1, 0], 2], [[0, 2, 1], 1]]) {
  test(`SEQ-AC-02/04/05/07: given targets A-I-B, completing ${sequence} ends with ${violations} X only on the ninth pair`, () => {
    const { session, targets, free, match } = sequenceFixture();
    match(free[0]);
    for (const index of sequence) assert.equal(match(targets[index]).type, 'match');
    assert.equal(session.snapshot(1500).result, null);
    assert.equal(session.snapshot(1500).nextTargetId, null);
    let last;
    for (const id of free.slice(1)) last = match(id);
    assert.equal(last.type, violations ? 'failure' : 'victory');
    assert.equal(last.result.status, violations ? 'failed' : 'completed');
    assert.equal(last.result.attempts, 9);
    assert.equal(last.result.violations, violations);
    assert.equal(last.result.penaltyMs, violations * 20000);
    assert.equal(last.result.totalMs, last.result.durationMs + violations * 20000);
    assert.equal(session.select(session.snapshot().order[0], 99999).type, 'ignored');
    last.result.violations = 99;
    assert.equal(session.snapshot().result.violations, violations);
    session.restart();
    assert.equal(session.snapshot().phase, 'completed');
  });
}

test('SEQ-AC-03: revealing a target, mismatch and invalid selections neither penalize nor move cards', () => {
  const { session, initial, targets } = sequenceFixture();
  const first = initial.cards.find(card => card.pairId === targets[1]).key;
  const other = initial.cards.find(card => card.pairId !== targets[1]).key;
  assert.equal(session.select('unknown', 0).type, 'ignored');
  session.select(first, 1000);
  session.select(first, 1100);
  assert.equal(session.snapshot(1100).violations, 0);
  assert.equal(session.select(other, 1200).type, 'mismatch');
  assert.equal(session.select(initial.order[2], 1300).type, 'ignored');
  session.beginMismatchResolution();
  session.completeMismatchResolution();
  const after = session.snapshot(1500);
  assert.equal(after.violations, 0);
  assert.equal(after.attempts, 1);
  assert.deepEqual(after.order, initial.order);
  assert.deepEqual(after.openKeys, []);
});

test('SEQ-AC-04/06: violation advances the first pending target, only penalizes once and discounts pauses', () => {
  const { session, targets, initial, match } = sequenceFixture();
  match(targets[1]);
  assert.equal(session.snapshot(1200).nextTargetId, targets[0]);
  assert.equal(session.snapshot(1200).targets[1].status, 'violated');
  session.select(initial.cards.find(card => card.pairId === targets[1]).key, 1200);
  assert.equal(session.snapshot(1200).violations, 1);
  session.pause(1300);
  assert.equal(session.snapshot(9000).durationMs, 300);
  session.resume(2300);
  assert.equal(session.snapshot(3000).durationMs, 1000);
  assert.equal(session.snapshot(3000).totalMs, 21000);
  const copy = session.snapshot(3000);
  copy.targets[0].status = 'violated';
  assert.equal(session.snapshot(3000).targets[0].status, 'pending');
});

test('SEQ-AC-11: restart keeps pairs/targets, changes layout and zeroes everything even with constant random', () => {
  const { session, initial, targets, match } = sequenceFixture(() => 0.999999);
  match(targets[1]);
  session.pause(1500);
  for (let index = 0; index < 3; index += 1) {
    const before = session.snapshot(1500).order;
    session.restart();
    const after = session.snapshot(9000);
    assert.notDeepEqual(after.order, before);
    assert.deepEqual(after.cards, initial.cards);
    assert.deepEqual(after.targets, initial.targets);
    assert.equal(after.attempts, 0);
    assert.equal(after.violations, 0);
    assert.equal(after.penaltyMs, 0);
    assert.equal(after.durationMs, 0);
    assert.equal(after.totalMs, 0);
  }
  session.cancel();
  session.restart();
  assert.equal(session.snapshot().phase, 'cancelled');
});

function makeEscuridaoSession(overrides = {}) {
  return createChallengeSession({ config: DARKNESS_CONFIG, random: seededRandom(), ...overrides });
}

test('DARK-AC-01: darkness has 12 cards, 6 pairs of memogato-black-*, 3×4 grid', () => {
  const snapshot = makeEscuridaoSession().snapshot();
  assert.equal(snapshot.cards.length, 12);
  assert.equal(new Set(snapshot.order).size, 12);
  const pairs = pairsOf(snapshot);
  assert.equal(pairs.length, 6);
  for (const pair of pairs) assert.equal(pair.length, 2);
  for (const card of snapshot.cards) assert.match(card.imageId, /^memogato-black-/);
});

test('DARK-AC-01: darkness is reproducible for the same random source', () => {
  const a = createChallengeSession({ config: DARKNESS_CONFIG, random: seededRandom(7) }).snapshot();
  const b = createChallengeSession({ config: DARKNESS_CONFIG, random: seededRandom(7) }).snapshot();
  assert.deepEqual(a.order, b.order);
  assert.deepEqual(a.cards, b.cards);
});

test('darkness rejects incompatible config', () => {
  assert.throws(() => createChallengeSession(), /config/);
  assert.throws(() => createChallengeSession({ config: { ...DARKNESS_CONFIG, pairCount: 9 } }), /pairCount/);
  assert.throws(() => createChallengeSession({ config: { ...DARKNESS_CONFIG, columns: 3 } }), /fit|grid/);
  assert.throws(() => createChallengeSession({ config: { id: 'unknown', pairCount: 6, rows: 3, columns: 4 } }), /id/);
});

test('DARK-AC-02: darkness mismatch closes without swapping positions', () => {
  const session = makeEscuridaoSession();
  const before = [...session.snapshot().order];
  const [a, b] = differentPairKeys(session.snapshot());
  session.select(a, 0);
  assert.equal(session.select(b, 100).type, 'mismatch');
  assert.equal(session.snapshot().phase, 'observing');

  session.beginMismatchResolution();
  session.completeMismatchResolution();
  const after = session.snapshot();
  assert.equal(after.phase, 'awaiting-selection');
  assert.equal(after.openKeys.length, 0);
  assert.equal(after.pendingMismatch, null);
  assert.deepEqual(after.order, before);
});

test('DARK-AC-03: darkness ignores selection during observation and resolution', () => {
  const session = makeEscuridaoSession();
  const [a, b] = differentPairKeys(session.snapshot());
  session.select(a, 0);
  session.select(b, 100);
  const third = session.snapshot().order.find(k => k !== a && k !== b);
  assert.equal(session.select(third, 200).type, 'ignored');
  session.beginMismatchResolution();
  assert.equal(session.select(third, 300).type, 'ignored');
  assert.equal(session.snapshot().attempts, 1);
});

for (const id of ['eco', 'darkness', 'sequence', 'triplet']) {
  test(`REF-AC-09/15: ${id} exposes continuous injected time without starting on read, and freezes on cancellation`, () => {
    let timestamp = 1000;
    const session = makeSession({ config: CHALLENGES[id], now: () => timestamp });
    assert.equal(session.snapshot().durationMs, 0);
    session.select('unknown');
    timestamp = 2000;
    assert.equal(session.snapshot().durationMs, 0);
    const group = pairsOf(session.snapshot())[0];
    session.select(group[0]);
    assert.equal(session.snapshot(0).durationMs, 0);
    timestamp = 2500;
    assert.equal(session.snapshot().durationMs, 500);
    assert.equal(session.snapshot().attempts, 0);
    session.pause();
    timestamp = 5000;
    assert.equal(session.snapshot().durationMs, 500);
    session.resume();
    timestamp = 5500;
    group.slice(1).forEach(key => session.select(key));
    assert.equal(session.snapshot().attempts, 1);
    assert.equal(session.snapshot().durationMs, 1000);
    const copy = session.snapshot();
    copy.durationMs = -1;
    assert.equal(session.snapshot().durationMs, 1000);
    timestamp = 6000;
    session.pause();
    session.cancel();
    timestamp = 100000;
    session.resume();
    session.cancel();
    assert.equal(session.snapshot().durationMs, 1500);
  });

  test(`REF-AC-09/15: ${id} keeps group evaluations, freezes terminal time and resets a fresh round`, () => {
    let timestamp = 1000;
    const session = makeSession({ config: CHALLENGES[id], now: () => timestamp });
    const initial = session.snapshot();
    session.select(initial.order[0]);
    timestamp = 1500;
    session.restart();
    assert.equal(session.snapshot().durationMs, 0);
    assert.equal(session.snapshot().attempts, 0);
    const groups = pairsOf(initial);
    const priorities = initial.targets?.map(target => target.pairId) ?? [];
    groups.sort((a, b) => {
      const priority = keys => {
        const index = priorities.indexOf(initial.cards.find(card => card.key === keys[0]).pairId);
        return index === -1 ? priorities.length : index;
      };
      return priority(a) - priority(b);
    });
    timestamp = 2000;
    let final;
    for (const group of groups) for (const key of group) {
      final = session.select(key);
      timestamp += 100;
    }
    assert.equal(final.type, 'victory');
    assert.equal(final.result.attempts, groups.length);
    assert.equal(final.result.durationMs, (initial.cards.length - 1) * 100);
    timestamp = 100000;
    assert.equal(session.snapshot().durationMs, final.result.durationMs);
    final.result.durationMs = -1;
    assert.notEqual(session.snapshot().durationMs, -1);
    assert.equal(session.select(initial.order[0]).type, 'ignored');
    session.restart();
    assert.equal(session.snapshot().phase, 'completed');
  });
}


test('DARK-AC-04: sixth pair emits a single success with challengeId darkness', () => {
  const session = makeEscuridaoSession();
  const outcomes = playAllPairs(session, 1000);
  const victories = outcomes.filter(o => o.type === 'victory');
  assert.equal(victories.length, 1);
  const { result } = victories[0];
  assert.equal(result.challengeId, 'darkness');
  assert.equal(result.ruleVersion, 1);
  assert.equal(result.status, 'completed');
  assert.equal(result.attempts, 6);
  assert.equal(session.snapshot().phase, 'completed');
});

test('DARK-AC-05: darkness restart restores order and zeroes metrics', () => {
  const session = makeEscuridaoSession();
  const initial = session.snapshot();
  const [a, b] = differentPairKeys(initial);
  session.select(a, 0);
  session.select(b, 100);
  session.beginMismatchResolution();

  session.restart();
  const restarted = session.snapshot();
  assert.equal(restarted.phase, 'awaiting-selection');
  assert.deepEqual(restarted.order, initial.order);
  assert.deepEqual(restarted.cards, initial.cards);
  assert.equal(restarted.attempts, 0);
  assert.equal(restarted.pendingMismatch, null);
});

const TRIPLET_CONFIG = Object.freeze({ id: 'triplet', groupCount: 6, rows: 6, columns: 3 });

function makeTripletSession(overrides = {}) {
  return createChallengeSession({ config: TRIPLET_CONFIG, random: seededRandom(), ...overrides });
}

function differentGroupKeys(snapshot) {
  const groups = pairsOf(snapshot);
  return [groups[0][0], groups[0][1], groups[1][0]];
}

function allDifferentGroupKeys(snapshot) {
  const groups = pairsOf(snapshot);
  return [groups[0][0], groups[1][0], groups[2][0]];
}

function playAllGroups(session, startTs = 0) {
  let ts = startTs;
  const outcomes = [];
  for (const keys of pairsOf(session.snapshot())) {
    for (const key of keys) outcomes.push(session.select(key, (ts += 100)));
  }
  return outcomes;
}

test('triplet rejects incompatible config', () => {
  assert.throws(() => createChallengeSession({ config: { ...TRIPLET_CONFIG, groupCount: 9 } }), /triplet|groups/);
  assert.throws(() => createChallengeSession({ config: { ...TRIPLET_CONFIG, rows: 3, columns: 6 } }), /triplet|grid|fit/);
  assert.throws(() => createChallengeSession({ config: { ...TRIPLET_CONFIG, columns: 4 } }), /triplet|grid|fit/);
});

test('TRI-AC-01: triplet has 18 cards, 6 groups, 3 instances and unique keys', () => {
  const snapshot = makeTripletSession().snapshot();
  assert.equal(snapshot.cards.length, 18);
  assert.equal(new Set(snapshot.order).size, 18);
  const groups = pairsOf(snapshot);
  assert.equal(groups.length, 6);
  for (const group of groups) assert.equal(group.length, 3);
  assert.equal(snapshot.groupSize, 3);
  assert.equal(snapshot.matchedGroups, 0);
  assert.equal(snapshot.totalGroups, 6);
});

test('TRI-AC-01: same random source produces same composition and order', () => {
  const a = createChallengeSession({ config: TRIPLET_CONFIG, random: seededRandom(7) }).snapshot();
  const b = createChallengeSession({ config: TRIPLET_CONFIG, random: seededRandom(7) }).snapshot();
  assert.deepEqual(a.order, b.order);
  assert.deepEqual(a.cards, b.cards);
});

test('TRI-AC-02: second selection reveals without evaluating or counting a move', () => {
  const session = makeTripletSession();
  const [a, b] = allDifferentGroupKeys(session.snapshot());
  assert.equal(session.select(a, 0).type, 'first');
  assert.equal(session.select(b, 100).type, 'first');
  const snapshot = session.snapshot();
  assert.deepEqual(snapshot.openKeys, [a, b]);
  assert.equal(snapshot.attempts, 0);
  assert.equal(snapshot.phase, 'awaiting-selection');
  assert.equal(snapshot.pendingMismatch, null);
});

test('TRI-AC-03: matching triplet settles the group on the third selection', () => {
  const session = makeTripletSession();
  const [group] = pairsOf(session.snapshot());
  session.select(group[0], 0);
  session.select(group[1], 100);
  const outcome = session.select(group[2], 200);
  assert.equal(outcome.type, 'match');
  assert.deepEqual(outcome.keys, group);
  assert.equal(outcome.groupSize, 3);
  assert.equal(outcome.matchedGroups, 1);
  assert.equal(outcome.totalGroups, 6);
  assert.equal(outcome.matchedPairs, undefined);
  const snapshot = session.snapshot();
  assert.equal(snapshot.attempts, 1);
  assert.equal(snapshot.matchedGroups, 1);
  assert.deepEqual(snapshot.matchedKeys, group);
  assert.deepEqual(snapshot.openKeys, []);
});

for (const [name, pick] of [['a,a,b', differentGroupKeys], ['a,b,c', allDifferentGroupKeys]]) {
  test(`TRI-AC-04: group error ${name} closes all three cards on resolution`, () => {
    const session = makeTripletSession();
    const before = [...session.snapshot().order];
    const [a, b, c] = pick(session.snapshot());
    session.select(a, 0);
    session.select(b, 100);
    const outcome = session.select(c, 200);
    assert.equal(outcome.type, 'mismatch');
    assert.deepEqual(outcome.keys, [a, b, c]);
    assert.equal(session.snapshot().phase, 'observing');
    assert.equal(session.snapshot().attempts, 1);
    assert.deepEqual(session.snapshot().pendingMismatch.keys, [a, b, c]);

    session.beginMismatchResolution();
    const resolved = session.completeMismatchResolution();
    assert.equal(resolved.type, 'mismatch-resolved');
    assert.deepEqual(resolved.keys, [a, b, c]);
    const after = session.snapshot();
    assert.equal(after.phase, 'awaiting-selection');
    assert.deepEqual(after.openKeys, []);
    assert.equal(after.pendingMismatch, null);
    assert.deepEqual(after.matchedKeys, []);
    assert.deepEqual(after.order, before);
  });
}

test('TRI-AC-05: same, matched or unknown card are ignored without metrics', () => {
  const session = makeTripletSession();
  const [[first, second, third]] = pairsOf(session.snapshot());
  assert.equal(session.select('desconhecida', 0).type, 'ignored');
  session.select(first, 0);
  assert.equal(session.select(first, 10).type, 'ignored');
  session.select(second, 20);
  session.select(third, 30);
  assert.equal(session.select(first, 40).type, 'ignored');
  assert.equal(session.snapshot().attempts, 1);
});

test('TRI-AC-06: selection during observation and resolution is ignored', () => {
  const session = makeTripletSession();
  const [a, b, c] = differentGroupKeys(session.snapshot());
  session.select(a, 0);
  session.select(b, 100);
  session.select(c, 200);
  const other = session.snapshot().order.find(k => ![a, b, c].includes(k));
  assert.equal(session.select(other, 300).type, 'ignored');
  session.beginMismatchResolution();
  assert.equal(session.select(other, 400).type, 'ignored');
  assert.equal(session.snapshot().attempts, 1);
});

test('TRI-AC-07: sixth group emits a single win without matchedPairs', () => {
  const session = makeTripletSession();
  const outcomes = playAllGroups(session, 1000);
  const victories = outcomes.filter(o => o.type === 'victory');
  assert.equal(victories.length, 1);
  const { result } = victories[0];
  assert.equal(result.challengeId, 'triplet');
  assert.equal(result.ruleVersion, 1);
  assert.equal(result.status, 'completed');
  assert.equal(result.attempts, 6);
  assert.equal(result.durationMs, 1700);
  assert.equal(victories[0].keys.length, 3);
  assert.equal(victories[0].matchedPairs, undefined);
  assert.equal(session.snapshot().phase, 'completed');
  assert.equal(session.select(session.snapshot().order[0], 99999).type, 'ignored');
});

test('TRI-AC-08: restart reshuffles positions, keeps composition and zeroes metrics', () => {
  const session = makeTripletSession();
  const initial = session.snapshot();
  const [group] = pairsOf(initial);
  group.forEach((key, index) => session.select(key, index * 100));
  assert.equal(session.snapshot().attempts, 1);

  session.restart();
  const restarted = session.snapshot();
  assert.equal(restarted.phase, 'awaiting-selection');
  assert.notDeepEqual(restarted.order, initial.order);
  assert.deepEqual(restarted.cards, initial.cards);
  const groups = pairsOf(restarted);
  assert.equal(groups.length, 6);
  for (const g of groups) assert.equal(g.length, 3);
  assert.equal(restarted.attempts, 0);
  assert.equal(restarted.matchedGroups, 0);
  assert.deepEqual(restarted.openKeys, []);
  assert.deepEqual(restarted.matchedKeys, []);
  assert.equal(restarted.pendingMismatch, null);
  assert.equal(restarted.result, null);
});

test('TRI-AC-08: restart changes layout even with a degenerate source', () => {
  const session = makeTripletSession({ random: () => 0.999999 });
  for (let index = 0; index < 3; index += 1) {
    const before = session.snapshot().order;
    session.restart();
    assert.notDeepEqual(session.snapshot().order, before);
  }
});

test('TRI-AC-09: restart with a partially open group clears selections without resolving', () => {
  const session = makeTripletSession();
  const [a, b] = allDifferentGroupKeys(session.snapshot());
  session.select(a, 0);
  session.select(b, 100);
  session.restart();
  const after = session.snapshot();
  assert.deepEqual(after.openKeys, []);
  assert.equal(after.attempts, 0);
  assert.equal(after.phase, 'awaiting-selection');
});

test('TRI-AC-10: restart during resolution invalidates the pending three-card resolution', () => {
  const session = makeTripletSession();
  const [a, b, c] = differentGroupKeys(session.snapshot());
  session.select(a, 0);
  session.select(b, 100);
  session.select(c, 200);
  session.beginMismatchResolution();
  session.restart();
  assert.equal(session.completeMismatchResolution().type, 'ignored');
  assert.equal(session.snapshot().pendingMismatch, null);
});

test('TRI-AC-11: restart on a terminal session is ignored', () => {
  const session = makeTripletSession();
  playAllGroups(session, 0);
  assert.equal(session.snapshot().phase, 'completed');
  session.restart();
  assert.equal(session.snapshot().phase, 'completed');
  session.cancel();
  assert.equal(session.snapshot().phase, 'completed');
});

test('TRI-AC-12: triplet snapshot returns immutable copies', () => {
  const session = makeTripletSession();
  const snapshot = session.snapshot();
  snapshot.order[0] = 'adulterado';
  snapshot.pendingMismatch = { keys: ['x'] };
  const fresh = session.snapshot();
  assert.notEqual(fresh.order[0], 'adulterado');
  assert.equal(fresh.pendingMismatch, null);
});
