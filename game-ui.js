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
import { createEcoSession } from './challenge-session.js';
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
const ECO_OBSERVE_MS = 1000;
const ECO_RESOLVE_MS = 500;

export function bootstrapMemoryGame(random = Math.random, storage, i18n = createI18n(), { now = () => new Date() } = {}) {
  storage = resolveStorage(storage);
  const { t } = i18n;
  document.documentElement.lang = i18n.locale;
  const achievementProgress = createAchievementProgress({ storage });
  const daily = createDailyChallengeProgress({ storage, now });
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
  let ecoSession = null;
  let ecoDateKey = null;
  let ecoTimers = [];
  let midnightTimer = null;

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

  function clearEcoTimers() {
    ecoTimers.forEach(clearTimeout);
    ecoTimers = [];
  }

  function cancelRound() {
    achievementProgress.cancelRound(achievementRound);
    achievementRound = null;
    roundToken += 1;
    if (mismatchTimer !== null) {
      clearTimeout(mismatchTimer);
      mismatchTimer = null;
    }
    ecoSession?.cancel();
    ecoSession = null;
    ecoDateKey = null;
    clearEcoTimers();
    state = null;
    currentLevel = null;
    cardMetadata = [];
    logicCards = [];
    metadataByKey = new Map();
    metadataByElement = new Map();
    board.replaceChildren();
  }

  function scheduleMidnightUpdate() {
    if (midnightTimer !== null) clearTimeout(midnightTimer);
    const current = now();
    const nextMidnight = new Date(current.getFullYear(), current.getMonth(), current.getDate() + 1);
    midnightTimer = setTimeout(() => {
      midnightTimer = null;
      if (view === VIEW.START) updateFab();
      else scheduleMidnightUpdate();
    }, Math.max(0, nextMidnight - current));
  }

  function updateFab() {
    const available = daily.isAvailable();
    fab.disabled = !available;
    fab.textContent = available ? t('challenge.fab.available') : t('challenge.fab.done');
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
    if (ecoSession) ecoSession.pause();
    else if (state) pauseRound(state);
  }

  function resumeMetrics() {
    if (ecoSession) ecoSession.resume();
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
      if (ecoSession) restartEcoRound();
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
    if (!daily.isAvailable()) {
      updateFab();
      return;
    }
    const dateKey = daily.currentDateKey();
    fab.disabled = true;
    notice.hidden = true;
    prepareEcoRound(dateKey);
  });
  startModal.overlay.querySelector('.modal-panel').appendChild(fab);

  const ecoResultModal = createModal({
    className: 'modal-eco-result',
    title: t('challenge.result.title'),
    actions: [
      { label: 'voltar', primary: true, onClick: () => goToStart() }
    ]
  });
  manager.register(ecoResultModal);

  function renderEcoBoard() {
    board.replaceChildren(...ecoSession.snapshot().order.map(key => metadataByKey.get(key).element));
  }

  async function prepareEcoRound(dateKey) {
    clearEcoTimers();
    clearTimeout(mismatchTimer);
    mismatchTimer = null;
    achievementProgress.cancelRound(achievementRound);
    achievementRound = null;
    const token = ++roundToken;
    setView(VIEW.PREPARING);
    manager.showOnly(null);

    const session = createEcoSession({ config: ECO_CONFIG, random });
    const initial = session.snapshot();
    const cardByKey = new Map(initial.cards.map(card => [card.key, card]));
    const elementByKey = new Map(initial.cards.map(card => [card.key, createCardElement(card, t)]));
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

    board.style.setProperty('--grid-cols', ECO_CONFIG.columns);
    board.style.setProperty('--grid-rows', ECO_CONFIG.rows);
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
    ecoSession = session;
    ecoDateKey = dateKey;
    setView(VIEW.PLAYING);
  }

  function restartEcoRound() {
    clearEcoTimers();
    ecoSession.restart();
    cardMetadata.forEach(({ element }) => {
      element.classList.remove('flip', 'matched', 'eco-swapping');
      element.style.translate = '';
    });
    renderEcoBoard();
    manager.showOnly(null);
    setView(VIEW.PLAYING);
    restartButton.focus();
  }

  function prefersReducedMotion() {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function scheduleEcoSwap(keys) {
    const token = roundToken;
    const [keyA, keyB] = keys;
    ecoTimers.push(setTimeout(() => {
      if (token !== roundToken || !ecoSession) return;
      ecoSession.beginMismatchResolution();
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
      ecoTimers.push(setTimeout(() => {
        if (token !== roundToken || !ecoSession) return;
        ecoSession.completeMismatchResolution();
        if (!prefersReducedMotion()) {
          [elA, elB].forEach(el => { el.style.transition = 'none'; });
          renderEcoBoard();
          [elA, elB].forEach(el => {
            el.style.translate = '';
            el.classList.remove('eco-swapping');
          });
          void board.offsetHeight;
          [elA, elB].forEach(el => { el.style.transition = ''; });
        } else {
          renderEcoBoard();
        }
      }, ECO_RESOLVE_MS));
    }, ECO_OBSERVE_MS));
  }

  function finishEco(result) {
    const { persisted } = daily.complete(ecoDateKey);
    ecoSession = null;
    ecoDateKey = null;
    const stats = document.createElement('p');
    stats.textContent = t('challenge.result.stats', { attempts: result.attempts, duration: formatDuration(result.durationMs) });
    ecoResultModal.body.replaceChildren(stats);
    if (!persisted) {
      const warning = document.createElement('p');
      warning.className = 'eco-result-warning';
      warning.textContent = t('challenge.result.notSaved');
      ecoResultModal.body.appendChild(warning);
    }
    setView('eco-result');
    manager.showOnly(ecoResultModal, ecoResultModal.actionButtons[0]);
  }

  function handleEcoClick(clickedCard) {
    const outcome = ecoSession.select(clickedCard.key);
    if (outcome.type === 'ignored') return;

    clickedCard.element.classList.add('flip');
    if (outcome.type === 'first') return;

    if (outcome.type === 'match' || outcome.type === 'victory') {
      outcome.keys.forEach(key => {
        const element = metadataByKey.get(key).element;
        element.classList.add('matched');
        element.addEventListener('animationend', () => element.classList.remove('matched'), { once: true });
      });
      if (outcome.type === 'victory') finishEco(outcome.result);
      return;
    }

    if (outcome.type === 'mismatch') scheduleEcoSwap(outcome.keys);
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
    if (ecoSession) return handleEcoClick(clickedCard);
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
      if (ecoSession) {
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
    if (!document.hidden && view === VIEW.START) updateFab();
  });
  window.addEventListener('focus', () => {
    if (view === VIEW.START) updateFab();
  });

  setView(VIEW.START);
  updateFab();
  scheduleMidnightUpdate();
  manager.showOnly(startModal);
}

if (typeof document !== 'undefined') {
  bootstrapMemoryGame();
}
