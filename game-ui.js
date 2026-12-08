import {
  UNFLIP_DELAY_MS,
  LEVELS,
  createGameState,
  createDeck,
  selectCard,
  resolveMismatch,
  startRound,
  saveRound,
  loadRankings,
  clearRankings,
  initialRankingsLevel,
  formatDuration,
  formatDate
} from './scripts.js';
import { createLevelTabs } from './level-tabs.js';
import { ACHIEVEMENTS } from './achievements.js';
import { createAchievementProgress } from './achievement-progress.js';
import { createAchievementCard } from './achievement-card.js';

let modalId = 0;

function createModal({ className, title, actions, actionsRow, onEscape }) {
  const overlay = document.createElement('section');
  overlay.className = `modal-overlay ${className}`;
  overlay.hidden = true;

  const panel = document.createElement('div');
  panel.className = 'modal-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');

  const titleElement = document.createElement('p');
  titleElement.className = 'modal-title';
  titleElement.id = `memogato-modal-title-${++modalId}`;
  titleElement.tabIndex = -1;
  titleElement.textContent = title;
  panel.setAttribute('aria-labelledby', titleElement.id);
  panel.appendChild(titleElement);

  const body = document.createElement('div');
  body.className = 'modal-body';
  panel.appendChild(body);

  if (actionsRow) {
    const row = document.createElement('div');
    row.className = 'modal-actions-row';
    actionsRow.forEach(({ label, className: actionClass, onClick }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `modal-button ${actionClass || ''}`.trim();
      button.textContent = label;
      button.addEventListener('click', onClick);
      row.appendChild(button);
    });
    panel.appendChild(row);
  }

  const actionsElement = document.createElement('div');
  actionsElement.className = 'modal-actions';
  const actionButtons = actions.map(({ label, primary, onClick }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = primary ? 'modal-button modal-button--primary' : 'modal-button';
    button.textContent = label;
    button.addEventListener('click', onClick);
    actionsElement.appendChild(button);
    return button;
  });
  panel.appendChild(actionsElement);

  overlay.appendChild(panel);
  document.body.appendChild(overlay);

  return {
    overlay,
    body,
    actionButtons,
    titleElement,
    onEscape
  };
}

function createCardElement(card) {
  const element = document.createElement('div');
  element.className = 'memory-card';
  element.dataset.framework = card.pairId;

  const front = document.createElement('img');
  front.className = 'front-face';
  front.src = `img/${card.imageId}.jpeg`;
  front.alt = `Memogato ${card.imageId.replace('memogato-', '').toUpperCase()}`;

  const back = document.createElement('img');
  back.className = 'back-face';
  back.src = 'img/memogato-back.jpeg';
  back.alt = 'Verso da carta';

  element.append(front, back);
  return element;
}

function waitForImage(image) {
  if (image.complete) {
    return image.naturalWidth > 0 ? Promise.resolve() : Promise.reject(new Error(image.src));
  }
  return new Promise((resolve, reject) => {
    image.addEventListener('load', resolve, { once: true });
    image.addEventListener('error', () => reject(new Error(image.src)), { once: true });
  });
}

