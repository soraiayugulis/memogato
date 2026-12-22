import { LEVELS, CARD_SETS, CARD_CATALOG, createDeck, createDeckFromImages } from './scripts.js';

function now() {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function shuffled(items, random) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

const CHALLENGE_RULES = Object.freeze({
  eco: Object.freeze({
    swapOnMismatch: true,
    createCards: random => createDeck('medium', random)
  }),
  escuridao: Object.freeze({
    swapOnMismatch: false,
    createCards: random => createDeckFromImages(CARD_SETS.black, random)
  }),
  sequence: Object.freeze({
    swapOnMismatch: false,
    reshuffleOnRestart: true,
    createCards: random => createDeck('medium', random)
  }),
  triplet: Object.freeze({
    groupSize: 3,
    swapOnMismatch: false,
    reshuffleOnRestart: true,
    createCards: random => createDeckFromImages(shuffled(CARD_CATALOG, random).slice(0, 6), random, 3)
  })
});

function validateConfig(config) {
  if (!config || typeof config !== 'object') {
    throw new Error('memogato: challenge config is required');
  }
  const rule = CHALLENGE_RULES[config.id];
  if (!rule) {
    throw new Error(`memogato: unknown challenge id "${config.id}"`);
  }
  const groupSize = rule.groupSize ?? 2;
  if (config.id === 'sequence') {
    if (config.pairCount !== 9 || config.rows !== 6 || config.columns !== 3) {
      throw new Error('memogato: sequence requires nine pairs on a 6x3 grid');
    }
  } else if (config.id === 'eco') {
    const level = LEVELS[config.level];
    if (!level) {
      throw new Error(`memogato: unknown level "${config.level}"`);
    }
    if (config.pairCount !== level.pairs) {
      throw new Error(`memogato: pairCount ${config.pairCount} incompatible with level "${config.level}"`);
    }
  } else if (config.id === 'triplet') {
    if (config.groupCount !== 6 || config.rows !== 6 || config.columns !== 3) {
      throw new Error('memogato: triplet requires six groups on a 6x3 grid');
    }
  } else if (config.pairCount !== CARD_SETS.black.length) {
    throw new Error(`memogato: pairCount ${config.pairCount} incompatible with challenge "${config.id}"`);
  }
  const expectedCards = config.id === 'triplet' ? config.groupCount * groupSize : config.pairCount * 2;
  if (config.rows * config.columns !== expectedCards) {
    throw new Error(`memogato: grid ${config.rows}x${config.columns} does not fit ${expectedCards} cards`);
  }
}

export function createEcoSession(args = {}) {
  return createChallengeSession(args);
}

export function createChallengeSession({ config, random = Math.random } = {}) {
  validateConfig(config);
  const rule = CHALLENGE_RULES[config.id];
  const isSequence = config.id === 'sequence';
  const groupSize = rule.groupSize ?? 2;
  const initialCards = rule.createCards(random);
  const initialOrder = initialCards.map(card => card.key);
  const cardByKey = new Map(initialCards.map(card => [card.key, card]));
  const targetIds = isSequence ? shuffled([...new Set(initialCards.map(card => card.pairId))], random).slice(0, 3) : [];

  let targets = targetIds.map(pairId => ({ pairId, status: 'pending' }));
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

  function metrics(timestamp) {
    const violations = targets.filter(target => target.status === 'violated').length;
    const penaltyMs = violations * 20000;
    const durationMs = result?.durationMs ?? (startedAt === null ? 0 : Math.max(0, (pausedAt ?? timestamp) - startedAt - pausedMs));
    return { violations, penaltyMs, durationMs, totalMs: durationMs + penaltyMs };
  }

  function select(key, timestamp = now()) {
    if (terminal()) return ignored('terminal');
    if (phase !== 'awaiting-selection' || pausedAt !== null) return ignored('locked');
    if (!cardByKey.has(key)) return ignored('unknown-card');
    if (matchedKeys.includes(key)) return ignored('already-matched');
    if (openKeys.includes(key)) return ignored('same-card');

    if (startedAt === null) startedAt = timestamp;
    openKeys.push(key);

    if (openKeys.length < groupSize) return { type: 'first', key };

    attempts += 1;
    const keys = [...openKeys];
    const pairId = cardByKey.get(keys[0]).pairId;
    if (!keys.every(k => cardByKey.get(k).pairId === pairId)) {
      pendingMismatch = { keys };
      phase = 'observing';
      return { type: 'mismatch', keys };
    }

    openKeys = [];
    matchedKeys = [...matchedKeys, ...keys];
    const target = targets.find(item => item.pairId === pairId && item.status === 'pending');
    if (target) target.status = target === targets.find(item => item.status === 'pending') ? 'fulfilled' : 'violated';

    const progress = groupSize === 2
      ? { matchedPairs: matchedKeys.length / 2 }
      : { groupSize, matchedGroups: matchedKeys.length / groupSize, totalGroups: initialCards.length / groupSize };

    if (matchedKeys.length === initialCards.length) {
      const timing = metrics(timestamp);
      phase = 'completed';
      result = {
        challengeId: config.id,
        ruleVersion: 1,
        status: timing.violations ? 'failed' : 'completed',
        attempts,
        durationMs: timing.durationMs,
        ...(isSequence ? timing : {})
      };
      return { type: timing.violations ? 'failure' : 'victory', keys, result: { ...result }, ...progress };
    }

    return { type: 'match', keys, ...progress };
  }

  function beginMismatchResolution() {
    if (phase !== 'observing' || !pendingMismatch) return ignored('no-pending-mismatch');
    phase = 'resolving';
    return { type: 'mismatch-resolution-started' };
  }

  function completeMismatchResolution() {
    if (phase !== 'resolving' || !pendingMismatch) return ignored('no-pending-mismatch');
    const keys = pendingMismatch.keys;
    if (rule.swapOnMismatch) {
      const next = [...order];
      const firstIndex = next.indexOf(keys[0]);
      const secondIndex = next.indexOf(keys[1]);
      next[firstIndex] = keys[1];
      next[secondIndex] = keys[0];
      order = next;
    }
    openKeys = [];
    pendingMismatch = null;
    phase = 'awaiting-selection';
    return { type: 'mismatch-resolved', keys };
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
    targets = targetIds.map(pairId => ({ pairId, status: 'pending' }));
    if (rule.reshuffleOnRestart) {
      const next = shuffled(order, random);
      if (next.every((key, index) => key === order[index])) [next[0], next[1]] = [next[1], next[0]];
      order = next;
    } else order = [...initialOrder];
  }

  function cancel() {
    if (phase === 'completed') return;
    phase = 'cancelled';
    pendingMismatch = null;
  }

  function snapshot(timestamp = now()) {
    return {
      phase,
      cards: initialCards.map(card => ({ ...card })),
      order: [...order],
      openKeys: [...openKeys],
      matchedKeys: [...matchedKeys],
      pendingMismatch: pendingMismatch ? { keys: [...pendingMismatch.keys] } : null,
      attempts,
      result: result ? { ...result } : null,
      ...(groupSize !== 2 ? {
        groupSize,
        matchedGroups: matchedKeys.length / groupSize,
        totalGroups: initialCards.length / groupSize
      } : {}),
      ...(isSequence ? {
        targets: targets.map(target => ({ ...target })),
        nextTargetId: targets.find(target => target.status === 'pending')?.pairId ?? null,
        ...metrics(timestamp)
      } : {})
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
