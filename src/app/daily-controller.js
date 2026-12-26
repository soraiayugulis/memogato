import { CHALLENGES, CHALLENGE_BACK_IMAGES } from '../challenges/definitions.js';
import { createChallengeSession } from '../challenges/challenge-session.js';
import { createChallengeController } from '../challenges/challenge-controller.js';
import { createFlashSession } from '../challenges/flash-session.js';
import { createFlashController } from '../challenges/flash-controller.js';

export function createDailyController({
  daily,
  t,
  boardView,
  flashTargetsView,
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
  let preparingChallengeId = null;
  let restartRequest = null;
  let disposed = false;

  function clearActive() {
    active?.controller.cancel();
    if (active?.challengeId === 'flash') flashTargetsView.clear();
    active = null;
  }

  function cancel() {
    generation += 1;
    preparingChallengeId = null;
    restartRequest = null;
    clearActive();
  }

  async function prepare(challengeId, { replacing = false } = {}) {
    if (disposed) return { status: 'cancelled' };
    const deny = reason => {
      if (replacing) {
        onNotice?.(t(reason === 'exhausted' ? 'sequence.exhausted' : 'sequence.restartError'));
        onRestartDenied?.(reason);
      } else onAdmissionError?.(reason);
      return { status: 'denied', reason };
    };
    if (!devMode && daily.offeredChallengeId() !== challengeId) return deny('changed');
    const entryDateKey = daily.currentDateKey();
    const status = daily.admissionStatus(entryDateKey, challengeId);
    if (!devMode && !status.available) return deny(status.reason);

    if (!replacing) cancel();
    const token = ++generation;
    preparingChallengeId = challengeId;
    const requestId = `${replacing ? 'restart' : 'admission'}-${++admissionSequence}`;
    if (!replacing) onPreparing?.();

    const config = CHALLENGES[challengeId];
    const isFlash = challengeId === 'flash';
    const createSession = isFlash ? createFlashSession : createChallengeSession;
    const session = createSession({ config, random });
    const roundView = isFlash ? flashTargetsView : boardView;
    const initial = session.snapshot();
    const prepared = roundView.prepare(isFlash ? initial.targets : initial.cards,
      { backSrc: CHALLENGE_BACK_IMAGES[challengeId] });

    try {
      await prepared.preload();
    } catch {
      if (token !== generation || disposed) return { status: 'cancelled' };
      preparingChallengeId = null;
      if (replacing) return deny('load-failed');
      onLoadFailed?.();
      return { status: 'load-failed' };
    }
    if (token !== generation || disposed) return { status: 'cancelled' };
    preparingChallengeId = null;
    const dateKey = daily.currentDateKey();
    if ((!devMode && daily.offeredChallengeId() !== challengeId) || (isFlash && dateKey !== entryDateKey)) {
      return deny('changed');
    }
    const admission = daily.consumeAttempt(dateKey, challengeId, requestId, { bypass: devMode });
    if (!admission.admitted) return deny(admission.reason);

    clearActive();
    const createController = isFlash ? createFlashController : createChallengeController;
    const controller = createController({
      session,
      config,
      t,
      boardView,
      targetsView: flashTargetsView,
      body,
      sequenceHud,
      prefersReducedMotion,
      setTimeout: setTimeoutFn,
      clearTimeout: clearTimeoutFn,
      setInterval: setIntervalFn,
      clearInterval: clearIntervalFn,
      consumeRestartAttempt: challengeId === 'sequence'
        ? () => daily.consumeAttempt(daily.currentDateKey(), challengeId, `restart-${++admissionSequence}`, { bypass: devMode })
        : null,
      onFinish: result => {
        if (active?.controller !== controller || disposed) return;
        generation += 1;
        preparingChallengeId = null;
        onFinish?.(result);
      },
      onNotice,
      onHideNotice,
      onRestarted,
      onRestartDenied
    });
    active = { controller, dateKey, challengeId, view: roundView };
    const mounted = controller.mount(prepared, { used: admission.used });
    if (replacing) onRestarted?.(admission.used);
    return { status: 'ready', controller, focusKey: mounted?.focusKey ?? null, attempt: admission.used, dateKey };
  }

  function select(key, timestamp) {
    return active?.controller.select(key, timestamp);
  }

  function restart() {
    if (active?.challengeId !== 'flash') return active?.controller.restart() ?? { status: 'ignored' };
    if (restartRequest) return { status: 'ignored' };
    const request = {};
    restartRequest = request;
    return prepare('flash', { replacing: true }).then(result =>
      result.status === 'ready' ? { ...result, status: 'restarted' } : result
    ).finally(() => {
      if (restartRequest === request) restartRequest = null;
    });
  }

  function pause(timestamp) {
    active?.controller.pause?.(timestamp);
  }

  function resume(timestamp) {
    active?.controller.resume?.(timestamp);
  }

  function complete(result) {
    if (!active || !result || result.challengeId !== active.challengeId || result.status === 'failed') return { persisted: false };
    if (active.challengeId === 'flash' && result.status !== 'completed') return { persisted: false };
    return daily.complete(active.dateKey, result.challengeId);
  }

  function retryComplete(dateKey) {
    return daily.retryComplete(dateKey);
  }

  function getElement(key) {
    return active?.view.getElement(key);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancel();
  }

  return {
    prepare, select, restart, pause, resume, cancel, complete, retryComplete, getElement, dispose,
    get activeChallengeId() { return active?.challengeId ?? null; },
    get activeDateKey() { return active?.dateKey ?? null; },
    get preparingChallengeId() { return preparingChallengeId; }
  };
}
