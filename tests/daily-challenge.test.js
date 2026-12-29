import test from 'node:test';
import assert from 'node:assert/strict';
import { CHALLENGES } from '../src/challenges/definitions.js';
import { createDailyChallengeProgress, isValidDailyPayload, DAILY_STORAGE_KEY } from '../src/daily/daily-progress.js';
import { dateKeyForLocalDate, isValidDateKey, challengeForDateKey } from '../src/daily/calendar.js';

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: key => map.delete(key),
    _map: map
  };
}

function makeProgress({ storage = memoryStorage(), date = new Date(2026, 11, 14, 10, 0, 0) } = {}) {
  return createDailyChallengeProgress({ storage, now: () => date });
}

const validPayload = completions => JSON.stringify({ version: 1, completions });
const ATTEMPTS_KEY = 'memogato.daily-attempts.v1';
const attemptsPayload = attempts => JSON.stringify({ version: 1, attempts });

test('SEQ-AC-08/09/13/15: consuming a request once caps at three and restores after reload', () => {
  const storage = memoryStorage();
  const progress = makeProgress({ storage });
  const first = progress.consumeAttempt('2026-12-14', 'sequence', 'request-1');
  assert.equal(first.admitted, true);
  assert.equal(first.used, 1);
  assert.deepEqual(progress.consumeAttempt('2026-12-14', 'sequence', 'request-1'), first);
  assert.equal(progress.consumeAttempt('2026-12-14', 'sequence', 'request-2').used, 2);
  assert.equal(makeProgress({ storage }).admissionStatus('2026-12-14', 'sequence').remaining, 1);
  assert.equal(progress.consumeAttempt('2026-12-14', 'sequence', 'request-3').used, 3);
  assert.equal(progress.consumeAttempt('2026-12-14', 'sequence', 'request-4').admitted, false);
  assert.equal(progress.admissionStatus('2026-12-14', 'sequence').reason, 'exhausted');
  assert.deepEqual(JSON.parse(storage.getItem(ATTEMPTS_KEY)), {
    version: 1, attempts: { '2026-12-14': { challengeId: 'sequence', used: 3 } }
  });
  assert.equal(storage.getItem(DAILY_STORAGE_KEY), null);
  assert.equal(progress.admissionStatus('2026-12-14', 'eco').available, true);
});

test('SEQ-AC-10: invalid counter payload is quarantined instead of blocking admission', () => {
  for (const raw of ['{bad', 'null', JSON.stringify({ version: 2, attempts: {} }), attemptsPayload({
    '2026-12-14': { challengeId: 'sequence', used: 4 }
  }), attemptsPayload({ '2026-12-14': { challengeId: 'sequence', used: 1.5 } }), attemptsPayload({
    '2026-02-30': { challengeId: 'sequence', used: 1 }
  }), attemptsPayload({ '2026-12-14': { challengeId: 'constructor', used: 1 } }), attemptsPayload({
    '2026-12-14': { challengeId: 'ordem', used: 2 }
  })]) {
    const storage = memoryStorage({ [ATTEMPTS_KEY]: raw });
    const progress = makeProgress({ storage });
    assert.equal(progress.admissionStatus('2026-12-14', 'sequence').available, true);
    assert.equal(storage.getItem(`${ATTEMPTS_KEY}.corrupt`), raw);
    assert.equal(progress.consumeAttempt('2026-12-14', 'sequence', 'request').admitted, true);
    assert.equal(JSON.parse(storage.getItem(ATTEMPTS_KEY)).attempts['2026-12-14'].used, 1);
  }
});

test('SEQ-AC-10: unavailable storage blocks without repairing; retry rereads', () => {
  const storage = memoryStorage();
  const get = storage.getItem;
  let broken = true;
  storage.getItem = key => { if (broken) throw new Error('read'); return get(key); };
  const progress = makeProgress({ storage });
  assert.equal(progress.consumeAttempt('2026-12-14', 'sequence', 'retry').admitted, false);
  broken = false;
  assert.equal(progress.consumeAttempt('2026-12-14', 'sequence', 'retry').used, 1);
  assert.equal(createDailyChallengeProgress({ storage: null }).consumeAttempt('2026-12-14', 'sequence', 'request').admitted, false);
});

