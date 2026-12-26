import { CHALLENGES, CHALLENGE_BACK_IMAGES, dailyAttemptLimit } from '../challenges/definitions.js';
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
  now,
  devMode = false,
  body,
  sequenceHud = null,
  statusView = null,
  prefersReducedMotion,
  setTimeout: setTimeoutFn,
  clearTimeout: clearTimeoutFn,
  setInterval: setIntervalFn = setInterval,
  clearInterval: clearIntervalFn = clearInterval,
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
  let attemptDateKey = null;
  const unlimitedAttempts = new Map();
  let statusInterval = null;
  let statusGeneration = 0;

  function renderStatus() {
    if (active && !disposed) statusView?.render(metrics());
  }

  function stopStatus() {
    statusGeneration += 1;
    if (statusInterval !== null) clearIntervalFn(statusInterval);
    statusInterval = null;
    statusView?.stopFeedback();
  }

  function startStatus() {
    stopStatus();
    renderStatus();
    if (!statusView || !active || active.finished || active.paused || disposed) return;
    const current = active;
    const token = statusGeneration;
    statusInterval = setIntervalFn(() => {
      if (token !== statusGeneration || active !== current || current.finished || disposed) return;
      renderStatus();
    }, 250);
  }

  function recordUnlimitedStart(dateKey, challengeId) {
    if (attemptDateKey !== dateKey) {
      unlimitedAttempts.clear();
      attemptDateKey = dateKey;
    }
    const attempt = (unlimitedAttempts.get(challengeId) ?? 0) + 1;
    unlimitedAttempts.set(challengeId, attempt);
    return attempt;
  }

  function clearActive() {
    stopStatus();
    statusView?.reset();
    active?.controller.cancel();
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
    const session = createSession({ config, random, now });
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
    const limit = dailyAttemptLimit(challengeId);
    const attempt = limit === null ? recordUnlimitedStart(dateKey, challengeId) : admission.used;
    let restartDateKey = dateKey;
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
      consumeRestartAttempt: challengeId === 'sequence' ? () => {
        const nextDateKey = daily.currentDateKey();
        const receipt = daily.consumeAttempt(nextDateKey, challengeId, `restart-${++admissionSequence}`, { bypass: devMode });
        if (receipt.admitted) restartDateKey = nextDateKey;
        return receipt;
      } : null,
      recordRestartAttempt: limit === null ? () => {
        if (active?.controller !== controller) return;
        active.dateKey = daily.currentDateKey();
        active.attempt = recordUnlimitedStart(active.dateKey, challengeId);
        return active.attempt;
      } : null,
      onStateChange: () => {
        if (active?.controller === controller && !active.finished && !disposed) renderStatus();
      },
      onFinish: result => {
        if (active?.controller !== controller || disposed) return;
        generation += 1;
        preparingChallengeId = null;
        active.finished = true;
        renderStatus();
        stopStatus();
        onFinish?.(result);
      },
      onNotice,
      onHideNotice,
      onRestarted: used => {
        if (active?.controller !== controller) return;
        active.attempt = used;
        if (limit !== null) active.dateKey = restartDateKey;
        active.paused = false;
        statusView?.reset();
        startStatus();
        onRestarted?.(used);
      },
      onRestartDenied: reason => {
        if (active?.controller !== controller || disposed) return;
        if (active.paused) {
          active.paused = false;
          startStatus();
        }
        onRestartDenied?.(reason);
      }
    });
    active = { controller, session, dateKey, challengeId, attempt, limit, view: roundView, paused: false, finished: false };
    const mounted = controller.mount(prepared, { used: attempt, limit, bypass: devMode });
    startStatus();
    if (replacing) onRestarted?.(attempt);
    return { status: 'ready', controller, focusKey: mounted?.focusKey ?? null, attempt, dateKey };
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
    if (!active?.controller.pause || active.finished || active.paused) return;
    active.controller.pause(timestamp);
    active.paused = true;
    renderStatus();
    stopStatus();
  }

  function resume(timestamp) {
    if (!active?.paused || active.finished) return;
    active.controller.resume(timestamp);
    active.paused = false;
    startStatus();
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

  function metrics(timestamp) {
    if (!active) return null;
    const state = active.session.snapshot(timestamp);
    return {
      attempt: active.attempt,
      limit: active.limit,
      moves: state.moves ?? state.attempts,
      timeMs: state.totalMs ?? state.durationMs,
      penaltyMs: state.penaltyMs ?? 0
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancel();
    unlimitedAttempts.clear();
  }

  return {
    prepare, select, restart, pause, resume, cancel, complete, retryComplete, getElement, metrics, dispose,
    get activeChallengeId() { return active?.challengeId ?? null; },
    get activeDateKey() { return active?.dateKey ?? null; },
    get preparingChallengeId() { return preparingChallengeId; }
  };
}
