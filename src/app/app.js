import { saveRound } from '../rankings/ranking-storage.js';
import { formatDuration } from '../shared/format.js';
import { createDailyChallengeProgress } from '../daily/daily-progress.js';
import { createAchievementProgress } from '../achievements/achievement-progress.js';
import { createModal, createModalManager } from '../ui/modal.js';
import { createBoardView } from '../ui/board-view.js';
import { createFlashTargetsView } from '../ui/flash-targets-view.js';
import { createRecordsModal } from '../rankings/records-modal.js';
import { createAchievementsModal } from '../achievements/achievements-modal.js';
import { createI18n } from '../i18n/i18n.js';
import { createNormalRoundController } from '../game/normal-round-controller.js';
import { createSequenceHud } from '../challenges/sequence-hud.js';
import { CHALLENGE_IDS, dailyAttemptLimit } from '../challenges/definitions.js';
import { createDailyController } from './daily-controller.js';

function resolveStorage(storage) {
  if (storage !== undefined) return storage;
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

export const VIEW = Object.freeze({
  START: 'start',
  LEVEL: 'level',
  INSTRUCTIONS: 'challenge-instructions',
  PREPARING: 'preparing',
  PLAYING: 'playing',
  RECORDS: 'records',
  ACHIEVEMENTS: 'achievements',
  VICTORY: 'victory',
  CONFIRMING: 'confirming',
  CHALLENGE_RESULT: 'challenge-result'
});

export function createApp({ random = Math.random, storage, i18n = createI18n(), now = () => new Date() } = {}) {
  storage = resolveStorage(storage);
  const { t } = i18n;
  const originalLang = document.documentElement.lang;
  document.documentElement.lang = i18n.locale;
  const achievementProgress = createAchievementProgress({ storage });
  const devParams = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
  const devMode = devParams.get('dev') === '1';
  const daily = createDailyChallengeProgress({ storage, now, challengeOverride: devParams.get('challenge') });
  if (devParams.get('clear-daily') === '1') daily.clear(daily.currentDateKey());
  const board = document.querySelector('.memory-game');
  board.setAttribute('aria-label', t('app.boardLabel'));

  let view = VIEW.START;
  let midnightTimer = null;
  let pendingChallenge = null;
  let pendingChallengeResult = null;
  const unsavedResults = new Map();

  const sequenceHud = createSequenceHud({ t });
  board.before(sequenceHud.root, sequenceHud.lastAttemptNotice, sequenceHud.notice);

  const manager = createModalManager();
  const controls = document.createElement('div');
  controls.className = 'game-controls';
  controls.hidden = true;
  const [quitButton, restartButton] = ['controls.quit', 'controls.restart'].map(key => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'modal-button';
    button.textContent = t(key);
    controls.appendChild(button);
    return button;
  });
  document.body.appendChild(controls);

  function setView(next) {
    view = next;
    controls.hidden = view !== VIEW.PLAYING;
  }

  function handleBoardImageError() {
    if (view !== VIEW.PLAYING) return;
    if (dailyController.activeChallengeId) {
      notice.textContent = t('challenge.notice.loadFailed');
      notice.hidden = false;
    }
    goToStart();
  }

  const boardView = createBoardView({
    element: board, t, onSelect: handleCardSelect, onImageError: handleBoardImageError
  });
  const flashTargetsView = createFlashTargetsView({
    element: board, t, onSelect: handleCardSelect, onImageError: handleBoardImageError
  });

  const normalRound = createNormalRoundController({
    board: boardView,
    random,
    saveRound: round => saveRound(storage, round),
    achievementProgress,
    now,
    onFinish: ({ progressResult }) => {
      achievementsUi.renderVictory(progressResult);
      setView(VIEW.VICTORY);
      manager.showOnly(achievementsUi.victoryModal);
    }
  });

  const dailyController = createDailyController({
    daily,
    t,
    boardView,
    flashTargetsView,
    random,
    devMode,
    sequenceHud,
    onPreparing: () => {
      setView(VIEW.PREPARING);
      manager.showOnly(null);
    },
    onAdmissionError: showAdmissionError,
    onLoadFailed: () => {
      notice.textContent = t('challenge.notice.loadFailed');
      notice.hidden = false;
      goToStart();
    },
    onFinish: finishChallenge,
    onNotice: text => sequenceHud.showNotice(text),
    onHideNotice: () => sequenceHud.hideNotice(),
    onRestarted: () => {
      updateChallengeControls();
      manager.showOnly(null);
      setView(VIEW.PLAYING);
      (restartButton.disabled ? quitButton : restartButton).focus();
    },
    onRestartDenied: () => {
      updateChallengeControls();
      manager.showOnly(null);
      setView(VIEW.PLAYING);
      quitButton.focus();
    }
  });

  function cancelRound() {
    normalRound.cancel();
    dailyController.cancel();
    pendingChallenge = null;
    restartButton.disabled = false;
    sequenceHud.reset();
  }

  function scheduleMidnightUpdate() {
    if (midnightTimer !== null) clearTimeout(midnightTimer);
    const current = now();
    const nextMidnight = new Date(current.getFullYear(), current.getMonth(), current.getDate() + 1);
    midnightTimer = setTimeout(() => {
      midnightTimer = null;
      if (view === VIEW.START) updateFab();
      else {
        updateChallengeControls();
        scheduleMidnightUpdate();
      }
    }, Math.max(0, nextMidnight - current));
  }

  function updateFab() {
    const offeredId = daily.offeredChallengeId();
    const status = daily.admissionStatus(daily.currentDateKey(), offeredId);
    fab.disabled = !devMode && !status.available && status.reason !== 'storage';
    fab.textContent = status.reason === 'exhausted' && !devMode ? t('sequence.exhausted')
      : status.reason === 'completed' && !devMode ? t('challenge.fab.done')
        : t('challenge.fab.available', { name: t(`challenge.name.${offeredId}`) });
    pendingSaveActions.replaceChildren(...[...unsavedResults.values()].map(context => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'modal-button';
      button.textContent = t('sequence.saveAgain');
      button.addEventListener('click', () => {
        pendingChallengeResult = context;
        renderChallengeResult();
        setView(VIEW.CHALLENGE_RESULT);
        manager.showOnly(challengeResultModal, challengeResultModal.actionButtons[2]);
      });
      return button;
    }));
    const alternateIds = CHALLENGE_IDS.filter(id => id !== offeredId);
    alternateFabs.forEach((button, index) => {
      const altId = alternateIds[index];
      button.disabled = false;
      button.textContent = t('challenge.fab.available', { name: t(`challenge.name.${altId}`) });
      button.dataset.challenge = altId;
    });
  }

  function goToStart(focusTarget = startModal.actionButtons[0]) {
    cancelRound();
    setView(VIEW.START);
    updateFab();
    scheduleMidnightUpdate();
    manager.showOnly(startModal, focusTarget);
  }

  function openLevelSelection() {
    cancelRound();
    setView(VIEW.LEVEL);
    manager.showOnly(levelModal);
  }

  async function prepareRound(levelId, { focusTarget } = {}) {
    dailyController.cancel();
    setView(VIEW.PREPARING);
    manager.showOnly(null);
    document.body.classList.remove('theme-darkness', 'theme-sequence');
    const result = await normalRound.prepare(levelId);
    if (result.status === 'ready') {
      setView(VIEW.PLAYING);
      focusTarget?.focus();
    } else if (result.status === 'load-failed') {
      goToStart();
    }
  }

  let pendingConfirm = null;
  let confirmationOrigin = null;
  const confirmModal = createModal({
    className: 'modal-confirm',
    title: t('confirm.quit.title'),
    onEscape: closeConfirmation,
    actions: [
      { label: t('confirm.quit.action'), primary: true, onClick: () => {
        if (view !== VIEW.CONFIRMING || !pendingConfirm) return;
        const confirm = pendingConfirm;
        pendingConfirm = null;
        confirm();
      } },
      { label: t('nav.cancel'), onClick: closeConfirmation }
    ]
  });
  manager.register(confirmModal);

  function openConfirmation({ title, confirmLabel, onConfirm, origin }) {
    if (view !== VIEW.PLAYING) return;
    confirmModal.titleElement.textContent = title;
    confirmModal.actionButtons[0].textContent = confirmLabel;
    pendingConfirm = onConfirm;
    confirmationOrigin = origin;
    setView(VIEW.CONFIRMING);
    pauseMetrics();
    manager.showOnly(confirmModal, confirmModal.actionButtons[1]);
  }

  function closeConfirmation() {
    if (view !== VIEW.CONFIRMING) return;
    pendingConfirm = null;
    manager.showOnly(null);
    setView(VIEW.PLAYING);
    resumeMetrics();
    confirmationOrigin.focus();
  }

  function pauseMetrics() {
    normalRound.pause();
    dailyController.pause();
  }

  function resumeMetrics() {
    normalRound.resume();
    dailyController.resume();
  }

  function confirmQuit() {
    if (dailyController.activeChallengeId === 'flash' && view === VIEW.PLAYING) {
      goToStart();
      return;
    }
    openConfirmation({
      title: t('confirm.quit.title'), confirmLabel: t('confirm.quit.action'),
      onConfirm: () => goToStart(), origin: quitButton
    });
  }

  quitButton.addEventListener('click', confirmQuit);
  restartButton.addEventListener('click', () => {
    if (dailyController.activeChallengeId === 'flash') {
      if (view === VIEW.PLAYING) restartChallengeRound();
      return;
    }
    openConfirmation({
      title: t('confirm.restart.title'), confirmLabel: t('confirm.restart.action'),
      onConfirm: () => {
        if (dailyController.activeChallengeId) restartChallengeRound();
        else prepareRound(currentNormalLevel(), { focusTarget: restartButton });
      },
      origin: restartButton
    });
  });
  function handleKeydown(event) {
    if (event.key === 'Escape' && !event.defaultPrevented && view === VIEW.PLAYING && !manager.active) confirmQuit();
  }
  document.addEventListener('keydown', handleKeydown);

  const startModal = createModal({
    className: 'modal-start',
    title: t('start.title'),
    actions: [
      { label: t('start.play'), primary: true, onClick: openLevelSelection },
      {
        label: t('start.records'),
        primary: false,
        onClick: () => {
          records.open();
          setView(VIEW.RECORDS);
          manager.showOnly(records.modal);
        }
      },
      {
        label: t('start.achievements'),
        primary: false,
        onClick: () => {
          achievementsUi.open();
          setView(VIEW.ACHIEVEMENTS);
          manager.showOnly(achievementsUi.achievementsModal);
        }
      }
    ]
  });
  manager.register(startModal);

  const notice = document.createElement('p');
  notice.className = 'challenge-notice';
  notice.setAttribute('role', 'status');
  notice.hidden = true;
  startModal.body.appendChild(notice);
  const pendingSaveActions = document.createElement('div');
  pendingSaveActions.className = 'sequence-pending-saves';
  startModal.body.appendChild(pendingSaveActions);

  const fab = document.createElement('button');
  fab.type = 'button';
  fab.className = 'challenge-fab';
  fab.addEventListener('click', () => {
    if (view !== VIEW.START || fab.disabled) return;
    enterChallenge(daily.offeredChallengeId());
  });
  startModal.overlay.querySelector('.modal-panel').appendChild(fab);

  const alternateFabs = devMode ? CHALLENGE_IDS.slice(1).map(() => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'challenge-fab challenge-fab--alt';
    button.addEventListener('click', () => {
      if (view === VIEW.START && !button.disabled) enterChallenge(button.dataset.challenge, button);
    });
    startModal.overlay.querySelector('.modal-panel').appendChild(button);
    return button;
  }) : [];
  startModal.overlay.classList.toggle('dev-challenges', devMode);

  const instructionsModal = createModal({
    className: 'modal-challenge-instructions',
    title: t('challenge.instructions.title', { name: t(`challenge.name.${daily.offeredChallengeId()}`) }),
    onEscape: closeChallengeInstructions,
    actions: [
      { label: t('challenge.instructions.start'), primary: true, onClick: () => {
        if (view !== VIEW.INSTRUCTIONS || !pendingChallenge) return;
        const { id } = pendingChallenge;
        pendingChallenge = null;
        prepareChallengeRound(id);
      } },
      { label: t('challenge.instructions.back'), onClick: closeChallengeInstructions }
    ]
  });
  const instructionList = document.createElement('ul');
  instructionsModal.body.appendChild(instructionList);
  manager.register(instructionsModal);

  function closeChallengeInstructions() {
    if (view !== VIEW.INSTRUCTIONS) return;
    goToStart(pendingChallenge?.origin);
  }

  function showAdmissionError(reason) {
    notice.textContent = t(reason === 'exhausted' ? 'sequence.exhausted'
      : reason === 'completed' ? 'challenge.fab.done' : reason === 'changed' ? 'sequence.dayChanged' : 'sequence.storageError');
    notice.hidden = false;
    goToStart();
  }

  function enterChallenge(id, origin = fab) {
    notice.hidden = true;
    const status = daily.admissionStatus(daily.currentDateKey(), id);
    if (!devMode && !status.available) {
      showAdmissionError(status.reason);
      return;
    }
    pendingChallenge = { id, origin };
    instructionsModal.titleElement.textContent = t('challenge.instructions.title', { name: t(`challenge.name.${id}`) });
    instructionList.replaceChildren(...t(`challenge.instructions.${id}`).split('\n').map(text => {
      const item = document.createElement('li');
      item.textContent = text;
      return item;
    }));
    setView(VIEW.INSTRUCTIONS);
    manager.showOnly(instructionsModal, instructionsModal.actionButtons[0]);
  }

  const challengeResultModal = createModal({
    className: 'modal-eco-result',
    title: t('challenge.result.title'),
    actions: [
      { label: t('nav.back'), primary: true, onClick: () => goToStart() },
      { label: t('sequence.again'), onClick: () => {
        if (view !== VIEW.CHALLENGE_RESULT || pendingChallengeResult?.result.status !== 'failed') return;
        enterChallenge(pendingChallengeResult.result.challengeId);
      } },
      { label: t('sequence.saveAgain'), onClick: retryChallengeSave }
    ]
  });
  challengeResultModal.actionButtons.slice(1).forEach(button => { button.hidden = true; });
  manager.register(challengeResultModal);

  function updateChallengeControls() {
    const id = dailyController.activeChallengeId;
    const limit = dailyAttemptLimit(id);
    if (limit === null) return;
    const status = daily.admissionStatus(daily.currentDateKey(), id);
    restartButton.disabled = !devMode && (['exhausted', 'completed'].includes(status.reason)
      || (id === 'flash' && daily.offeredChallengeId() !== id));
    sequenceHud.setLastAttemptVisible(id === 'sequence' && !devMode && status.used >= limit && status.reason !== 'completed');
  }

  function renderChallengeResult() {
    const { result, persisted } = pendingChallengeResult;
    const isSequenceResult = result.challengeId === 'sequence';
    challengeResultModal.overlay.classList.toggle('modal-sequence-result', isSequenceResult);
    challengeResultModal.titleElement.textContent = t(result.status === 'failed' ? 'sequence.failure'
      : isSequenceResult ? 'sequence.success' : 'challenge.result.title');
    challengeResultModal.body.replaceChildren();
    if (isSequenceResult) {
      const summary = document.createElement('dl');
      summary.className = 'sequence-summary';
      const fields = [
        ['sequence.playTime', formatDuration(result.durationMs)],
        ['sequence.penalties', `+${formatDuration(result.penaltyMs)} · ${result.violations} X`],
        ['sequence.totalTime', formatDuration(result.totalMs)],
        ['sequence.moves', String(result.attempts)]
      ];
      fields.forEach(([label, value]) => {
        const row = document.createElement('div');
        if (label === 'sequence.totalTime') row.className = 'sequence-summary-total';
        const term = document.createElement('dt');
        term.textContent = t(label);
        const detail = document.createElement('dd');
        detail.textContent = value;
        row.append(term, detail);
        summary.appendChild(row);
      });
      challengeResultModal.body.appendChild(summary);
      if (result.status === 'failed' && daily.admissionStatus(daily.currentDateKey(), 'sequence').reason === 'exhausted') {
        const exhausted = document.createElement('p');
        exhausted.textContent = t('sequence.exhausted');
        challengeResultModal.body.appendChild(exhausted);
      }
    } else {
      const stats = document.createElement('p');
      stats.textContent = t('challenge.result.stats', { attempts: result.attempts, duration: formatDuration(result.durationMs) });
      challengeResultModal.body.appendChild(stats);
    }
    if (!persisted) {
      const warning = document.createElement('p');
      warning.className = 'eco-result-warning';
      warning.setAttribute('role', 'status');
      warning.textContent = t(isSequenceResult ? 'sequence.notSaved' : 'challenge.result.notSaved');
      challengeResultModal.body.appendChild(warning);
    }
    const limited = dailyAttemptLimit(result.challengeId) !== null;
    const canReplay = devMode || (daily.offeredChallengeId() === result.challengeId
      && daily.admissionStatus(daily.currentDateKey(), result.challengeId).available);
    challengeResultModal.actionButtons[0].textContent = t(isSequenceResult ? 'sequence.back' : 'nav.back');
    challengeResultModal.actionButtons[1].hidden = !limited || result.status !== 'failed' || !canReplay;
    challengeResultModal.actionButtons[2].hidden = persisted || result.status !== 'completed';
  }

  function retryChallengeSave() {
    if (!pendingChallengeResult || pendingChallengeResult.persisted || pendingChallengeResult.result.status !== 'completed') return;
    pendingChallengeResult.persisted = dailyController.retryComplete(pendingChallengeResult.dateKey).persisted;
    if (pendingChallengeResult.persisted) {
      for (const context of unsavedResults.values()) context.persisted = true;
      unsavedResults.clear();
    }
    renderChallengeResult();
    if (pendingChallengeResult.persisted) challengeResultModal.actionButtons[0].focus();
  }

  function finishChallenge(result) {
    const { persisted } = result.status === 'completed'
      ? dailyController.complete(result) : { persisted: true };
    pendingChallengeResult = { dateKey: dailyController.activeDateKey, result: { ...result }, persisted };
    if (!persisted && dailyAttemptLimit(result.challengeId) !== null) unsavedResults.set(dailyController.activeDateKey, pendingChallengeResult);
    if (persisted && result.status === 'completed') {
      for (const context of unsavedResults.values()) context.persisted = true;
      unsavedResults.clear();
    }
    renderChallengeResult();
    setView(VIEW.CHALLENGE_RESULT);
    manager.showOnly(challengeResultModal, challengeResultModal.actionButtons[0]);
  }

  async function prepareChallengeRound(challengeId) {
    normalRound.cancel();
    const result = await dailyController.prepare(challengeId);
    if (result.status === 'ready') {
      updateChallengeControls();
      setView(VIEW.PLAYING);
      const focusElement = result.focusKey ? dailyController.getElement(result.focusKey) : null;
      focusElement?.focus();
    }
  }

  function restartChallengeRound() {
    dailyController.restart();
  }

  function currentNormalLevel() {
    return normalRound.levelId ?? 'easy';
  }

  function handleCardSelect(key) {
    if (view !== VIEW.PLAYING) return;
    if (dailyController.activeChallengeId) {
      dailyController.select(key);
      return;
    }
    normalRound.select(key);
  }

  const levelModal = createModal({
    className: 'modal-level',
    title: t('level.select.title'),
    onEscape: () => goToStart(),
    actionsRow: [
      { label: t('level.easy.exclaim'), className: 'modal-button--easy', onClick: () => prepareRound('easy') },
      { label: t('level.medium.exclaim'), className: 'modal-button--medium', onClick: () => prepareRound('medium') },
      { label: t('level.hard.exclaim'), className: 'modal-button--hard', onClick: () => prepareRound('hard') }
    ],
    actions: [
      { label: t('nav.back'), primary: true, onClick: () => goToStart() }
    ]
  });
  manager.register(levelModal);

  const records = createRecordsModal({ storage, i18n, onExit: () => goToStart(startModal.actionButtons[1]) });
  manager.register(records.modal);

  const achievementsUi = createAchievementsModal({
    achievementProgress,
    i18n,
    onExitAchievements: () => goToStart(startModal.actionButtons[2]),
    onExitVictory: () => goToStart(),
    onPlayAgain: openLevelSelection
  });
  manager.register(achievementsUi.achievementsModal);
  manager.register(achievementsUi.victoryModal);

  function interruptFlash() {
    if ([VIEW.PLAYING, VIEW.PREPARING].includes(view)
      && (dailyController.activeChallengeId === 'flash' || dailyController.preparingChallengeId === 'flash')) {
      goToStart();
    }
  }

  function handleVisibilityChange() {
    if (document.hidden) interruptFlash();
    else {
      if (view === VIEW.START) updateFab();
      updateChallengeControls();
    }
  }

  function handleWindowFocus() {
    if (view === VIEW.START) updateFab();
    updateChallengeControls();
  }

  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('focus', handleWindowFocus);
  window.addEventListener('pagehide', interruptFlash);

  const createdNodes = [controls, sequenceHud.root, sequenceHud.lastAttemptNotice, sequenceHud.notice];
  const registeredModals = [confirmModal, startModal, instructionsModal, challengeResultModal, levelModal, records.modal, achievementsUi.achievementsModal, achievementsUi.victoryModal];
  const overlays = registeredModals.map(modal => modal.overlay);
  alternateFabs.forEach(button => createdNodes.push(button));
  createdNodes.push(fab);

  function dispose() {
    clearTimeout(midnightTimer);
    midnightTimer = null;
    document.removeEventListener('keydown', handleKeydown);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('focus', handleWindowFocus);
    window.removeEventListener('pagehide', interruptFlash);
    normalRound.dispose();
    dailyController.dispose();
    manager.dispose();
    boardView.dispose();
    flashTargetsView.dispose();
    sequenceHud.dispose();
    overlays.forEach(overlay => overlay.remove());
    createdNodes.forEach(node => node.remove());
    document.body.classList.remove('theme-darkness', 'theme-sequence');
    startModal.overlay.classList.remove('dev-challenges');
    board.removeAttribute('aria-label');
    document.documentElement.lang = originalLang;
  }

  setView(VIEW.START);
  updateFab();
  scheduleMidnightUpdate();
  manager.showOnly(startModal);

  return { dispose, get view() { return view; } };
}