test('SEQ-AC-10/11: write failure neither consumes nor deduplicates a request before success', () => {
  const storage = memoryStorage();
  const set = storage.setItem;
  storage.setItem = () => { throw new Error('write'); };
  const progress = makeProgress({ storage });
  assert.equal(progress.consumeAttempt('2026-12-14', 'sequence', 'retry').admitted, false);
  assert.equal(progress.admissionStatus('2026-12-14', 'sequence').used, 0);
  storage.setItem = set;
  assert.equal(progress.consumeAttempt('2026-12-14', 'sequence', 'retry').used, 1);
});

test('SEQ-AC-14/16/20: failed persistence blocks in memory without retry or refunded attempt', () => {
  const storage = memoryStorage();
  const set = storage.setItem;
  const progress = makeProgress({ storage });
  progress.consumeAttempt('2026-12-14', 'sequence', 'request');
  storage.setItem = () => { throw new Error('write'); };
  assert.equal(progress.complete('2026-12-14', 'sequence').persisted, false);
  assert.equal(progress.admissionStatus('2026-12-14', 'sequence').reason, 'completed');
  storage.setItem = set;
  assert.equal(progress.complete('2026-12-14', 'sequence').persisted, false);
  assert.equal(progress.retryComplete, undefined);
  assert.equal(makeProgress({ storage }).isCompleted('2026-12-14'), false);
  assert.equal(JSON.parse(storage.getItem(ATTEMPTS_KEY)).attempts['2026-12-14'].used, 1);
  assert.equal(storage.getItem(DAILY_STORAGE_KEY), null);
  assert.equal(progress.admissionStatus('2026-12-15', 'sequence').available, true);
});

test('SEQ-AC-16: invalid completions payload is quarantined and completion persists fresh', () => {
  const storage = memoryStorage({ [DAILY_STORAGE_KEY]: '{broken' });
  const progress = makeProgress({ storage });
  assert.equal(progress.complete('2026-12-14', 'sequence').persisted, true);
  assert.equal(progress.isCompleted('2026-12-14'), true);
  assert.equal(storage.getItem(`${DAILY_STORAGE_KEY}.corrupt`), '{broken');
  assert.deepEqual(JSON.parse(storage.getItem(DAILY_STORAGE_KEY)).completions, {
    '2026-12-14': { challengeId: 'sequence', ruleVersion: 1 }
  });
});

test('persisted victory zeroes the limited attempts counter of the completed day', () => {
  const storage = memoryStorage({
    [ATTEMPTS_KEY]: attemptsPayload({ '2026-12-13': { challengeId: 'sequence', used: 2 } })
  });
  const progress = makeProgress({ storage });
  progress.consumeAttempt('2026-12-14', 'sequence', 'request-1');
  progress.consumeAttempt('2026-12-14', 'sequence', 'request-2');
  assert.equal(progress.complete('2026-12-14', 'sequence').persisted, true);
  assert.deepEqual(JSON.parse(storage.getItem(ATTEMPTS_KEY)).attempts, {
    '2026-12-13': { challengeId: 'sequence', used: 2 },
    '2026-12-14': { challengeId: 'sequence', used: 0 }
  });
});

test('completion does not touch the counter of a foreign challenge or missing entry', () => {
  const storage = memoryStorage({
    [ATTEMPTS_KEY]: attemptsPayload({ '2026-12-14': { challengeId: 'sequence', used: 2 } })
  });
  const progress = makeProgress({ storage });
  assert.equal(progress.complete('2026-12-14', 'flash').persisted, true);
  assert.equal(JSON.parse(storage.getItem(ATTEMPTS_KEY)).attempts['2026-12-14'].used, 2);
  assert.equal(progress.complete('2026-12-15', 'flash').persisted, true);
  assert.deepEqual(Object.keys(JSON.parse(storage.getItem(ATTEMPTS_KEY)).attempts), ['2026-12-14']);
  assert.equal(progress.complete('2026-12-16', 'eco').persisted, true);
  assert.deepEqual(Object.keys(JSON.parse(storage.getItem(ATTEMPTS_KEY)).attempts), ['2026-12-14']);
});

