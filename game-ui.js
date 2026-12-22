import {
  UNFLIP_DELAY_MS,
  LEVELS,
  createGameState,
  createDeck,
  selectCard,
  resolveMismatch,
  startRound,
  pauseRound,
  resumeRound,
  saveRound,
  formatDuration
} from './scripts.js';
import { createChallengeSession } from './challenge-session.js';
import { createDailyChallengeProgress } from './daily-challenge.js';
import { createAchievementProgress } from './achievement-progress.js';
import { createModal, createModalManager } from './modal.js';
import { createRecordsModal } from './records-modal.js';
import { createAchievementsModal } from './achievements-modal.js';
import { createCardElement, waitForImage } from './card.js';
import { createI18n } from './strings.js';

function resolveStorage(storage) {
  if (storage !== undefined) return storage;
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

const ECO_CONFIG = Object.freeze({ id: 'eco', level: 'medium', rows: 6, columns: 3, pairCount: 9 });
const ESCURIDAO_CONFIG = Object.freeze({ id: 'escuridao', rows: 3, columns: 4, pairCount: 6 });
const ORDEM_CONFIG = Object.freeze({ id: 'ordem', level: 'medium', rows: 6, columns: 3, pairCount: 9 });
const CHALLENGE_CONFIGS = Object.freeze({ eco: ECO_CONFIG, escuridao: ESCURIDAO_CONFIG, ordem: ORDEM_CONFIG });
const CHALLENGE_BACK_IMAGES = Object.freeze({ escuridao: 'img/memogato-back-black.jpeg' });
const ESCURIDAO_THEME_CLASS = 'tema-escuridao';
const ECO_OBSERVE_MS = 1000;
const ECO_RESOLVE_MS = 500;

export function bootstrapMemoryGame(random = Math.random, storage, i18n = createI18n(), { now = () => new Date() } = {}) {
  storage = resolveStorage(storage);
  const { t } = i18n;
  document.documentElement.lang = i18n.locale;
  const achievementProgress = createAchievementProgress({ storage });
  const devParams = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
  const devMode = devParams.get('dev') === '1';
  const daily = createDailyChallengeProgress({ storage, now, challengeOverride: devParams.get('desafio') });
  if (devParams.get('limpar-diario') === '1') daily.clear(daily.currentDateKey());
  let achievementRound = null;
  const board = document.querySelector('.memory-game');
  board.setAttribute('aria-label', t('app.boardLabel'));

  const VIEW = { START: 'start', LEVEL: 'level', PREPARING: 'preparing', PLAYING: 'playing', RECORDS: 'records', ACHIEVEMENTS: 'achievements', VICTORY: 'victory', CONFIRMING: 'confirming' };
  let view = VIEW.START;
  let state = null;
  let currentLevel = null;
  let cardMetadata = [];
  let logicCards = [];
  let metadataByKey = new Map();
  let metadataByElement = new Map();
  let mismatchTimer = null;
  let roundToken = 0;
  let challengeSession = null;
  let challengeDateKey = null;
  let challengeId = null;
  let challengeTimers = [];
  let challengeAttempt = 0;
  let admissionSequence = 0;
  let midnightTimer = null;
  const roundNotice = document.createElement('p');
  roundNotice.className = 'ordem-notice';
  roundNotice.setAttribute('role', 'status');
  roundNotice.hidden = true;
  board.before(roundNotice);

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

  function clearChallengeTimers() {
    challengeTimers.forEach(clearTimeout);
    challengeTimers = [];
  }

  function cancelRound() {
    achievementProgress.cancelRound(achievementRound);
    achievementRound = null;
    roundToken += 1;
    if (mismatchTimer !== null) {
      clearTimeout(mismatchTimer);
      mismatchTimer = null;
    }
    challengeSession?.cancel();
    challengeSession = null;
    challengeDateKey = null;
    challengeId = null;
    challengeAttempt = 0;
    restartButton.disabled = false;
    roundNotice.hidden = true;
    roundNotice.textContent = '';
    clearChallengeTimers();
    state = null;
    currentLevel = null;
    cardMetadata = [];
    logicCards = [];
    metadataByKey = new Map();
    metadataByElement = new Map();
    document.body.classList.remove(ESCURIDAO_THEME_CLASS);
    board.replaceChildren();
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
    fab.textContent = status.reason === 'exhausted' && !devMode ? t('ordem.exhausted')
      : status.reason === 'completed' && !devMode ? t('challenge.fab.done')
        : t('challenge.fab.available', { name: t(`challenge.name.${offeredId}`) });
    if (fabAlt) {
      const altId = Object.keys(CHALLENGE_CONFIGS).find(id => id !== offeredId);
      fabAlt.disabled = false;
      fabAlt.textContent = t('challenge.fab.available', { name: t(`challenge.name.${altId}`) });
      fabAlt.dataset.challenge = altId;
    }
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
    clearTimeout(mismatchTimer);
    mismatchTimer = null;
    achievementProgress.cancelRound(achievementRound);
    achievementRound = null;
    const token = ++roundToken;
    setView(VIEW.PREPARING);
    manager.showOnly(null);

    const level = LEVELS[levelId];
    const deck = createDeck(levelId, random);
    document.body.classList.remove(ESCURIDAO_THEME_CLASS);
    const elements = deck.map(card => createCardElement(card, t));

    try {
      await Promise.all(elements.flatMap(el => [...el.querySelectorAll('img')].map(waitForImage)));
    } catch {
      if (token === roundToken) goToStart();
      return;
    }
    if (token !== roundToken) return;

    board.style.setProperty('--grid-cols', level.columns);
    board.style.setProperty('--grid-rows', level.rows);
    board.replaceChildren(...elements);
    cardMetadata = elements.map((element, index) => ({
      element,
      key: deck[index].key,
      pairId: deck[index].pairId
    }));
    logicCards = cardMetadata.map(({ key, pairId }) => ({ key, pairId }));
    metadataByKey = new Map(cardMetadata.map(card => [card.key, card]));
    metadataByElement = new Map(cardMetadata.map(card => [card.element, card]));

    state = createGameState(level.pairs);
    currentLevel = levelId;
    setView(VIEW.PLAYING);
    startRound(state);
    achievementRound = achievementProgress.beginRound(levelId);
    focusTarget?.focus();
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
    if (challengeSession) challengeSession.pause();
    else if (state) pauseRound(state);
  }

  function resumeMetrics() {
    if (challengeSession) challengeSession.resume();
    else if (state) resumeRound(state);
  }

  function confirmQuit() {
    openConfirmation({
      title: t('confirm.quit.title'), confirmLabel: t('confirm.quit.action'),
      onConfirm: () => goToStart(), origin: quitButton
    });
  }

  quitButton.addEventListener('click', confirmQuit);
  restartButton.addEventListener('click', () => openConfirmation({
    title: t('confirm.restart.title'), confirmLabel: t('confirm.restart.action'),
    onConfirm: () => {
      if (challengeSession) restartChallengeRound();
      else prepareRound(currentLevel, { focusTarget: restartButton });
    },
    origin: restartButton
  }));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.defaultPrevented && view === VIEW.PLAYING && !manager.active) confirmQuit();
  });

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

  const fab = document.createElement('button');
  fab.type = 'button';
  fab.className = 'challenge-fab';
  fab.addEventListener('click', () => {
    if (view !== VIEW.START || fab.disabled) return;
    if (!devMode && !daily.isAvailable()) {
      updateFab();
      return;
    }
    const dateKey = daily.currentDateKey();
    fab.disabled = true;
    if (fabAlt) fabAlt.disabled = true;
    notice.hidden = true;
    prepareChallengeRound(dateKey, daily.offeredChallengeId());
  });
  startModal.overlay.querySelector('.modal-panel').appendChild(fab);

  let fabAlt = null;
  if (devMode) {
    fabAlt = document.createElement('button');
    fabAlt.type = 'button';
    fabAlt.className = 'challenge-fab challenge-fab--alt';
    fabAlt.addEventListener('click', () => {
      if (view !== VIEW.START || fabAlt.disabled) return;
      const dateKey = daily.currentDateKey();
      fab.disabled = true;
      fabAlt.disabled = true;
      notice.hidden = true;
      prepareChallengeRound(dateKey, fabAlt.dataset.challenge);
    });
    startModal.overlay.querySelector('.modal-panel').appendChild(fabAlt);
  }

  const challengeResultModal = createModal({
    className: 'modal-eco-result',
    title: t('challenge.result.title'),
    actions: [
      { label: 'voltar', primary: true, onClick: () => goToStart() }
    ]
  });
  manager.register(challengeResultModal);

  function renderChallengeBoard() {
    board.replaceChildren(...challengeSession.snapshot().order.map(key => metadataByKey.get(key).element));
  }

  function updateChallengeControls() {
    if (challengeId !== 'ordem' || !challengeSession) return;
    const status = daily.admissionStatus(daily.currentDateKey(), 'ordem');
    restartButton.disabled = !devMode && ['exhausted', 'completed'].includes(status.reason);
  }

  function showAdmissionError(reason) {
    notice.textContent = t(reason === 'exhausted' ? 'ordem.exhausted'
      : reason === 'completed' ? 'challenge.fab.done' : reason === 'changed' ? 'ordem.dayChanged' : 'ordem.storageError');
    notice.hidden = false;
    goToStart();
  }

  async function prepareChallengeRound(dateKey, offeredId) {
    if (view === VIEW.PREPARING) return;
    const available = daily.admissionStatus(daily.currentDateKey(), offeredId);
    if (!devMode && !available.available) {
      showAdmissionError(available.reason);
      return;
    }
    const requestId = `admission-${++admissionSequence}`;
    clearChallengeTimers();
    clearTimeout(mismatchTimer);
    mismatchTimer = null;
    achievementProgress.cancelRound(achievementRound);
    achievementRound = null;
    const token = ++roundToken;
    setView(VIEW.PREPARING);
    manager.showOnly(null);

    const config = CHALLENGE_CONFIGS[offeredId];
    const session = createChallengeSession({ config, random });
    const initial = session.snapshot();
    const cardByKey = new Map(initial.cards.map(card => [card.key, card]));
    const backSrc = CHALLENGE_BACK_IMAGES[offeredId];
    const elementByKey = new Map(initial.cards.map(card => [card.key, createCardElement(card, t, backSrc)]));
    elementByKey.forEach(element => {
      element.querySelector('.front-face').alt = '';
    });

    try {
      await Promise.all([...elementByKey.values()].flatMap(el => [...el.querySelectorAll('img')].map(waitForImage)));
    } catch {
      if (token === roundToken) {
        notice.textContent = t('challenge.notice.loadFailed');
        notice.hidden = false;
        goToStart();
      }
      return;
    }
    if (token !== roundToken) return;
    const admittedDateKey = daily.currentDateKey();
    if (!devMode && daily.offeredChallengeId() !== offeredId) {
      showAdmissionError('changed');
      return;
    }
    const admission = daily.consumeAttempt(admittedDateKey, offeredId, requestId, { bypass: devMode });
    if (!admission.admitted) {
      showAdmissionError(admission.reason);
      return;
    }

    board.style.setProperty('--grid-cols', config.columns);
    board.style.setProperty('--grid-rows', config.rows);
    document.body.classList.toggle(ESCURIDAO_THEME_CLASS, offeredId === 'escuridao');
    board.replaceChildren(...initial.order.map(key => elementByKey.get(key)));
    cardMetadata = initial.order.map(key => ({
      element: elementByKey.get(key),
      key,
      pairId: cardByKey.get(key).pairId
    }));
    logicCards = [];
    metadataByKey = new Map(cardMetadata.map(card => [card.key, card]));
    metadataByElement = new Map(cardMetadata.map(card => [card.element, card]));

    state = null;
    currentLevel = null;
    challengeSession = session;
    challengeDateKey = admittedDateKey;
    challengeAttempt = admission.used;
    challengeId = config.id;
    roundNotice.hidden = true;
    updateChallengeControls();
    setView(VIEW.PLAYING);
  }

  function restartChallengeRound() {
    if (challengeId === 'ordem') {
      const dateKey = daily.currentDateKey();
      const admission = daily.consumeAttempt(dateKey, 'ordem', `restart-${++admissionSequence}`, { bypass: devMode });
      if (!admission.admitted) {
        manager.showOnly(null);
        setView(VIEW.PLAYING);
        challengeSession.resume();
        roundNotice.textContent = t(admission.reason === 'exhausted' ? 'ordem.exhausted' : 'ordem.restartError');
        roundNotice.hidden = false;
        updateChallengeControls();
        quitButton.focus();
        return;
      }
      challengeDateKey = dateKey;
      challengeAttempt = admission.used;
      roundToken += 1;
    }
    clearChallengeTimers();
    challengeSession.restart();
    roundNotice.hidden = true;
    updateChallengeControls();
    cardMetadata.forEach(({ element }) => {
      element.classList.remove('flip', 'matched', 'eco-swapping');
      element.style.translate = '';
    });
    renderChallengeBoard();
    manager.showOnly(null);
    setView(VIEW.PLAYING);
    (restartButton.disabled ? quitButton : restartButton).focus();
  }

  function prefersReducedMotion() {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function scheduleEcoSwap(keys) {
    const token = roundToken;
    const [keyA, keyB] = keys;
    challengeTimers.push(setTimeout(() => {
      if (token !== roundToken || !challengeSession) return;
      challengeSession.beginMismatchResolution();
      const elA = metadataByKey.get(keyA).element;
      const elB = metadataByKey.get(keyB).element;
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
      challengeTimers.push(setTimeout(() => {
        if (token !== roundToken || !challengeSession) return;
        challengeSession.completeMismatchResolution();
        if (!prefersReducedMotion()) {
          [elA, elB].forEach(el => { el.style.transition = 'none'; });
          renderChallengeBoard();
          [elA, elB].forEach(el => {
            el.style.translate = '';
            el.classList.remove('eco-swapping');
          });
          void board.offsetHeight;
          [elA, elB].forEach(el => { el.style.transition = ''; });
        } else {
          renderChallengeBoard();
        }
      }, ECO_RESOLVE_MS));
    }, ECO_OBSERVE_MS));
  }

  function scheduleEscuridaoClose(keys) {
    const token = roundToken;
    challengeTimers.push(setTimeout(() => {
      if (token !== roundToken || !challengeSession) return;
      challengeSession.beginMismatchResolution();
      challengeSession.completeMismatchResolution();
      keys.forEach(key => metadataByKey.get(key)?.element.classList.remove('flip'));
    }, UNFLIP_DELAY_MS));
  }

  function finishChallenge(result) {
    const { persisted } = result.status === 'completed'
      ? daily.complete(challengeDateKey, result.challengeId) : { persisted: true };
    challengeResultModal.titleElement.textContent = t(result.status === 'failed' ? 'ordem.failure' : 'challenge.result.title');
    roundNotice.hidden = true;
    clearChallengeTimers();
    challengeSession = null;
    challengeDateKey = null;
    challengeId = null;
    const stats = document.createElement('p');
    stats.textContent = t('challenge.result.stats', { attempts: result.attempts, duration: formatDuration(result.durationMs) });
    challengeResultModal.body.replaceChildren(stats);
    if (!persisted) {
      const warning = document.createElement('p');
      warning.className = 'eco-result-warning';
      warning.textContent = t('challenge.result.notSaved');
      challengeResultModal.body.appendChild(warning);
    }
    setView('eco-result');
    manager.showOnly(challengeResultModal, challengeResultModal.actionButtons[0]);
  }

  function handleChallengeClick(clickedCard) {
    const outcome = challengeSession.select(clickedCard.key);
    if (outcome.type === 'ignored') return;

    clickedCard.element.classList.add('flip');
    if (outcome.type === 'first') return;

    if (outcome.type === 'match' || outcome.type === 'victory' || outcome.type === 'failure') {
      outcome.keys.forEach(key => {
        const element = metadataByKey.get(key).element;
        element.classList.add('matched');
        element.addEventListener('animationend', () => element.classList.remove('matched'), { once: true });
      });
      if (outcome.type === 'victory' || outcome.type === 'failure') finishChallenge(outcome.result);
      return;
    }

    if (outcome.type === 'mismatch') {
      if (challengeId === 'eco') scheduleEcoSwap(outcome.keys);
      else scheduleEscuridaoClose(outcome.keys);
    }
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

  function handleCardClick() {
    if (view !== VIEW.PLAYING) return;
    const clickedCard = metadataByElement.get(this);
    if (!clickedCard) return;
    if (challengeSession) return handleChallengeClick(clickedCard);
    if (!state) return;

    const outcome = selectCard(state, logicCards, clickedCard.key);
    if (outcome.type === 'ignored') return;

    clickedCard.element.classList.add('flip');

    if (outcome.type === 'first-card-selected') return;

    if (outcome.type === 'match' || outcome.type === 'victory') {
      outcome.cardKeys.forEach(key => {
        const element = metadataByKey.get(key).element;
        element.removeEventListener('click', handleCardClick);
        element.classList.add('matched');
        element.addEventListener('animationend', () => element.classList.remove('matched'), { once: true });
      });

      if (outcome.type === 'victory') {
        const completedAt = new Date().toISOString();
        const completionHandle = achievementRound;
        const progressResult = achievementProgress.completeRound(completionHandle, completedAt);
        achievementRound = null;
        saveRound(storage, {
          date: completedAt,
          attempts: state.attempts,
          durationMs: state.lastDurationMs,
          level: currentLevel
        });
        achievementsUi.renderVictory(progressResult);
        setView(VIEW.VICTORY);
        manager.showOnly(achievementsUi.victoryModal);
      }
      return;
    }

    if (outcome.type === 'mismatch') {
      const token = roundToken;
      mismatchTimer = setTimeout(() => {
        if (token !== roundToken) return;
        mismatchTimer = null;
        outcome.cardKeys.forEach(key => {
          metadataByKey.get(key)?.element.classList.remove('flip');
        });
        resolveMismatch(state);
      }, UNFLIP_DELAY_MS);
    }
  }

  board.addEventListener('error', event => {
    if (view === VIEW.PLAYING && board.contains(event.target)) {
      if (challengeSession) {
        notice.textContent = t('challenge.notice.loadFailed');
        notice.hidden = false;
      }
      goToStart();
    }
  }, true);

  board.addEventListener('click', event => {
    const card = event.target.closest('.memory-card');
    if (card && board.contains(card)) handleCardClick.call(card);
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      if (view === VIEW.START) updateFab();
      updateChallengeControls();
    }
  });
  window.addEventListener('focus', () => {
    if (view === VIEW.START) updateFab();
    updateChallengeControls();
  });

  setView(VIEW.START);
  updateFab();
  scheduleMidnightUpdate();
  manager.showOnly(startModal);
}

if (typeof document !== 'undefined') {
  bootstrapMemoryGame();
}
