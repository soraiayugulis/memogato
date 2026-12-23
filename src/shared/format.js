export function formatDuration(durationMs) {
  const totalSeconds = Math.floor(durationMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatDate(isoDate, locale = 'pt-BR') {
  return new Date(isoDate).toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: '2-digit' });
}
