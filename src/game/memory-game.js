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
    pausedAt: null,
    pausedMs: 0,
    totalPairs
  };
}

function now() {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

export function startRound(state) {
  state.attempts = 0;
  state.roundStartedAt = null;
  state.lastDurationMs = null;
  state.pausedAt = null;
  state.pausedMs = 0;
}

export function pauseRound(state, timestamp = now()) {
  if (state.roundStartedAt === null || state.pausedAt !== null || state.phase === PHASES.COMPLETED) return;
  state.pausedAt = timestamp;
}

export function resumeRound(state, timestamp = now()) {
  if (state.pausedAt === null) return;
  state.pausedMs += timestamp - state.pausedAt;
  state.pausedAt = null;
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
    if (state.roundStartedAt === null) state.roundStartedAt = timestamp;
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
      state.lastDurationMs = timestamp - state.roundStartedAt - state.pausedMs;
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