test('SEQ-AC-20: clear removes completion and consumption only for the current day; dev does not overflow the payload', () => {
  const storage = memoryStorage({
    [ATTEMPTS_KEY]: attemptsPayload({ '2026-12-13': { challengeId: 'sequence', used: 2 }, '2026-12-14': { challengeId: 'sequence', used: 3 } })
  });
  const progress = makeProgress({ storage });
  progress.complete('2026-12-14', 'sequence');
  assert.equal(progress.consumeAttempt('2026-12-14', 'sequence', 'dev', { bypass: true }).admitted, true);
  assert.equal(JSON.parse(storage.getItem(ATTEMPTS_KEY)).attempts['2026-12-14'].used, 0);
  progress.clear('2026-12-14');
  assert.equal(progress.isCompleted('2026-12-14'), false);
  assert.deepEqual(JSON.parse(storage.getItem(ATTEMPTS_KEY)).attempts, { '2026-12-13': { challengeId: 'sequence', used: 2 } });
});

test('dateKeyForLocalDate uses local civil date, not UTC', () => {
  // 23:30 local; em UTC pode ser outro dia dependendo do fuso
  const key = dateKeyForLocalDate(new Date(2026, 0, 5, 23, 30, 0));
  assert.equal(key, '2026-01-05');
  assert.equal(dateKeyForLocalDate(new Date(2026, 11, 31, 0, 0, 0)), '2026-12-31');
});

test('midnight rollover at 00:00:00.000 local produces a new date', () => {
  const before = makeProgress({ date: new Date(2026, 11, 14, 23, 59, 59, 999) });
  const after = makeProgress({ date: new Date(2026, 11, 15, 0, 0, 0, 0) });
  assert.equal(before.currentDateKey(), '2026-12-14');
  assert.equal(after.currentDateKey(), '2026-12-15');
});

test('isValidDateKey rejects nonexistent dates and wrong formats', () => {
  assert.equal(isValidDateKey('2026-02-29'), false);
  assert.equal(isValidDateKey('2024-02-29'), true);
  assert.equal(isValidDateKey('2026-13-01'), false);
  assert.equal(isValidDateKey('2026-00-10'), false);
  assert.equal(isValidDateKey('2026-04-31'), false);
  assert.equal(isValidDateKey('14/12/2026'), false);
  assert.equal(isValidDateKey('2026-12-14T00:00:00'), false);
  assert.equal(isValidDateKey(20261214), false);
  assert.equal(isValidDateKey(''), false);
});

test('isValidDailyPayload requires a version 1 envelope with recognized completions', () => {
  assert.equal(isValidDailyPayload(null), false);
  assert.equal(isValidDailyPayload({}), false);
  assert.equal(isValidDailyPayload({ version: 2, completions: {} }), false);
  assert.equal(isValidDailyPayload({ version: 1 }), false);
  assert.equal(isValidDailyPayload({ version: 1, completions: [] }), false);
  assert.equal(isValidDailyPayload({ version: 1, completions: { '2026-02-29': { challengeId: 'eco', ruleVersion: 1 } } }), false);
  assert.equal(isValidDailyPayload({ version: 1, completions: { '2026-12-14': { challengeId: 'outro', ruleVersion: 1 } } }), false);
  assert.equal(isValidDailyPayload({ version: 1, completions: { '2026-12-14': { challengeId: 'eco', ruleVersion: 2 } } }), false);
  assert.equal(isValidDailyPayload({ version: 1, completions: { '2026-12-14': { challengeId: 'darkness', ruleVersion: 2 } } }), false);
  assert.equal(isValidDailyPayload({ version: 1, completions: {} }), true);
  assert.equal(isValidDailyPayload({ version: 1, completions: { '2026-12-14': { challengeId: 'eco', ruleVersion: 1 } } }), true);
  assert.equal(isValidDailyPayload({ version: 1, completions: { '2026-12-14': { challengeId: 'darkness', ruleVersion: 1 } } }), true);
});

test('valid payload loads completions and isCompleted answers by date', () => {
  const storage = memoryStorage({
    [DAILY_STORAGE_KEY]: validPayload({ '2026-12-13': { challengeId: 'eco', ruleVersion: 1 } })
  });
  const progress = makeProgress({ storage });
  assert.equal(progress.isCompleted('2026-12-13'), true);
  assert.equal(progress.isCompleted('2026-12-14'), false);
  assert.equal(progress.isAvailable(), true);
});