function resolveStorage(storage) {
  if (storage !== undefined) return storage;
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

function appendProgressWarning(parent, status) {
  const messages = {
    'pending-write': 'não foi possível salvar seu progresso. ele permanece disponível nesta sessão.',
    temporary: 'não foi possível carregar seu progresso salvo. nesta sessão, novas conquistas não serão salvas.'
  };
  if (!messages[status]) return;
  const warning = document.createElement('p');
  warning.className = 'achievement-warning';
  warning.textContent = messages[status];
  parent.appendChild(warning);
}

export function bootstrapMemoryGame(random = Math.random, storage) {
  storage = resolveStorage(storage);
  const achievementProgress = createAchievementProgress({ storage });
  let achievementRound = null;
  const board = document.querySelector('.memory-game');

  const VIEW = { START: 'start', LEVEL: 'level', PREPARING: 'preparing', PLAYING: 'playing', RECORDS: 'records', ACHIEVEMENTS: 'achievements', VICTORY: 'victory' };
  let view = VIEW.START;
  let state = null;
  let currentLevel = null;
  let cardMetadata = [];
  let logicCards = [];
  let metadataByKey = new Map();
  let metadataByElement = new Map();
  let mismatchTimer = null;
  let roundToken = 0;

  const modals = [];
  let activeModal = null;
  const backgroundState = new Map();

  function showOnly(modal, focusTarget) {
    const focused = document.activeElement;
    activeModal = modal;
    modals.forEach(m => { m.overlay.hidden = m !== modal; });
    if (modal) {
      for (const element of document.body.children) {
        if (modals.some(m => m.overlay === element)) continue;
        if (!backgroundState.has(element)) backgroundState.set(element, element.inert);
        element.inert = true;
      }
      const target = focusTarget && modal.overlay.contains(focusTarget)
        && !focusTarget.disabled && focusTarget.getClientRects().length ? focusTarget : modal.titleElement;
      target.focus();
    } else {
      backgroundState.forEach((inert, element) => { element.inert = inert; });
      backgroundState.clear();
      if (focused.closest('.modal-overlay')) focused.blur();
    }
  }

  document.addEventListener('focusin', event => {
    if (activeModal && !activeModal.overlay.contains(event.target)) activeModal.titleElement.focus();
  });

  document.addEventListener('keydown', event => {
    if (!activeModal) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      activeModal.onEscape?.();
    } else if (event.key === 'Tab' && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      const controls = [...activeModal.overlay.querySelectorAll('button, a[href], input, select, textarea, [tabindex]')]
        .filter(element => element.tabIndex >= 0 && !element.matches(':disabled')
          && !element.closest('[hidden], [inert]') && element.getClientRects().length
          && getComputedStyle(element).visibility === 'visible');
      const index = controls.indexOf(document.activeElement);
      const next = event.shiftKey ? (index <= 0 ? controls.length - 1 : index - 1) : (index + 1) % controls.length;
      (controls[next] || activeModal.titleElement).focus();
    }
  });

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
    view = VIEW.START;
    showOnly(startModal, focusTarget);
  }

  function openLevelSelection() {
    cancelRound();
    view = VIEW.LEVEL;
    showOnly(levelModal);
  }

  async function prepareRound(levelId) {
    achievementProgress.cancelRound(achievementRound);
    achievementRound = null;
    const token = ++roundToken;
    view = VIEW.PREPARING;
    showOnly(null);

    const level = LEVELS[levelId];
    const deck = createDeck(levelId, random);
    const elements = deck.map(createCardElement);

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
    view = VIEW.PLAYING;
    startRound(state);
    achievementRound = achievementProgress.beginRound(levelId);
  }

  let recordsLevel = 'medium';
  let recordsPanelEl = null;
  let recordsTabsEl = null;
  let recordsRankings = null;
  let clearConfirmationOpen = false;

  function renderLevelPanel(panel, levelId, rounds) {
    panel.textContent = '';
    panel.setAttribute('aria-labelledby', `records-tab-${levelId}`);

    if (rounds.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'records-empty';
      empty.textContent = `nenhum recorde no ${LEVELS[levelId].label} ainda. vamos jogar?`;
      panel.appendChild(empty);
      return;
    }

    const list = document.createElement('table');
    list.className = 'records-list';

    const head = document.createElement('thead');
    const headRow = document.createElement('tr');
    ['', 'data', 'tentativas', 'tempo'].forEach(text => {
      const cell = document.createElement('th');
      cell.textContent = text;
      headRow.appendChild(cell);
    });
    head.appendChild(headRow);
    list.appendChild(head);

    const tableBody = document.createElement('tbody');
    rounds.forEach((round, index) => {
      const row = document.createElement('tr');
      if (index === 0) row.classList.add('records-top');

      const position = document.createElement('td');
      if (index === 0) {
        const crown = document.createElement('img');
        crown.className = 'records-crown';
        crown.src = 'img/memogato-crown.png';
        crown.alt = 'primeiro lugar';
        position.appendChild(crown);
      } else {
        position.textContent = `${index + 1}º`;
      }
      row.appendChild(position);

      [
        formatDate(round.date),
        `${round.attempts}`,
        formatDuration(round.durationMs)
      ].forEach(text => {
        const cell = document.createElement('td');
        cell.textContent = text;
        row.appendChild(cell);
      });
      tableBody.appendChild(row);
    });
    list.appendChild(tableBody);
    panel.appendChild(list);
  }

  function renderRankings() {
    clearConfirmationOpen = false;
    recordsModal.overlay.querySelector('.modal-actions').hidden = false;
    const rankings = loadRankings(storage);
    recordsRankings = rankings;
    recordsModal.body.textContent = '';

    const panel = document.createElement('div');
    panel.className = 'records-panel';
    panel.id = 'records-panel';
    panel.setAttribute('role', 'tabpanel');
    recordsPanelEl = panel;

    const tabs = createLevelTabs({
      levels: [
        { id: 'easy', label: 'fácil' },
        { id: 'medium', label: 'médio' },
        { id: 'hard', label: 'difícil' }
      ],
      selected: initialRankingsLevel(rankings),
      onChange: levelId => {
        recordsLevel = levelId;
        renderLevelPanel(panel, levelId, recordsRankings[levelId]);
        clearRecordsButton.disabled = recordsRankings[levelId].length === 0;
      }
    });

    recordsTabsEl = tabs.element;
    recordsModal.body.append(tabs.element, panel);
  }

  function showClearConfirmation() {
    clearConfirmationOpen = true;
    const { body } = recordsModal;
    body.textContent = '';
    recordsModal.overlay.querySelector('.modal-actions').hidden = true;

    const message = document.createElement('p');
    message.className = 'records-confirm';
    message.textContent = `apagar os recordes do ${LEVELS[recordsLevel].label}?`;

    const confirmActions = document.createElement('div');
    confirmActions.className = 'modal-actions';

    const cancelButton = document.createElement('button');
    cancelButton.type = 'button';
    cancelButton.className = 'modal-button modal-button--primary';
    cancelButton.textContent = 'cancelar';
    cancelButton.addEventListener('click', () => closeClearConfirmation(false));

    const eraseButton = document.createElement('button');
    eraseButton.type = 'button';
    eraseButton.className = 'modal-button';
    eraseButton.textContent = 'apagar';
    eraseButton.addEventListener('click', () => closeClearConfirmation(true));

    confirmActions.append(cancelButton, eraseButton);
    body.append(message, confirmActions);
    cancelButton.focus();
  }

  function closeClearConfirmation(confirmed) {
    clearConfirmationOpen = false;
    const { body } = recordsModal;
    if (confirmed) {
      clearRankings(storage, recordsLevel);
      recordsRankings[recordsLevel] = [];
      renderLevelPanel(recordsPanelEl, recordsLevel, []);
      clearRecordsButton.disabled = true;
    }
    body.textContent = '';
    body.append(recordsTabsEl, recordsPanelEl);
    recordsModal.overlay.querySelector('.modal-actions').hidden = false;
    const focusTarget = clearRecordsButton.disabled
      ? recordsTabsEl.querySelector('[aria-selected="true"]') : clearRecordsButton;
    focusTarget.focus();
  }

  function renderAchievements() {
    const { snapshot, persistenceStatus } = achievementProgress.getSnapshot();
    const counter = document.createElement('p');
    counter.className = 'achievement-counter';
    counter.textContent = `${Object.keys(snapshot.unlockedAt).length} de ${ACHIEVEMENTS.length}`;
    const list = document.createElement('ul');
    list.className = 'achievement-list';
    for (const achievement of ACHIEVEMENTS) {
      const model = Object.hasOwn(snapshot.unlockedAt, achievement.id)
        ? { unlocked: true, name: achievement.name, description: achievement.description }
        : { unlocked: false };
      list.appendChild(createAchievementCard(model));
    }
    const note = document.createElement('p');
    note.className = 'achievement-note';
    note.textContent = 'o progresso conta a partir da chegada das conquistas. dados anteriores não entram na contagem.';
    achievementsModal.body.replaceChildren(counter, list, note);
    appendProgressWarning(achievementsModal.body, persistenceStatus);
  }

  function renderVictory({ newlyUnlocked, persistenceStatus }) {
    const { body, titleElement } = victoryModal;
    body.replaceChildren();
    titleElement.removeAttribute('aria-describedby');
    if (newlyUnlocked.length) {
      const announcement = document.createElement('div');
      announcement.className = 'achievement-announcement';
      const crown = document.createElement('img');
      crown.className = 'achievement-crown';
      crown.src = 'img/memogato-crown.png';
      crown.alt = '';
      const names = ACHIEVEMENTS.filter(achievement => newlyUnlocked.includes(achievement.id))
        .map(achievement => achievement.name);
      const message = document.createElement('p');
      message.textContent = names.length === 1 ? `nova conquista: ${names[0]}` : `${names.length} novas conquistas!`;
      announcement.append(crown, message);
      if (names.length > 1) {
        const list = document.createElement('ul');
        for (const name of names) {
          const item = document.createElement('li');
          item.textContent = name;
          list.appendChild(item);
        }
        announcement.appendChild(list);
      }
      body.appendChild(announcement);
    }
    appendProgressWarning(body, persistenceStatus);
    body.id = 'memogato-victory-details';
    if (body.childElementCount) titleElement.setAttribute('aria-describedby', body.id);
  }

  const startModal = createModal({
    className: 'modal-start',
    title: 'vamos jogar!',
    actions: [
      { label: 'começar', primary: true, onClick: openLevelSelection },
      {
        label: 'meus recordes',
        primary: false,
        onClick: () => {
          renderRankings();
          view = VIEW.RECORDS;
          showOnly(recordsModal);
        }
      },
      {
        label: 'minhas conquistas',
        primary: false,
        onClick: () => {
          renderAchievements();
          view = VIEW.ACHIEVEMENTS;
          showOnly(achievementsModal);
        }
      }
    ]
  });
  modals.push(startModal);

  const levelModal = createModal({
    className: 'modal-level',
    title: 'vamos jogar!',
    onEscape: () => goToStart(),
    actionsRow: [
      { label: 'fácil!', className: 'modal-button--easy', onClick: () => prepareRound('easy') },
      { label: 'médio!', className: 'modal-button--medium', onClick: () => prepareRound('medium') },
      { label: 'difícil!', className: 'modal-button--hard', onClick: () => prepareRound('hard') }
    ],
    actions: [
      { label: 'voltar', primary: true, onClick: () => goToStart() }
    ]
  });
  modals.push(levelModal);

  const recordsModal = createModal({
    className: 'modal-records',
    title: 'meus recordes',
    onEscape: () => {
      if (clearConfirmationOpen) closeClearConfirmation(false);
      else goToStart(startModal.actionButtons[1]);
    },
    actions: [
      {
        label: 'limpar este nível',
        primary: false,
        onClick: showClearConfirmation
      },
      { label: 'voltar', primary: true, onClick: () => goToStart(startModal.actionButtons[1]) }
    ]
  });
  modals.push(recordsModal);
  const clearRecordsButton = recordsModal.actionButtons[0];

  const achievementsModal = createModal({
    className: 'modal-achievements',
    title: 'minhas conquistas',
    onEscape: () => goToStart(startModal.actionButtons[2]),
    actions: [
      { label: 'voltar', primary: true, onClick: () => goToStart(startModal.actionButtons[2]) }
    ]
  });
  modals.push(achievementsModal);

  const victoryModal = createModal({
    className: 'modal-victory',
    title: 'muito bem!',
    onEscape: () => goToStart(),
    actions: [
      { label: 'mais uma vez!', primary: true, onClick: openLevelSelection },
      { label: 'voltar', primary: false, onClick: () => goToStart() }
    ]
  });
  modals.push(victoryModal);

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
        metadataByKey.get(key).element.removeEventListener('click', handleCardClick);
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
        renderVictory(progressResult);
        view = VIEW.VICTORY;
        showOnly(victoryModal);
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

  view = VIEW.START;
  showOnly(startModal);
}

if (typeof document !== 'undefined') {
  bootstrapMemoryGame();
}
