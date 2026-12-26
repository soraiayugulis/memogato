export const FLASH_TIMING = Object.freeze({ startDelayMs: 3000, highlightMs: 600, gapMs: 250, stageBreakMs: 900 });

export function createFlashController({
  session,
  targetsView,
  body = typeof document !== 'undefined' ? document.body : null,
  timing = FLASH_TIMING,
  setTimeout: setTimeoutFn = setTimeout,
  clearTimeout: clearTimeoutFn = clearTimeout,
  onFinish = null,
  onStateChange = null
} = {}) {
  const durations = { ...FLASH_TIMING, ...timing };
  if (Object.values(durations).some(value => !Number.isFinite(value) || value < 0)) {
    throw new Error('memogato: invalid flash timing');
  }
  let generation = 0;
  let timer = null;
  let mounted = false;
  let stopped = false;
  let released = false;
  let countdown = 0;

  function render() {
    const state = { ...session.snapshot(), ...(countdown > 0 ? { phase: 'countdown', countdown } : {}) };
    targetsView.render(state);
    onStateChange?.(state);
  }

  function schedule(callback, ms) {
    if (stopped) return;
    const token = generation;
    timer = setTimeoutFn(() => {
      if (token !== generation || stopped) return;
      timer = null;
      callback();
    }, ms);
  }

  function stop() {
    stopped = true;
    generation += 1;
    if (timer !== null) clearTimeoutFn(timer);
    timer = null;
  }

  function present(index = 0) {
    const event = session.presentStep(index);
    if (event.type !== 'highlight') return;
    render();
    schedule(() => {
      session.clearHighlight();
      render();
      schedule(() => {
        if (index + 1 < session.snapshot().stageLength) present(index + 1);
        else {
          session.completePresentation();
          render();
        }
      }, durations.gapMs);
    }, durations.highlightMs);
  }

  function startCountdown(remainingMs = durations.startDelayMs) {
    countdown = Math.ceil(remainingMs / 1000);
    if (countdown === 0) {
      present();
      return;
    }
    render();
    const delay = Math.min(1000, remainingMs);
    schedule(() => startCountdown(remainingMs - delay), delay);
  }

  function mount(prepared, options) {
    if (mounted || stopped) return null;
    mounted = true;
    body?.classList.add('theme-flash');
    targetsView.mount(prepared, options);
    startCountdown();
    if (!stopped) targetsView.ensureVisible?.();
    return { focusKey: session.snapshot().targets[0].key };
  }

  function select(key, timestamp) {
    if (!mounted || stopped) return { type: 'ignored', reason: 'inactive' };
    const event = session.input(key, timestamp);
    if (event.type === 'ignored') return event;
    if (event.result) stop();
    render();
    if (event.result) onFinish?.(event.result);
    else if (event.type === 'stage-completed') {
      schedule(() => {
        session.beginStage();
        present();
      }, durations.stageBreakMs);
    }
    return event;
  }

  function cancel() {
    if (released) return;
    released = true;
    if (!stopped) {
      stop();
      session.cancel();
    }
    targetsView.clear();
    body?.classList.remove('theme-flash');
  }

  function dispose() {
    cancel();
  }

  return { mount, select, cancel, dispose };
}
