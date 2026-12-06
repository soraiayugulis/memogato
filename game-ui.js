import {
  UNFLIP_DELAY_MS,
  createGameState,
  selectCard,
  resolveMismatch,
  restartGameState,
  createShuffleOrders,
  startRound,
  saveRound,
  loadRankings,
  clearRankings,
  formatDuration,
  formatDate
} from './scripts.js';

function createModal({ className, title, actions }) {
  const overlay = document.createElement('section');
  overlay.className = `modal-overlay ${className}`;
  overlay.hidden = true;

  const panel = document.createElement('div');
  panel.className = 'modal-panel';

  const titleElement = document.createElement('p');
  titleElement.className = 'modal-title';
  titleElement.textContent = title;
  panel.appendChild(titleElement);

  const body = document.createElement('div');
  body.className = 'modal-body';
  panel.appendChild(body);

  const actionsElement = document.createElement('div');
  actionsElement.className = 'modal-actions';
  actions.forEach(({ label, primary, onClick }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = primary ? 'modal-button modal-button--primary' : 'modal-button';
    button.textContent = label;
    button.addEventListener('click', onClick);
    actionsElement.appendChild(button);
  });
  panel.appendChild(actionsElement);

  overlay.appendChild(panel);
  document.body.appendChild(overlay);

  return {
    overlay,
    body,
    show: () => { overlay.hidden = false; },
    hide: () => { overlay.hidden = true; }
  };
}

export function bootstrapMemoryGame(random = Math.random, storage = globalThis.localStorage) {
  const cardElements = Array.from(document.querySelectorAll('.memory-card'));

  const cardMetadata = cardElements.map((element, index) => ({
    element,
    key: String(index),
    pairId: element.dataset.framework
  }));
  const logicCards = cardMetadata.map(({ key, pairId }) => ({ key, pairId }));
  const metadataByKey = new Map(cardMetadata.map(card => [card.key, card]));
  const metadataByElement = new Map(cardMetadata.map(card => [card.element, card]));
  const state = createGameState(logicCards.length / 2);

  function shuffleCards() {
    const orders = createShuffleOrders(cardMetadata.length, random);
    orders.forEach((order, index) => {
      cardMetadata[index].element.style.order = order;
    });
  }

  function activateCards() {
    cardMetadata.forEach(({ element }) => {
      element.addEventListener('click', handleCardClick);
    });
  }

  function resetBoard() {
    cardMetadata.forEach(({ element }) => element.classList.remove('flip'));
    restartGameState(state);
    activateCards();
    shuffleCards();
  }

  function renderRankings() {
    const rankings = loadRankings(storage);
    recordsModal.body.textContent = '';

    if (rankings.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'records-empty';
      empty.textContent = 'nenhum recorde ainda';
      recordsModal.body.appendChild(empty);
      return;
    }

    const list = document.createElement('ol');
    list.className = 'records-list';
    rankings.forEach(round => {
      const item = document.createElement('li');
      item.textContent = `${formatDate(round.date)} · ${round.attempts} viradas · ${formatDuration(round.durationMs)}`;
      list.appendChild(item);
    });
    recordsModal.body.appendChild(list);
  }

  const startModal = createModal({
    className: 'modal-start',
    title: 'vamos jogar!',
    actions: [
      {
        label: 'começar',
        primary: true,
        onClick: () => {
          startModal.hide();
          startRound(state);
        }
      },
      {
        label: 'meus recordes',
        primary: false,
        onClick: () => {
          startModal.hide();
          renderRankings();
          recordsModal.show();
        }
      }
    ]
  });

  const recordsModal = createModal({
    className: 'modal-records',
    title: 'meus recordes',
    actions: [
      {
        label: 'limpar',
        primary: false,
        onClick: () => {
          clearRankings(storage);
          renderRankings();
        }
      },
      {
        label: 'voltar',
        primary: true,
        onClick: () => {
          recordsModal.hide();
          startModal.show();
        }
      }
    ]
  });

  const victoryModal = createModal({
    className: 'modal-victory',
    title: 'muito bem!',
    actions: [
      {
        label: 'mais uma vez!',
        primary: true,
        onClick: () => {
          victoryModal.hide();
          resetBoard();
          startRound(state);
        }
      },
      {
        label: 'voltar',
        primary: false,
        onClick: () => {
          victoryModal.hide();
          resetBoard();
          startModal.show();
        }
      }
    ]
  });

  function handleCardClick() {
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
        saveRound(storage, {
          date: new Date().toISOString(),
          attempts: state.attempts,
          durationMs: state.lastDurationMs
        });
        victoryModal.show();
      }
      return;
    }

    if (outcome.type === 'mismatch') {
      setTimeout(() => {
        outcome.cardKeys.forEach(key => {
          metadataByKey.get(key).element.classList.remove('flip');
        });
        resolveMismatch(state);
      }, UNFLIP_DELAY_MS);
    }
  }

  activateCards();
  shuffleCards();
  startModal.show();
}

if (typeof document !== 'undefined') {
  bootstrapMemoryGame();
}