test('missing payload allows normal write with the given challenge', () => {
  const storage = memoryStorage();
  const progress = makeProgress({ storage });
  const outcome = progress.complete('2026-12-14', 'darkness');
  assert.equal(outcome.persisted, true);
  assert.deepEqual(JSON.parse(storage._map.get(DAILY_STORAGE_KEY)), {
    version: 1,
    completions: { '2026-12-14': { challengeId: 'darkness', ruleVersion: 1 } }
  });
});

test('complete rejects an unknown challengeId', () => {
  const progress = makeProgress();
  assert.throws(() => progress.complete('2026-12-14', 'outro'), /challengeId/);
});

test('invalid or future payload is quarantined byte-for-byte and completion persists fresh', () => {
  for (const raw of ['{garbage', validPayload({ '2026-12-14': { challengeId: 'eco', ruleVersion: 2 } }), JSON.stringify({ version: 9, completions: {} })]) {
    const storage = memoryStorage({ [DAILY_STORAGE_KEY]: raw });
    const progress = makeProgress({ storage });
    assert.equal(progress.isCompleted('2026-12-14'), false);
    const outcome = progress.complete('2026-12-14', 'eco');
    assert.equal(outcome.persisted, true);
    assert.equal(progress.isCompleted('2026-12-14'), true);
    assert.equal(storage._map.get(`${DAILY_STORAGE_KEY}.corrupt`), raw);
    assert.deepEqual(JSON.parse(storage._map.get(DAILY_STORAGE_KEY)).completions, {
      '2026-12-14': { challengeId: 'eco', ruleVersion: 1 }
    });
  }
});

test('missing storage or read failure produces a memory-only completion', () => {
  const progress = createDailyChallengeProgress({ storage: null, now: () => new Date(2026, 11, 14) });
  assert.equal(progress.complete('2026-12-14', 'eco').persisted, false);
  assert.equal(progress.isAvailable(), false);

  const broken = { getItem() { throw new Error('failure'); }, setItem() { throw new Error('failure'); } };
  const progress2 = createDailyChallengeProgress({ storage: broken, now: () => new Date(2026, 11, 14) });
  assert.equal(progress2.complete('2026-12-14', 'eco').persisted, false);
  assert.equal(progress2.isCompleted('2026-12-14'), true);
});

test('write failure keeps completion in memory and warns not persisted', () => {
  const storage = memoryStorage();
  storage.setItem = () => { throw new Error('quota'); };
  const progress = makeProgress({ storage });
  assert.equal(progress.complete('2026-12-14', 'eco').persisted, false);
  assert.equal(progress.isCompleted('2026-12-14'), true);
  assert.equal(progress.isAvailable(), false);
});

test('write preserves valid completions from other dates and is idempotent', () => {
  const storage = memoryStorage({
    [DAILY_STORAGE_KEY]: validPayload({ '2026-12-10': { challengeId: 'eco', ruleVersion: 1 } })
  });
  const progress = makeProgress({ storage });
  progress.complete('2026-12-14', 'eco');
  progress.complete('2026-12-14', 'eco');
  const saved = JSON.parse(storage._map.get(DAILY_STORAGE_KEY));
  assert.deepEqual(Object.keys(saved.completions).sort(), ['2026-12-10', '2026-12-14']);
});

test('availability follows the current date; a future completion does not block today', () => {
  const storage = memoryStorage({
    [DAILY_STORAGE_KEY]: validPayload({ '2026-12-14': { challengeId: 'eco', ruleVersion: 1 }, '2027-01-01': { challengeId: 'eco', ruleVersion: 1 } })
  });
  assert.equal(makeProgress({ storage, date: new Date(2026, 11, 14) }).isAvailable(), false);
  assert.equal(makeProgress({ storage, date: new Date(2026, 11, 15) }).isAvailable(), true);
});

test('clock rollback does not erase completions', () => {
  const storage = memoryStorage();
  let date = new Date(2026, 11, 14, 12);
  const progress = createDailyChallengeProgress({ storage, now: () => date });
  progress.complete('2026-12-14', 'eco');
  date = new Date(2026, 11, 10, 12);
  assert.equal(progress.isCompleted('2026-12-14'), true);
  assert.equal(progress.isAvailable(), true);
});

