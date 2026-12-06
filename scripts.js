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

export const RANKING_KEY = 'memogato.rankings';
export const RANKING_MAX = 5;

export function computeScore(round) {
  return round.attempts + Math.floor(round.durationMs / 1000);
}

export function loadRankings(storage) {
  try {
    const raw = storage.getItem(RANKING_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRound(storage, round) {
  const rankings = [...loadRankings(storage), round];
  rankings.sort((a, b) => computeScore(a) - computeScore(b) || a.attempts - b.attempts);
  try {
    storage.setItem(RANKING_KEY, JSON.stringify(rankings.slice(0, RANKING_MAX)));
  } catch (error) {
    console.error('memogato: falha ao salvar recorde', error);
  }
}

export function clearRankings(storage) {
  try {
    storage.removeItem(RANKING_KEY);
  } catch (error) {
    console.error('memogato: falha ao limpar recordes', error);
  }
}

export function formatDuration(durationMs) {
  const totalSeconds = Math.floor(durationMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatDate(isoDate) {
  const date = new Date(isoDate);
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = String(date.getFullYear()).slice(-2);
  return `${day}/${month}/${year}`;
}
