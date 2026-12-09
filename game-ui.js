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
  saveRound
} from './scripts.js';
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

export function bootstrapMemoryGame(random = Math.random, storage, i18n = createI18n()) {
  storage = resolveStorage(storage);
  const { t } = i18n;
  document.documentElement.lang = i18n.locale;
  const achievementProgress = createAchievementProgress({ storage });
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

  function cancelRound() {
    achievementProgress.cancelRound(achievementRound);
    achievementRound = null;
    roundToken += 1;
    if (mismatchTimer !== null) {
      clearTimeout(mismatchTimer);
      mismatchTimer = null;
    }
    state = null;
    currentLevel = null;
    cardMetadata = [];
    logicCards = [];
    metadataByKey = new Map();
    metadataByElement = new Map();
    board.replaceChildren();
  }

  function goToStart(focusTarget = startModal.actionButtons[0]) {
    cancelRound();
    setView(VIEW.START);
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
    pauseRound(state);
    manager.showOnly(confirmModal, confirmModal.actionButtons[1]);
  }

  function closeConfirmation() {
    if (view !== VIEW.CONFIRMING) return;
    pendingConfirm = null;
    manager.showOnly(null);
    setView(VIEW.PLAYING);
    resumeRound(state);
    confirmationOrigin.focus();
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
    onConfirm: () => prepareRound(currentLevel, { focusTarget: restartButton }), origin: restartButton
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
    if (view !== VIEW.PLAYING || !state) return;
    const clickedCard = metadataByElement.get(this);
    if (!clickedCard) return;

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
      goToStart();
    }
  }, true);

  board.addEventListener('click', event => {
    const card = event.target.closest('.memory-card');
    if (card && board.contains(card)) handleCardClick.call(card);
  });

  setView(VIEW.START);
  manager.showOnly(startModal);
}

if (typeof document !== 'undefined') {
  bootstrapMemoryGame();
}
