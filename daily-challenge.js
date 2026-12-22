export const DAILY_STORAGE_KEY = 'memogato.daily.v1';
export const DAILY_ATTEMPTS_STORAGE_KEY = 'memogato.daily-attempts.v1';
export const DAILY_VERSION = 1;
export const DAILY_AGENDA_VERSION = 1;
export const DAILY_CHALLENGES = Object.freeze({
  eco: Object.freeze({ ruleVersion: 1 }),
  escuridao: Object.freeze({ ruleVersion: 1 }),
  sequence: Object.freeze({ ruleVersion: 1 }),
  triplet: Object.freeze({ ruleVersion: 1 })
});

const AGENDA = Object.freeze(['eco', 'escuridao', 'sequence', 'triplet']);
const AGENDA_EPOCH_DAY = Date.UTC(2026, 0, 1) / 86400000;
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const knownChallenge = id => Object.hasOwn(DAILY_CHALLENGES, id);

export function dateKeyForLocalDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidDateKey(dateKey) {
  if (typeof dateKey !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function challengeForDateKey(dateKey) {
  if (!isValidDateKey(dateKey)) {
    throw new Error(`memogato: invalid dateKey "${dateKey}"`);
  }
  const [year, month, day] = dateKey.split('-').map(Number);
  const dayIndex = Math.floor(Date.UTC(year, month - 1, day) / 86400000 - AGENDA_EPOCH_DAY);
  return AGENDA[((dayIndex % AGENDA.length) + AGENDA.length) % AGENDA.length];
}

export function isValidDailyPayload(payload) {
  return isObject(payload) && payload.version === DAILY_VERSION && isObject(payload.completions)
    && Object.entries(payload.completions).every(([dateKey, entry]) =>
      isValidDateKey(dateKey) && isObject(entry) && knownChallenge(entry.challengeId)
      && entry.ruleVersion === DAILY_CHALLENGES[entry.challengeId].ruleVersion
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
  const consumedRequests = new Map();
  let durable = true;

  function read(key, field, validate) {
    try {
      if (!storage) return null;
      const raw = storage.getItem(key);
      if (raw === null || raw === undefined) return {};
      const payload = JSON.parse(raw);
      return validate(payload) ? payload[field] : null;
    } catch {
      return null;
    }
  }

  function readCompletions() {
    const saved = read(DAILY_STORAGE_KEY, 'completions', isValidDailyPayload);
    if (saved) {
      for (const [dateKey, entry] of Object.entries(saved)) {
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
    if (challengeId !== 'sequence') return { available: true, reason: null, used: 0, remaining: null };
    const saved = read(DAILY_ATTEMPTS_STORAGE_KEY, 'attempts', isValidDailyAttemptsPayload);
    if (savedCompletions === null || saved === null) return { available: false, reason: 'storage', used: 0, remaining: 0 };
    const used = saved[dateKey]?.challengeId === challengeId ? saved[dateKey].used : 0;
    return { available: used < 3, reason: used < 3 ? null : 'exhausted', used, remaining: 3 - used };
  }

  function consumeAttempt(dateKey, challengeId, requestId, { bypass = false } = {}) {
    validateContext(dateKey, challengeId);
    if (!requestId) throw new Error('memogato: requestId required');
    const previous = consumedRequests.get(requestId);
    if (previous) return previous.dateKey === dateKey && previous.challengeId === challengeId
      ? { ...previous } : { admitted: false, reason: 'request-conflict' };
    const status = admissionStatus(dateKey, challengeId);
    if (!bypass && !status.available) return { admitted: false, ...status };
    const used = challengeId === 'sequence' ? (bypass ? Math.min(3, status.used + 1) : status.used + 1) : 0;
    if (challengeId === 'sequence' && !bypass) {
      const saved = read(DAILY_ATTEMPTS_STORAGE_KEY, 'attempts', isValidDailyAttemptsPayload);
      if (!saved || !write(DAILY_ATTEMPTS_STORAGE_KEY, {
        version: DAILY_VERSION, attempts: { ...saved, [dateKey]: { challengeId, used } }
      })) return { admitted: false, reason: 'storage' };
    }
    const admitted = { admitted: true, dateKey, challengeId, used };
    consumedRequests.set(requestId, admitted);
    return { ...admitted };
  }

  function persistCompletions() {
    const saved = readCompletions();
    if (saved === null) {
      durable = false;
      return { persisted: false };
    }
    const merged = { ...saved, ...Object.fromEntries(completions) };
    durable = write(DAILY_STORAGE_KEY, { version: DAILY_VERSION, completions: merged });
    return { persisted: durable };
  }

  function complete(dateKey, challengeId) {
    validateContext(dateKey, challengeId);
    if (!completions.has(dateKey)) {
      const entry = { challengeId, ruleVersion: DAILY_CHALLENGES[challengeId].ruleVersion };
      completions.set(dateKey, entry);
    }
    return persistCompletions();
  }

  function retryComplete(dateKey) {
    if (!completions.has(dateKey)) return { persisted: false };
    return persistCompletions();
  }

  function clear(dateKey) {
    if (!isValidDateKey(dateKey)) throw new Error(`memogato: invalid dateKey "${dateKey}"`);
    const saved = readCompletions();
    completions.delete(dateKey);
    let persisted = saved !== null;
    if (saved && Object.hasOwn(saved, dateKey)) {
      delete saved[dateKey];
      persisted = write(DAILY_STORAGE_KEY, { version: DAILY_VERSION, completions: { ...saved, ...Object.fromEntries(completions) } });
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

  return { currentDateKey, offeredChallengeId, isAvailable, isCompleted, admissionStatus, consumeAttempt, complete, retryComplete, clear, snapshot };
}
