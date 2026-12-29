import { CHALLENGES, knownChallenge, dailyAttemptLimit } from '../challenges/definitions.js';
import { dateKeyForLocalDate, isValidDateKey, challengeForDateKey } from './calendar.js';

export const DAILY_STORAGE_KEY = 'memogato.daily.v1';
export const DAILY_ATTEMPTS_STORAGE_KEY = 'memogato.daily-attempts.v1';
export const DAILY_VERSION = 1;

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function isValidDailyPayload(payload) {
  return isObject(payload) && payload.version === DAILY_VERSION && isObject(payload.completions)
    && Object.entries(payload.completions).every(([dateKey, entry]) =>
      isValidDateKey(dateKey) && isObject(entry) && knownChallenge(entry.challengeId)
      && entry.ruleVersion === CHALLENGES[entry.challengeId].ruleVersion
    );
}

export function isValidDailyAttemptsPayload(payload) {
  return isObject(payload) && payload.version === DAILY_VERSION && isObject(payload.attempts)
    && Object.entries(payload.attempts).every(([dateKey, entry]) =>
      isValidDateKey(dateKey) && isObject(entry) && knownChallenge(entry.challengeId)
      && Number.isInteger(entry.used) && entry.used >= 0 && entry.used <= 3
    );
}

export function createDailyChallengeProgress({ storage, now = () => new Date(), challengeOverride } = {}) {
  const completions = new Map();
  const persistedDates = new Set();
  const consumedRequests = new Map();
  let durable = true;

  function quarantine(key, raw) {
    try {
      storage.setItem(`${key}.corrupt`, raw);
      storage.removeItem(key);
    } catch {
    }
    return {};
  }

  function read(key, field, validate) {
    if (!storage) return null;
    let raw;
    try {
      raw = storage.getItem(key);
    } catch {
      return null;
    }
    if (raw === null || raw === undefined) return {};
    let payload;
    try {
      payload = JSON.parse(raw);
    } catch {
      return quarantine(key, raw);
    }
    return validate(payload) ? payload[field] : quarantine(key, raw);
  }

  function readCompletions() {
    const saved = read(DAILY_STORAGE_KEY, 'completions', isValidDailyPayload);
    if (saved) {
      for (const [dateKey, entry] of Object.entries(saved)) {
        persistedDates.add(dateKey);
        if (!completions.has(dateKey)) completions.set(dateKey, { ...entry });
      }
    }
    return saved;
  }

  durable = readCompletions() !== null;
  const override = knownChallenge(challengeOverride) ? challengeOverride : null;

  function currentDateKey() {
    return dateKeyForLocalDate(now());
  }

  function offeredChallengeId() {
    return override ?? challengeForDateKey(currentDateKey());
  }

  function isCompleted(dateKey) {
    return completions.has(dateKey);
  }

  function isAvailable() {
    return !completions.has(currentDateKey());
  }

  function write(key, payload) {
    try {
      storage.setItem(key, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  function validateContext(dateKey, challengeId) {
    if (!isValidDateKey(dateKey)) throw new Error(`memogato: invalid dateKey "${dateKey}"`);
    if (!knownChallenge(challengeId)) throw new Error(`memogato: unknown challengeId "${challengeId}"`);
  }

  function admissionStatus(dateKey = currentDateKey(), challengeId = offeredChallengeId()) {
    validateContext(dateKey, challengeId);
    const savedCompletions = readCompletions();
    if (isCompleted(dateKey)) return { available: false, reason: 'completed', used: 0, remaining: 0 };
    const limit = dailyAttemptLimit(challengeId);
    if (limit === null) return { available: true, reason: null, used: 0, remaining: null };
    const saved = read(DAILY_ATTEMPTS_STORAGE_KEY, 'attempts', isValidDailyAttemptsPayload);
    if (savedCompletions === null || saved === null) return { available: false, reason: 'storage', used: 0, remaining: 0 };
    const used = saved[dateKey]?.challengeId === challengeId ? saved[dateKey].used : 0;
    return { available: used < limit, reason: used < limit ? null : 'exhausted', used, remaining: limit - used };
  }

  function consumeAttempt(dateKey, challengeId, requestId, { bypass = false } = {}) {
    validateContext(dateKey, challengeId);
    if (!requestId) throw new Error('memogato: requestId required');
    const previous = consumedRequests.get(requestId);
    if (previous) return previous.dateKey === dateKey && previous.challengeId === challengeId
      ? { ...previous } : { admitted: false, reason: 'request-conflict' };
    const status = admissionStatus(dateKey, challengeId);
    if (!bypass && !status.available) return { admitted: false, ...status };
    const limit = dailyAttemptLimit(challengeId);
    const used = limit === null ? 0 : (bypass ? Math.min(limit, status.used + 1) : status.used + 1);
    if (limit !== null && !bypass) {
      const saved = read(DAILY_ATTEMPTS_STORAGE_KEY, 'attempts', isValidDailyAttemptsPayload);
      if (!saved || !write(DAILY_ATTEMPTS_STORAGE_KEY, {
        version: DAILY_VERSION, attempts: { ...saved, [dateKey]: { challengeId, used } }
      })) return { admitted: false, reason: 'storage' };
    }
    const admitted = { admitted: true, dateKey, challengeId, used };
    consumedRequests.set(requestId, admitted);
    return { ...admitted };
  }

  function resetAttempts(dateKey, challengeId) {
    if (dailyAttemptLimit(challengeId) === null) return;
    const saved = read(DAILY_ATTEMPTS_STORAGE_KEY, 'attempts', isValidDailyAttemptsPayload);
    if (!saved || saved[dateKey]?.challengeId !== challengeId || saved[dateKey].used === 0) return;
    write(DAILY_ATTEMPTS_STORAGE_KEY, {
      version: DAILY_VERSION, attempts: { ...saved, [dateKey]: { challengeId, used: 0 } }
    });
  }

  function complete(dateKey, challengeId) {
    validateContext(dateKey, challengeId);
    if (completions.has(dateKey)) return { persisted: persistedDates.has(dateKey) };
    const entry = { challengeId, ruleVersion: CHALLENGES[challengeId].ruleVersion };
    completions.set(dateKey, entry);
    const saved = readCompletions();
    const persisted = saved !== null && write(DAILY_STORAGE_KEY, {
      version: DAILY_VERSION, completions: { ...saved, [dateKey]: entry }
    });
    if (persisted) persistedDates.add(dateKey);
    durable = persisted && [...completions.keys()].every(key => persistedDates.has(key));
    if (persisted) resetAttempts(dateKey, challengeId);
    return { persisted };
  }

  function clear(dateKey) {
    if (!isValidDateKey(dateKey)) throw new Error(`memogato: invalid dateKey "${dateKey}"`);
    const saved = readCompletions();
    completions.delete(dateKey);
    persistedDates.delete(dateKey);
    let persisted = saved !== null;
    if (saved && Object.hasOwn(saved, dateKey)) {
      delete saved[dateKey];
      persisted = write(DAILY_STORAGE_KEY, { version: DAILY_VERSION, completions: saved });
    }
    const attempts = read(DAILY_ATTEMPTS_STORAGE_KEY, 'attempts', isValidDailyAttemptsPayload);
    if (attempts === null) persisted = false;
    else if (Object.hasOwn(attempts, dateKey)) {
      delete attempts[dateKey];
      persisted = write(DAILY_ATTEMPTS_STORAGE_KEY, { version: DAILY_VERSION, attempts }) && persisted;
    }
    for (const [id, request] of consumedRequests) if (request.dateKey === dateKey) consumedRequests.delete(id);
    return { persisted };
  }

  function snapshot() {
    return {
      dateKey: currentDateKey(),
      challengeId: offeredChallengeId(),
      isAvailable: isAvailable(),
      durable,
      completions: [...completions.keys()]
    };
  }

  return { currentDateKey, offeredChallengeId, isAvailable, isCompleted, admissionStatus, consumeAttempt, complete, clear, snapshot };
}
