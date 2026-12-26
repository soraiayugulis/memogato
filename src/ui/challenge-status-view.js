import { formatDuration } from '../shared/format.js';

export function createChallengeStatusView({ t, setTimeout: setTimeoutFn = setTimeout, clearTimeout: clearTimeoutFn = clearTimeout } = {}) {
  const root = document.createElement('section');
  root.className = 'challenge-status';
  root.hidden = true;
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', t('challenge.status.label'));
  root.setAttribute('aria-live', 'off');
  const [attempts, moves, time] = ['attempts', 'moves', 'time'].map(name => {
    const field = document.createElement('span');
    field.className = 'challenge-status-field';
    field.dataset.metric = name;
    return field;
  });
  root.append(attempts, ' - ', moves, ' - ', time);
  let penaltyMs = 0;
  let timer = null;
  let generation = 0;
  let disposed = false;

  function stopFeedback() {
    generation += 1;
    if (timer !== null) clearTimeoutFn(timer);
    timer = null;
    time.classList.remove('challenge-status-time--penalty');
  }

  function render(model) {
    if (disposed || !model) return;
    root.hidden = false;
    const values = [
      [attempts, t('challenge.status.attempts', { n: `${model.attempt}${model.limit === null ? '' : `/${model.limit}`}` })],
      [moves, t('challenge.status.moves', { n: model.moves })],
      [time, t('challenge.status.time', { duration: formatDuration(model.timeMs) })]
    ];
    for (const [field, value] of values) if (field.textContent !== value) field.textContent = value;
    if (model.penaltyMs !== penaltyMs) {
      const highlighted = time.classList.contains('challenge-status-time--penalty');
      stopFeedback();
      if (model.penaltyMs > penaltyMs) {
        if (highlighted) void time.offsetWidth;
        time.classList.add('challenge-status-time--penalty');
        const token = generation;
        timer = setTimeoutFn(() => {
          if (disposed || token !== generation) return;
          stopFeedback();
        }, 400);
      }
      penaltyMs = model.penaltyMs;
    }
  }

  function reset() {
    stopFeedback();
    penaltyMs = 0;
    root.hidden = true;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    reset();
    root.remove();
  }

  return { root, render, reset, stopFeedback, dispose };
}
