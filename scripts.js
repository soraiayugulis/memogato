export const UNFLIP_DELAY_MS = 1500;

export const PHASES = Object.freeze({
  IDLE: 'IDLE',
  ONE_FLIPPED: 'ONE_FLIPPED',
  LOCKED: 'LOCKED',
  COMPLETED: 'COMPLETED'
});

export function createGameState(totalPairs = 6) {
  return {
    phase: PHASES.IDLE,
    hasFlippedCard: false,
    lockBoard: false,
    firstCard: null,
    secondCard: null,
    matchedCards: [],
    matchedPairs: 0,
    attempts: 0,
    roundStartedAt: null,
    lastDurationMs: null,
    totalPairs
  };
}

function now() {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

export function startRound(state, timestamp = now()) {
  state.attempts = 0;
  state.roundStartedAt = timestamp;
  state.lastDurationMs = null;
}

function findCard(cards, cardKey) {
  return cards.find(card => card.key === cardKey);
}

function resetRoundState(state) {
  state.hasFlippedCard = false;
  state.lockBoard = false;
  state.firstCard = null;
  state.secondCard = null;
  state.phase = PHASES.IDLE;
}

export function selectCard(state, cards, cardKey, timestamp = now()) {
  const card = findCard(cards, cardKey);

  if (!card) {
    return { type: 'ignored', reason: 'unknown-card' };
  }

  if (state.phase === PHASES.COMPLETED) {
    return { type: 'ignored', reason: 'completed' };
  }

  if (state.lockBoard) {
    return { type: 'ignored', reason: 'locked' };
  }

  if (state.matchedCards.includes(cardKey)) {
    return { type: 'ignored', reason: 'already-matched' };
  }

  if (state.firstCard === cardKey) {
    return { type: 'ignored', reason: 'same-card' };
  }

  if (!state.hasFlippedCard) {
    state.hasFlippedCard = true;
    state.firstCard = cardKey;
    state.phase = PHASES.ONE_FLIPPED;
    return { type: 'first-card-selected', cardKeys: [cardKey] };
  }

  state.secondCard = cardKey;
  state.attempts += 1;
  state.lockBoard = true;
  state.phase = PHASES.LOCKED;

  const firstCard = findCard(cards, state.firstCard);
  const cardKeys = [state.firstCard, state.secondCard];
  const isMatch = firstCard.pairId === card.pairId;

  if (!isMatch) {
    return { type: 'mismatch', cardKeys };
  }

  cardKeys.forEach(key => {
    if (!state.matchedCards.includes(key)) {
      state.matchedCards.push(key);
    }
  });
  state.matchedPairs += 1;

  const isVictory = state.matchedPairs === state.totalPairs;
  resetRoundState(state);

  if (isVictory) {
    state.phase = PHASES.COMPLETED;
    if (state.roundStartedAt !== null) {
      state.lastDurationMs = timestamp - state.roundStartedAt;
    }
    return { type: 'victory', cardKeys, matchedPairs: state.matchedPairs };
  }

  return { type: 'match', cardKeys, matchedPairs: state.matchedPairs };
}

export function resolveMismatch(state) {
  if (state.phase !== PHASES.LOCKED || !state.firstCard || !state.secondCard) {
    return { type: 'ignored' };
  }

  const cardKeys = [state.firstCard, state.secondCard];
  resetRoundState(state);
  return { type: 'mismatch-resolved', cardKeys };
}

export function restartGameState(state) {
  const freshState = createGameState(state.totalPairs);
  Object.assign(state, freshState);
  return state;
}

export function createShuffleOrders(cardCount, random = Math.random) {
  return Array.from({ length: cardCount }, () => Math.floor(random() * cardCount));
}

export function bootstrapMemoryGame(random = Math.random) {
  const cardElements = Array.from(document.querySelectorAll('.memory-card'));
  const victoryMessage = document.querySelector('.victory-message');
  const restartButton = document.querySelector('#restart-button');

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
        victoryMessage.hidden = false;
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

  function restartGame() {
    victoryMessage.hidden = true;
    cardMetadata.forEach(({ element }) => element.classList.remove('flip'));
    restartGameState(state);
    activateCards();
    shuffleCards();
  }

  activateCards();
  shuffleCards();
  restartButton.addEventListener('click', restartGame);
}

if (typeof document !== 'undefined') {
  bootstrapMemoryGame();
}
