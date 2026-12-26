const AGENDA = Object.freeze(['eco', 'darkness', 'sequence', 'triplet', 'flash']);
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
    throw new Error(`memogato: invalid dateKey "${dateKey}"`);
  }
  const [year, month, day] = dateKey.split('-').map(Number);
  const dayIndex = Math.floor(Date.UTC(year, month - 1, day) / 86400000 - AGENDA_EPOCH_DAY);
  return AGENDA[((dayIndex % AGENDA.length) + AGENDA.length) % AGENDA.length];
}
