import { CHALLENGES, CHALLENGE_BACK_IMAGES } from '../challenges/definitions.js';
import { createChallengeSession } from '../challenges/challenge-session.js';
import { createChallengeController } from '../challenges/challenge-controller.js';

export function createDailyController({
  daily,
  t,
  boardView,
  random = Math.random,
  devMode = false,
  body,
  sequenceHud = null,
  prefersReducedMotion,
  setTimeout: setTimeoutFn,
  clearTimeout: clearTimeoutFn,
  setInterval: setIntervalFn,
  clearInterval: clearIntervalFn,
  onPreparing = null,
  onAdmissionError = null,
  onLoadFailed = null,
  onFinish = null,
  onNotice = null,
  onHideNotice = null,
  onRestarted = null,
  onRestartDenied = null
} = {}) {
  let generation = 0;
  let admissionSequence = 0;
  let active = null;
  let disposed = false;

  function clearActive() {
    active?.controller.cancel();
    active = null;
  }

  function cancel() {
    generation += 1;
    clearActive();
  }

  async function prepare(challengeId) {
    if (disposed) return { status: 'cancelled' };
    if (!devMode && daily.offeredChallengeId() !== challengeId) {
      onAdmissionError?.('changed');
      return { status: 'denied', reason: 'changed' };
    }
    const status = daily.admissionStatus(daily.currentDateKey(), challengeId);
    if (!devMode && !status.available) {
      onAdmissionError?.(status.reason);
      return { status: 'denied', reason: status.reason };
    }

    cancel();
    const token = generation;
    const requestId = `admission-${++admissionSequence}`;
    onPreparing?.();

    const config = CHALLENGES[challengeId];
    const session = createChallengeSession({ config, random });
    const prepared = boardView.prepare(session.snapshot().cards, { backSrc: CHALLENGE_BACK_IMAGES[challengeId] });

    try {
      await prepared.preload();
    } catch {
      if (token === generation && !disposed) {
        onLoadFailed?.();
        return { status: 'load-failed' };
      }
      return { status: 'cancelled' };
    }
    if (token !== generation || disposed) return { status: 'cancelled' };

    const dateKey = daily.currentDateKey();
    if (!devMode && daily.offeredChallengeId() !== challengeId) {
      onAdmissionError?.('changed');
      return { status: 'denied', reason: 'changed' };
    }
    const admission = daily.consumeAttempt(dateKey, challengeId, requestId, { bypass: devMode });
    if (!admission.admitted) {
      onAdmissionError?.(admission.reason);
      return { status: 'denied', reason: admission.reason };
    }

    const controller = createChallengeController({
      session,
      config,
      t,
      boardView,
      body,
      sequenceHud,
      prefersReducedMotion,
      setTimeout: setTimeoutFn,
      clearTimeout: clearTimeoutFn,
      setInterval: setIntervalFn,
      clearInterval: clearIntervalFn,
      consumeRestartAttempt: challengeId === 'sequence'
        ? () => daily.consumeAttempt(daily.currentDateKey(), 'sequence', `restart-${++admissionSequence}`, { bypass: devMode })
        : null,
      onFinish,
      onNotice,
      onHideNotice,
      onRestarted,
      onRestartDenied
    });
    const mounted = controller.mount(prepared, { used: admission.used });
    active = { controller, dateKey, challengeId };
    return { status: 'ready', controller, focusKey: mounted?.focusKey ?? null, attempt: admission.used, dateKey };
  }

  function select(key) {
    active?.controller.select(key);
  }

  function restart() {
    return active?.controller.restart() ?? { status: 'ignored' };
  }

  function pause(timestamp) {
    active?.controller.pause(timestamp);
  }

  function resume(timestamp) {
    active?.controller.resume(timestamp);
  }

  function complete(result) {
    if (!active || !result) return { persisted: false };
    return daily.complete(active.dateKey, result.challengeId);
  }

  function retryComplete(dateKey) {
    return daily.retryComplete(dateKey);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancel();
  }

  return {
    prepare,
    select,
    restart,
    pause,
    resume,
    cancel,
    complete,
    retryComplete,
    dispose,
    get activeChallengeId() { return active?.challengeId ?? null; },
    get activeDateKey() { return active?.dateKey ?? null; }
  };
}