test('snapshot exposes current date, availability and durability', () => {
  const storage = memoryStorage();
  const progress = makeProgress({ storage });
  const before = progress.snapshot();
  assert.equal(before.dateKey, '2026-12-14');
  assert.equal(before.isAvailable, true);
  assert.equal(before.durable, true);
  progress.complete('2026-12-14', 'eco');
  const after = progress.snapshot();
  assert.equal(after.isAvailable, false);
  assert.deepEqual(after.completions.sort(), ['2026-12-14']);
});

test('agenda alternates challenges by day index and is deterministic', () => {
  const first = challengeForDateKey('2026-12-14');
  assert.equal(challengeForDateKey('2026-12-14'), first);
  assert.notEqual(challengeForDateKey('2026-12-15'), first);
  assert.equal(challengeForDateKey('2026-12-19'), first);
  assert.deepEqual(
    ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04', '2026-01-05', '2026-01-06'].map(challengeForDateKey),
    ['eco', 'darkness', 'sequence', 'triplet', 'flash', 'eco']
  );
  assert.equal(challengeForDateKey('2025-12-31'), 'flash');
  assert.ok(['eco', 'darkness', 'sequence', 'triplet', 'flash'].includes(first));
});

test('agenda does not break before the epoch or at month/year boundaries', () => {
  for (const dateKey of ['2025-12-31', '2026-01-01', '2026-02-28', '2024-02-29', '2027-01-01']) {
    assert.ok(['eco', 'darkness', 'sequence', 'triplet', 'flash'].includes(challengeForDateKey(dateKey)), dateKey);
  }
  assert.throws(() => challengeForDateKey('2026-02-30'));
});

test('consecutive dates with different challenges write correct entries', () => {
  const storage = memoryStorage();
  const progress = makeProgress({ storage });
  progress.complete('2026-12-14', 'darkness');
  progress.complete('2026-12-15', 'eco');
  const saved = JSON.parse(storage._map.get(DAILY_STORAGE_KEY));
  assert.equal(saved.completions['2026-12-14'].challengeId, 'darkness');
  assert.equal(saved.completions['2026-12-15'].challengeId, 'eco');
});

test('legacy payload with only eco loads and a new completion preserves entries', () => {
  const storage = memoryStorage({
    [DAILY_STORAGE_KEY]: validPayload({ '2026-12-10': { challengeId: 'eco', ruleVersion: 1 } })
  });
  const progress = makeProgress({ storage });
  progress.complete('2026-12-14', 'darkness');
  const saved = JSON.parse(storage._map.get(DAILY_STORAGE_KEY));
  assert.equal(saved.completions['2026-12-10'].challengeId, 'eco');
  assert.equal(saved.completions['2026-12-14'].challengeId, 'darkness');
});

test('offeredChallengeId follows the agenda of the current day', () => {
  const progress = makeProgress();
  assert.equal(progress.offeredChallengeId(), challengeForDateKey('2026-12-14'));
});

test('challengeOverride forces the offered challenge; invalid is ignored', () => {
  const forced = createDailyChallengeProgress({
    storage: memoryStorage(),
    now: () => new Date(2026, 11, 14),
    challengeOverride: 'darkness'
  });
  assert.equal(forced.offeredChallengeId(), 'darkness');

  const invalid = createDailyChallengeProgress({
    storage: memoryStorage(),
    now: () => new Date(2026, 11, 14),
    challengeOverride: 'outro'
  });
  assert.equal(invalid.offeredChallengeId(), challengeForDateKey('2026-12-14'));
});

test('clear removes only the date completion and persists when durable', () => {
  const storage = memoryStorage({
    [DAILY_STORAGE_KEY]: validPayload({
      '2026-12-13': { challengeId: 'eco', ruleVersion: 1 },
      '2026-12-14': { challengeId: 'darkness', ruleVersion: 1 }
    })
  });
  const progress = makeProgress({ storage });
  progress.clear('2026-12-14');
  assert.equal(progress.isCompleted('2026-12-14'), false);
  assert.equal(progress.isCompleted('2026-12-13'), true);
  const saved = JSON.parse(storage._map.get(DAILY_STORAGE_KEY));
  assert.deepEqual(Object.keys(saved.completions), ['2026-12-13']);
});

