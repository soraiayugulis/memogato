import { LEVELS, CARD_SETS, createDeck, createDeckFromImages } from './scripts.js';

function now() {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

const CHALLENGE_RULES = Object.freeze({
  eco: Object.freeze({
    swapOnMismatch: true,
    createCards: random => createDeck('medium', random)
  }),
  escuridao: Object.freeze({
    swapOnMismatch: false,
    createCards: random => createDeckFromImages(CARD_SETS.black, random)
  })
});

function validateConfig(config) {
  if (!config || typeof config !== 'object') {
    throw new Error('memogato: config do desafio é obrigatória');
  }
  const rule = CHALLENGE_RULES[config.id];
  if (!rule) {
    throw new Error(`memogato: id de desafio desconhecido "${config.id}"`);
  }
  if (config.id === 'eco') {
    const level = LEVELS[config.level];
    if (!level) {
      throw new Error(`memogato: level desconhecido "${config.level}"`);
    }
    if (config.pairCount !== level.pairs) {
      throw new Error(`memogato: pairCount ${config.pairCount} incompatível com level "${config.level}"`);
    }
  } else if (config.pairCount !== CARD_SETS.black.length) {
    throw new Error(`memogato: pairCount ${config.pairCount} incompatível com o desafio "${config.id}"`);
  }
  if (config.rows * config.columns !== config.pairCount * 2) {
    throw new Error(`memogato: grade ${config.rows}x${config.columns} não comporta ${config.pairCount * 2} cartas`);
  }
}

export function createEcoSession(args = {}) {
  return createChallengeSession(args);
}

export function createChallengeSession({ config, random = Math.random } = {}) {
  validateConfig(config);
  const rule = CHALLENGE_RULES[config.id];

  const initialCards = rule.createCards(random);
  const initialOrder = initialCards.map(card => card.key);
  const cardByKey = new Map(initialCards.map(card => [card.key, card]));

  let phase = 'awaiting-selection';
  let openKeys = [];
  let matchedKeys = [];
  let pendingMismatch = null;
  let attempts = 0;
  let result = null;
  let startedAt = null;
  let pausedAt = null;
  let pausedMs = 0;
  let order = [...initialOrder];

  function terminal() {
    return phase === 'completed' || phase === 'cancelled';
  }

  function ignored(reason) {
    return { type: 'ignored', reason };
  }

  function select(key, timestamp = now()) {
    if (terminal()) return ignored('terminal');
    if (phase !== 'awaiting-selection') return ignored('locked');
    if (!cardByKey.has(key)) return ignored('unknown-card');
    if (matchedKeys.includes(key)) return ignored('already-matched');
    if (openKeys.includes(key)) return ignored('same-card');

    if (startedAt === null) startedAt = timestamp;
    openKeys.push(key);

    if (openKeys.length === 1) return { type: 'first', key };

    attempts += 1;
    const [firstKey, secondKey] = openKeys;
    if (cardByKey.get(firstKey).pairId !== cardByKey.get(secondKey).pairId) {
      pendingMismatch = { keys: [firstKey, secondKey] };
      phase = 'observing';
      return { type: 'mismatch', keys: [firstKey, secondKey] };
    }

    openKeys = [];
    matchedKeys = [...matchedKeys, firstKey, secondKey];

    if (matchedKeys.length === initialCards.length) {
      phase = 'completed';
      result = {
        challengeId: config.id,
        ruleVersion: 1,
        status: 'completed',
        attempts,
        durationMs: timestamp - startedAt - pausedMs
      };
      return { type: 'victory', keys: [firstKey, secondKey], result: { ...result } };
    }

    return { type: 'match', keys: [firstKey, secondKey], matchedPairs: matchedKeys.length / 2 };
  }

  function beginMismatchResolution() {
    if (phase !== 'observing' || !pendingMismatch) return ignored('no-pending-mismatch');
    phase = 'resolving';
    return { type: 'mismatch-resolution-started' };
  }

  function completeMismatchResolution() {
    if (phase !== 'resolving' || !pendingMismatch) return ignored('no-pending-mismatch');
    const [firstKey, secondKey] = pendingMismatch.keys;
    if (rule.swapOnMismatch) {
      const next = [...order];
      const firstIndex = next.indexOf(firstKey);
      const secondIndex = next.indexOf(secondKey);
      next[firstIndex] = secondKey;
      next[secondIndex] = firstKey;
      order = next;
    }
    openKeys = [];
    pendingMismatch = null;
    phase = 'awaiting-selection';
    return { type: 'mismatch-resolved', keys: [firstKey, secondKey] };
  }

  function pause(timestamp = now()) {
    if (terminal() || startedAt === null || pausedAt !== null) return;
    pausedAt = timestamp;
  }

  function resume(timestamp = now()) {
    if (pausedAt === null) return;
    pausedMs += timestamp - pausedAt;
    pausedAt = null;
  }

  function restart() {
    if (terminal()) return;
    phase = 'awaiting-selection';
    openKeys = [];
    matchedKeys = [];
    pendingMismatch = null;
    attempts = 0;
    result = null;
    startedAt = null;
    pausedAt = null;
    pausedMs = 0;
    order = [...initialOrder];
  }

  function cancel() {
    if (phase === 'completed') return;
    phase = 'cancelled';
    pendingMismatch = null;
  }

  function snapshot() {
    return {
      phase,
      cards: initialCards.map(card => ({ ...card })),
      order: [...order],
      openKeys: [...openKeys],
      matchedKeys: [...matchedKeys],
      pendingMismatch: pendingMismatch ? { keys: [...pendingMismatch.keys] } : null,
      attempts,
      result: result ? { ...result } : null
    };
  }

  return {
    select,
    beginMismatchResolution,
    completeMismatchResolution,
    pause,
    resume,
    restart,
    cancel,
    snapshot
  };
}
