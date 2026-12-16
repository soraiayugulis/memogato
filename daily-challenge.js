export const DAILY_STORAGE_KEY = 'memogato.daily.v1';
export const DAILY_VERSION = 1;
export const DAILY_CHALLENGE_ID = 'eco';
export const DAILY_RULE_VERSION = 1;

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

export function isValidDailyPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return false;
  if (payload.version !== DAILY_VERSION) return false;
  const { completions } = payload;
  if (!completions || typeof completions !== 'object' || Array.isArray(completions)) return false;
  return Object.entries(completions).every(([dateKey, entry]) =>
    isValidDateKey(dateKey)
    && entry
    && typeof entry === 'object'
    && entry.challengeId === DAILY_CHALLENGE_ID
    && entry.ruleVersion === DAILY_RULE_VERSION
  );
}

export function createDailyChallengeProgress({ storage, now = () => new Date() } = {}) {
  const completions = new Map();
  let durable = true;

  try {
    const raw = storage ? storage.getItem(DAILY_STORAGE_KEY) : null;
    if (raw !== null && raw !== undefined) {
      const parsed = JSON.parse(raw);
      if (isValidDailyPayload(parsed)) {
        for (const dateKey of Object.keys(parsed.completions)) {
          completions.set(dateKey, { challengeId: DAILY_CHALLENGE_ID, ruleVersion: DAILY_RULE_VERSION });
        }
      } else {
        durable = false;
      }
    }
  } catch {
    durable = false;
  }

  function currentDateKey() {
    return dateKeyForLocalDate(now());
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

  function complete(dateKey) {
    if (!isValidDateKey(dateKey)) {
      throw new Error(`memogato: dateKey inválido "${dateKey}"`);
    }
    if (!completions.has(dateKey)) {
      completions.set(dateKey, { challengeId: DAILY_CHALLENGE_ID, ruleVersion: DAILY_RULE_VERSION });
    }
    if (!durable) return { persisted: false };
    durable = persist();
    return { persisted: durable };
  }

  function snapshot() {
    return {
      dateKey: currentDateKey(),
      isAvailable: isAvailable(),
      durable,
      completions: [...completions.keys()]
    };
  }

  return { currentDateKey, isAvailable, isCompleted, complete, snapshot };
}