test('triplet is registered with ruleVersion 1 and valid payload', () => {
  assert.equal(CHALLENGES.triplet.ruleVersion, 1);
  assert.equal(isValidDailyPayload({ version: 1, completions: { '2026-12-14': { challengeId: 'triplet', ruleVersion: 1 } } }), true);
  assert.equal(isValidDailyPayload({ version: 1, completions: { '2026-12-14': { challengeId: 'triplet', ruleVersion: 2 } } }), false);
  assert.equal(isValidDailyPayload({ version: 1, completions: { '2026-12-14': { challengeId: 'trinca', ruleVersion: 1 } } }), false);
});

test('triplet admission neither reads nor writes the attempts counter', () => {
  const storage = memoryStorage();
  const progress = makeProgress({ storage });
  assert.deepEqual(progress.admissionStatus('2026-12-14', 'triplet'), { available: true, reason: null, used: 0, remaining: null });
  const outcome = progress.consumeAttempt('2026-12-14', 'triplet', 'request-1');
  assert.equal(outcome.admitted, true);
  assert.equal(outcome.used, 0);
  assert.equal(storage.getItem(ATTEMPTS_KEY), null);
});

test('challenge=triplet override offers triplet and completes on the current day', () => {
  const storage = memoryStorage();
  const progress = createDailyChallengeProgress({
    storage,
    now: () => new Date(2026, 11, 14),
    challengeOverride: 'triplet'
  });
  assert.equal(progress.offeredChallengeId(), 'triplet');
  progress.complete('2026-12-14', 'triplet');
  assert.deepEqual(JSON.parse(storage._map.get(DAILY_STORAGE_KEY)).completions['2026-12-14'], { challengeId: 'triplet', ruleVersion: 1 });
});

test('challenge=triplet on an already completed day returns completed', () => {
  const storage = memoryStorage({
    [DAILY_STORAGE_KEY]: validPayload({ '2026-12-14': { challengeId: 'eco', ruleVersion: 1 } })
  });
  const progress = createDailyChallengeProgress({
    storage,
    now: () => new Date(2026, 11, 14),
    challengeOverride: 'triplet'
  });
  const status = progress.admissionStatus('2026-12-14', 'triplet');
  assert.equal(status.available, false);
  assert.equal(status.reason, 'completed');
});

test('triplet first completion after midnight writes on the original admitted day', () => {
  const storage = memoryStorage();
  let date = new Date(2026, 11, 14, 23, 59, 0);
  const progress = createDailyChallengeProgress({ storage, now: () => date });
  const admittedDay = progress.currentDateKey();
  date = new Date(2026, 11, 15, 0, 5, 0);
  assert.equal(progress.complete(admittedDay, 'triplet').persisted, true);
  assert.equal(progress.isCompleted('2026-12-14'), true);
  const saved = JSON.parse(storage._map.get(DAILY_STORAGE_KEY));
  assert.deepEqual(saved.completions, { '2026-12-14': { challengeId: 'triplet', ruleVersion: 1 } });
});

for (const id of Object.keys(CHALLENGES)) {
  test(`REF-AC-21: ${id} failed completion is final, idempotent and never retried by a later win`, () => {
    const storage = memoryStorage();
    const set = storage.setItem;
    let fail = true;
    let writes = 0;
    storage.setItem = (key, value) => {
      writes += 1;
      if (fail) throw new Error('write unavailable');
      return set(key, value);
    };
    const progress = makeProgress({ storage });
    assert.deepEqual(progress.complete('2026-12-14', id), { persisted: false });
    fail = false;
    assert.deepEqual(progress.complete('2026-12-14', id), { persisted: false });
    assert.equal(writes, 1);
    assert.equal(progress.admissionStatus('2026-12-14', id).reason, 'completed');
    assert.equal(progress.retryComplete, undefined);
    assert.equal(progress.complete('2026-12-15', id).persisted, true);
    assert.deepEqual(JSON.parse(storage._map.get(DAILY_STORAGE_KEY)).completions, {
      '2026-12-15': { challengeId: id, ruleVersion: 1 }
    });
    progress.clear('2026-12-15');
    assert.deepEqual(JSON.parse(storage._map.get(DAILY_STORAGE_KEY)).completions, {});
    assert.equal(progress.isCompleted('2026-12-14'), true);
  });
}
