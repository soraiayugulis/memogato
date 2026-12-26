import { UNFLIP_DELAY_MS } from '../game/memory-game.js';
import { DARKNESS_THEME_CLASS, SEQUENCE_THEME_CLASS } from './definitions.js';

export const ECO_OBSERVE_MS = 1000;
export const ECO_RESOLVE_MS = 500;

const defaultReducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createChallengeController({
  session,
  config,
  challengeId = config?.id,
  t,
  boardView,
  sequenceHud = null,
  body = typeof document !== 'undefined' ? document.body : null,
  prefersReducedMotion = defaultReducedMotion,
  setTimeout: setTimeoutFn = setTimeout,
  clearTimeout: clearTimeoutFn = clearTimeout,
  setInterval: setIntervalFn = setInterval,
  clearInterval: clearIntervalFn = clearInterval,
  consumeRestartAttempt = null,
  recordRestartAttempt = null,
  onFinish = null,
  onNotice = null,
  onHideNotice = null,
  onRestarted = null,
  onRestartDenied = null
} = {}) {
  const isSequence = challengeId === 'sequence';
  let generation = 0;
  let attempt = 0;
  let timers = [];
  let hudInterval = null;
  let finished = false;
  let disposed = false;

  function schedule(callback, ms) {
    const token = generation;
    timers.push(setTimeoutFn(() => {
      if (token !== generation || finished || disposed) return;
      callback();
    }, ms));
  }

  function clearTimers() {
    timers.forEach(clearTimeoutFn);
    timers = [];
  }

  function stopHud() {
    if (hudInterval !== null) {
      clearIntervalFn(hudInterval);
      hudInterval = null;
    }
  }

  function renderBoard() {
    boardView.reorder(session.snapshot().order);
  }

  function startHud() {
    if (!isSequence || !sequenceHud) return;
    stopHud();
    sequenceHud.reset();
    sequenceHud.render(session.snapshot(), attempt);
    hudInterval = setIntervalFn(() => sequenceHud.render(session.snapshot(), attempt), 250);
  }

  function mount(prepared, { used = 0 } = {}) {
    if (disposed) return null;
    attempt = used;
    const initial = session.snapshot();
    for (const item of prepared.items) {
      const front = item.element?.querySelector('.front-face');
      if (front) front.alt = '';
    }
    boardView.mount(prepared, {
      rows: config.rows,
      columns: config.columns,
      order: initial.order
    });
    if (isSequence) {
      for (const key of initial.order) {
        boardView.setKeyboardSelectable(key, true);
        boardView.getElement(key)?.setAttribute('aria-label', t('sequence.cardHidden'));
      }
    }
    body?.classList.toggle(DARKNESS_THEME_CLASS, challengeId === 'darkness');
    body?.classList.toggle(SEQUENCE_THEME_CLASS, isSequence);
    onHideNotice?.();
    startHud();
    return { focusKey: isSequence ? initial.order[0] : null };
  }

  function scheduleEcoSwap(keys) {
    const [keyA, keyB] = keys;
    schedule(() => {
      session.beginMismatchResolution();
      const elA = boardView.getElement(keyA);
      const elB = boardView.getElement(keyB);
      if (prefersReducedMotion()) {
        elA.classList.remove('flip');
        elB.classList.remove('flip');
        const marker = document.createComment('eco-swap');
        elA.replaceWith(marker);
        elB.replaceWith(elA);
        marker.replaceWith(elB);
      } else {
        const rectA = elA.getBoundingClientRect();
        const rectB = elB.getBoundingClientRect();
        elA.classList.add('eco-swapping');
        elB.classList.add('eco-swapping');
        elA.style.translate = `${rectB.left - rectA.left}px ${rectB.top - rectA.top}px`;
        elB.style.translate = `${rectA.left - rectB.left}px ${rectA.top - rectB.top}px`;
        elA.classList.remove('flip');
        elB.classList.remove('flip');
      }
      schedule(() => {
        session.completeMismatchResolution();
        if (!prefersReducedMotion()) {
          [elA, elB].forEach(el => { el.style.transition = 'none'; });
          renderBoard();
          [elA, elB].forEach(el => {
            el.style.translate = '';
            el.classList.remove('eco-swapping');
          });
          void boardView.element?.offsetHeight;
          [elA, elB].forEach(el => { el.style.transition = ''; });
        } else {
          renderBoard();
        }
      }, ECO_RESOLVE_MS);
    }, ECO_OBSERVE_MS);
  }

  function scheduleMismatchClose(keys) {
    schedule(() => {
      session.beginMismatchResolution();
      session.completeMismatchResolution();
      keys.forEach(key => {
        const element = boardView.getElement(key);
        element?.classList.remove('flip');
        if (isSequence) element?.setAttribute('aria-label', t('sequence.cardHidden'));
      });
    }, UNFLIP_DELAY_MS);
  }

  function finish(result) {
    if (finished) return;
    finished = true;
    clearTimers();
    stopHud();
    onHideNotice?.();
    onFinish?.({ ...result });
  }

  function select(key, timestamp) {
    if (finished || disposed) return;
    const before = isSequence ? session.snapshot(timestamp) : null;
    const outcome = session.select(key, timestamp);
    if (outcome.type === 'ignored') return;
    const element = boardView.getElement(key);

    if (isSequence) {
      const after = session.snapshot();
      sequenceHud?.render(after, attempt);
      const card = after.cards.find(card => card.key === key);
      element?.setAttribute('aria-label', t('card.frontAlt', { letter: card.imageId.split('-').pop().toUpperCase() }));
      if (after.violations > before.violations) onNotice?.(t('sequence.violation'));
    }

    element?.classList.add('flip');
    if (outcome.type === 'first') return;

    if (outcome.type === 'match' || outcome.type === 'victory' || outcome.type === 'failure') {
      boardView.markMatched(outcome.keys);
      if (isSequence) {
        outcome.keys.forEach(matchedKey => {
          const matched = boardView.getElement(matchedKey);
          boardView.setKeyboardSelectable(matchedKey, false);
          matched?.setAttribute('aria-label', t('sequence.cardFound', { name: matched.getAttribute('aria-label') }));
        });
      }
      if (outcome.type === 'victory' || outcome.type === 'failure') finish(outcome.result);
      return;
    }

    if (outcome.type === 'mismatch') {
      if (challengeId === 'eco') scheduleEcoSwap(outcome.keys);
      else scheduleMismatchClose(outcome.keys);
    }
  }

  function restart() {
    if (finished || disposed || !session) return { status: 'ignored' };
    if (isSequence && consumeRestartAttempt) {
      const admission = consumeRestartAttempt();
      if (!admission.admitted) {
        session.resume();
        onNotice?.(t(admission.reason === 'exhausted' ? 'sequence.exhausted' : 'sequence.restartError'));
        onRestartDenied?.(admission.reason);
        return { status: 'denied', reason: admission.reason };
      }
      attempt = admission.used;
    }
    generation += 1;
    clearTimers();
    session.restart();
    const snapshot = session.snapshot();
    for (const key of snapshot.cards.map(card => card.key)) {
      const element = boardView.getElement(key);
      if (!element) continue;
      element.classList.remove('flip', 'matched', 'eco-swapping');
      element.style.translate = '';
      if (isSequence) {
        boardView.setKeyboardSelectable(key, true);
        element.setAttribute('aria-label', t('sequence.cardHidden'));
      }
    }
    renderBoard();
    onHideNotice?.();
    attempt = recordRestartAttempt?.() ?? attempt;
    startHud();
    onRestarted?.(attempt);
    return { status: 'restarted', attempt };
  }

  function pause(timestamp) {
    session?.pause(timestamp);
  }

  function resume(timestamp) {
    session?.resume(timestamp);
  }

  function teardown() {
    generation += 1;
    finished = true;
    clearTimers();
    stopHud();
    session?.cancel();
    body?.classList.remove(DARKNESS_THEME_CLASS, SEQUENCE_THEME_CLASS);
  }

  function cancel() {
    if (disposed) return;
    teardown();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    teardown();
  }

  return { mount, select, restart, pause, resume, cancel, dispose };
}
