import { createDailyEntryFrames } from './daily-entry-frames.js';

export const DAILY_ENTRY_FRAME_INTERVAL_MS = 450;
export const DAILY_ENTRY_STRETCH_HOLD_MS = 200;

export function createDailyEntryView({
  onActivate,
  frameIntervalMs = DAILY_ENTRY_FRAME_INTERVAL_MS,
  stretchHoldMs = DAILY_ENTRY_STRETCH_HOLD_MS,
  createFrames = createDailyEntryFrames,
  motionQuery = matchMedia('(prefers-reduced-motion: reduce)'),
  setTimeout: setTimeoutFn = setTimeout,
  clearTimeout: clearTimeoutFn = clearTimeout
} = {}) {
  if (!Number.isFinite(frameIntervalMs) || frameIntervalMs <= 0
    || !Number.isFinite(stretchHoldMs) || stretchHoldMs < 0) throw new Error('Invalid daily entry timing');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'challenge-fab daily-entry';
  button.hidden = true;
  let state = { visible: false, available: false, key: null };
  let cache = null;
  let activeKey = null;
  let generation = 0;
  let timer = null;
  let disposed = false;

  function stop() {
    generation += 1;
    if (timer !== null) clearTimeoutFn(timer);
    timer = null;
    activeKey = null;
    button.hidden = true;
    button.replaceChildren();
    delete button.dataset.frame;
    if (cache && !cache.ready) {
      cache.frames.dispose();
      cache = null;
    }
  }

  function refresh() {
    if (disposed) return;
    const staticOnly = motionQuery.matches;
    const key = `${state.key}:${staticOnly}`;
    if (cache && (cache.key !== key || !state.available)) {
      cache.frames.dispose();
      cache = null;
    }
    const nextKey = state.visible && state.available && !document.hidden ? key : null;
    if (nextKey === activeKey) return;
    stop();
    if (nextKey === null) return;
    activeKey = nextKey;
    const token = generation;
    if (!cache) {
      const current = { key, frames: createFrames(), ready: false };
      current.pending = current.frames.preload({ staticOnly }).then(result => {
        current.ready = result.status === 'ready';
        return result;
      }, () => ({ status: 'failed' }));
      cache = current;
    }
    const current = cache;
    let index = staticOnly ? 3 : 0;
    const valid = () => !disposed && generation === token && cache === current;
    function fail() {
      if (!valid()) return;
      stop();
      current.frames.dispose();
      cache = null;
      activeKey = nextKey;
    }
    function showFrame() {
      if (!valid()) return false;
      const frame = current.frames.getFrame(index);
      if (!frame || !frame.width || !frame.height) {
        fail();
        return false;
      }
      frame.setAttribute('aria-hidden', 'true');
      button.replaceChildren(frame);
      button.dataset.frame = String(index);
      button.hidden = false;
      return true;
    }
    function scheduleNextFrame() {
      if (!valid() || staticOnly) return;
      const holdMs = index === 3 ? stretchHoldMs : 0;
      timer = setTimeoutFn(() => {
        timer = null;
        if (!valid()) return;
        index = (index + 1) % 7;
        if (showFrame()) scheduleNextFrame();
      }, frameIntervalMs + holdMs);
    }
    function publish() {
      if (!valid() || !showFrame() || staticOnly) return;
      scheduleNextFrame();
    }
    if (current.ready) publish();
    else current.pending.then(result => {
      if (!valid()) return;
      if (result.status === 'ready') publish();
      else fail();
    });
  }

  function update(next) {
    if (disposed) return;
    state = { ...next };
    button.setAttribute('aria-label', next.name);
    refresh();
  }

  function hide() {
    state.visible = false;
    refresh();
  }

  function activate() {
    if (!disposed && !button.hidden && state.visible && state.available) onActivate?.();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    stop();
    cache?.frames.dispose();
    cache = null;
    motionQuery.removeEventListener('change', refresh);
    button.removeEventListener('click', activate);
    button.remove();
  }

  motionQuery.addEventListener('change', refresh);
  button.addEventListener('click', activate);
  return { button, update, hide, dispose };
}
