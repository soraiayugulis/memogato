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

export function createShuffleOrders(cardCount, random = Math.random) {
  return Array.from({ length: cardCount }, () => Math.floor(random() * cardCount));
}

export const LEVELS = Object.freeze({
  easy: Object.freeze({ id: 'easy', pairs: 6, rows: 3, columns: 4, priority: 1 }),
  medium: Object.freeze({ id: 'medium', pairs: 9, rows: 6, columns: 3, priority: 2 }),
  hard: Object.freeze({ id: 'hard', pairs: 12, rows: 6, columns: 4, priority: 3 })
});

export const CARD_SETS = Object.freeze({
  black: Object.freeze(['a', 'b', 'c', 'd', 'e', 'f'].map(id => `memogato-black-${id}`)),
  white: Object.freeze(['g', 'h', 'i', 'j', 'k', 'l'].map(id => `memogato-white-${id}`))
});

export const CARD_CATALOG = Object.freeze([...CARD_SETS.black, ...CARD_SETS.white]);

const EASY_COLOR_SETS = Object.freeze([CARD_SETS.black, CARD_SETS.white]);

function shuffledCopy(items, random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function selectLevelImages(levelId, random = Math.random) {
  const level = LEVELS[levelId];
  if (!level) {
    throw new Error(`memogato: unknown level "${levelId}"`);
  }
  if (levelId === 'easy') {
    return [...EASY_COLOR_SETS[random() < 0.5 ? 0 : 1]];
  }
  if (levelId === 'medium') {
    return shuffledCopy(CARD_CATALOG, random).slice(0, level.pairs);
  }
  return [...CARD_CATALOG];
}

export function createDeckFromImages(images, random = Math.random, copies = 2) {
  const pairedCards = images.flatMap(imageId =>
    Array.from({ length: copies }, () => ({ pairId: imageId, imageId }))
  );
  return shuffledCopy(pairedCards, random)
    .map((card, index) => ({ ...card, key: `card-${index}` }));
}

export function createDeck(levelId, random = Math.random) {
  return createDeckFromImages(selectLevelImages(levelId, random), random);
}

export const RANKING_KEY = 'memogato.rankings';
export const RANKING_MAX = 5;

export function computeScore(round) {
  return round.attempts + Math.floor(round.durationMs / 1000);
}

function emptyRankings() {
  return { easy: [], medium: [], hard: [] };
}

export function compareRankings(a, b) {
  return computeScore(a) - computeScore(b)
      || a.attempts - b.attempts;
}

function isValidPayload(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
  return Object.keys(LEVELS)
    .every(level => parsed[level] === undefined || Array.isArray(parsed[level]));
}

function persistRankings(storage, rankings) {
  try {
    storage.setItem(RANKING_KEY, JSON.stringify(rankings));
    return true;
  } catch (error) {
    console.error('memogato: failed to save record', error);
    return false;
  }
}

export function loadRankings(storage) {
  let raw;
  try {
    raw = storage.getItem(RANKING_KEY);
  } catch {
    return emptyRankings();
  }
  if (!raw) return emptyRankings();

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }
  if (!isValidPayload(parsed)) {
    persistRankings(storage, emptyRankings());
    return emptyRankings();
  }

  return Object.fromEntries(
    Object.keys(LEVELS).map(level => [
      level,
      (parsed[level] || [])
        .filter(entry => entry && typeof entry === 'object')
        .sort(compareRankings)
        .slice(0, RANKING_MAX)
    ])
  );
}

export function saveRound(storage, round) {
  const level = round && LEVELS[round.level] ? round.level : null;
  if (!level) return;
  const rankings = loadRankings(storage);
  rankings[level] = [
    ...rankings[level],
    { date: round.date, attempts: round.attempts, durationMs: round.durationMs }
  ].sort(compareRankings).slice(0, RANKING_MAX);
  persistRankings(storage, rankings);
}

export function clearRankings(storage, level) {
  if (!LEVELS[level]) return;
  const rankings = loadRankings(storage);
  rankings[level] = [];
  persistRankings(storage, rankings);
}

export function initialRankingsLevel(rankings) {
  if (rankings.medium.length) return 'medium';
  if (rankings.easy.length) return 'easy';
  if (rankings.hard.length) return 'hard';
  return 'medium';
}

export function formatDuration(durationMs) {
  const totalSeconds = Math.floor(durationMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatDate(isoDate, locale = 'pt-BR') {
  return new Date(isoDate).toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: '2-digit' });
}
