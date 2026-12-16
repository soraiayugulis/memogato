export const DAILY_STORAGE_KEY = 'memogato.daily.v1';
export const DAILY_VERSION = 1;
export const DAILY_AGENDA_VERSION = 1;
export const DAILY_CHALLENGES = Object.freeze({
  eco: Object.freeze({ ruleVersion: 1 }),
  escuridao: Object.freeze({ ruleVersion: 1 })
});

const AGENDA = Object.freeze(Object.keys(DAILY_CHALLENGES));
const AGENDA_EPOCH_DAY = Date.UTC(2026, 0, 1) / 86400000;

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
    throw new Error(`memogato: dateKey inválido "${dateKey}"`);
  }
  const [year, month, day] = dateKey.split('-').map(Number);
  const dayIndex = Math.floor(Date.UTC(year, month - 1, day) / 86400000 - AGENDA_EPOCH_DAY);
  return AGENDA[((dayIndex % AGENDA.length) + AGENDA.length) % AGENDA.length];
}

export function isValidDailyPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return false;
  if (payload.version !== DAILY_VERSION) return false;
  const { completions } = payload;
  if (!completions || typeof completions !== 'object' || Array.isArray(completions)) return false;
  return Object.entries(completions).every(([dateKey, entry]) =>
    isValidDateKey(dateKey)
    && entry
    && typeof entry === 'object'
    && DAILY_CHALLENGES[entry.challengeId]
    && entry.ruleVersion === DAILY_CHALLENGES[entry.challengeId].ruleVersion
  );
}

export function createDailyChallengeProgress({ storage, now = () => new Date(), challengeOverride } = {}) {
  const completions = new Map();
  let durable = true;

  try {
    const raw = storage ? storage.getItem(DAILY_STORAGE_KEY) : null;
    if (raw !== null && raw !== undefined) {
      const parsed = JSON.parse(raw);
      if (isValidDailyPayload(parsed)) {
        for (const [dateKey, entry] of Object.entries(parsed.completions)) {
          completions.set(dateKey, { challengeId: entry.challengeId, ruleVersion: entry.ruleVersion });
        }
      } else {
        durable = false;
      }
    }
  } catch {
    durable = false;
  }

  const override = DAILY_CHALLENGES[challengeOverride] ? challengeOverride : null;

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

  function persist() {
    const payload = {
      version: DAILY_VERSION,
      completions: Object.fromEntries(completions)
    };
    try {
      storage.setItem(DAILY_STORAGE_KEY, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  function complete(dateKey, challengeId) {
    if (!isValidDateKey(dateKey)) {
      throw new Error(`memogato: dateKey inválido "${dateKey}"`);
    }
    if (!DAILY_CHALLENGES[challengeId]) {
      throw new Error(`memogato: challengeId desconhecido "${challengeId}"`);
    }
    if (!completions.has(dateKey)) {
      completions.set(dateKey, { challengeId, ruleVersion: DAILY_CHALLENGES[challengeId].ruleVersion });
    }
    if (!durable) return { persisted: false };
    durable = persist();
    return { persisted: durable };
  }

  function clear(dateKey) {
    if (!completions.delete(dateKey)) return { persisted: durable };
    if (!durable) return { persisted: false };
    durable = persist();
    return { persisted: durable };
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

  return { currentDateKey, offeredChallengeId, isAvailable, isCompleted, complete, clear, snapshot };
}
