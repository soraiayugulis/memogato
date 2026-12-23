import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, CARD_CATALOG } from '../src/game/levels.js';
import { selectLevelImages, createDeck } from '../src/game/deck.js';
import { createGameState, startRound, selectCard } from '../src/game/memory-game.js';

function seededRandom(seed) {
  let state = seed;
  return () => {
    state |= 0; state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function countBy(cards, key) {
  const counts = new Map();
  cards.forEach(card => counts.set(card[key], (counts.get(card[key]) || 0) + 1));
  return counts;
}

const BLACK_SET = ['memogato-black-a', 'memogato-black-b', 'memogato-black-c', 'memogato-black-d', 'memogato-black-e', 'memogato-black-f'];
const WHITE_SET = ['memogato-white-g', 'memogato-white-h', 'memogato-white-i', 'memogato-white-j', 'memogato-white-k', 'memogato-white-l'];

describe('level configuration', () => {
  test('LV-prep: easy, medium and hard levels with pairs, rows and columns', () => {
    assert.deepEqual(
      { pairs: LEVELS.easy.pairs, rows: LEVELS.easy.rows, columns: LEVELS.easy.columns },
      { pairs: 6, rows: 3, columns: 4 }
    );
    assert.deepEqual(
      { pairs: LEVELS.medium.pairs, rows: LEVELS.medium.rows, columns: LEVELS.medium.columns },
      { pairs: 9, rows: 6, columns: 3 }
    );
    assert.deepEqual(
      { pairs: LEVELS.hard.pairs, rows: LEVELS.hard.rows, columns: LEVELS.hard.columns },
      { pairs: 12, rows: 6, columns: 4 }
    );
  });

  test('catalog contains exactly the 12 images black a–f and white g–l', () => {
    assert.equal(CARD_CATALOG.length, 12);
    assert.deepEqual([...CARD_CATALOG], [...BLACK_SET, ...WHITE_SET]);
  });
});

describe('image selection per level', () => {
  test('LV-07: easy draws the black set when random < 0.5', () => {
    const images = selectLevelImages('easy', () => 0.1);
    assert.deepEqual(new Set(images), new Set(BLACK_SET));
  });

  test('LV-07: easy draws the white set when random >= 0.5', () => {
    const images = selectLevelImages('easy', () => 0.9);
    assert.deepEqual(new Set(images), new Set(WHITE_SET));
  });

  test('LV-07: easy never mixes black and white and color repetition is valid', () => {
    const random = seededRandom(7);
    for (let round = 0; round < 10; round += 1) {
      const images = selectLevelImages('easy', random);
      const set = new Set(images);
      const isBlack = BLACK_SET.every(id => set.has(id));
      const isWhite = WHITE_SET.every(id => set.has(id));
      assert.ok(isBlack !== isWhite, `round ${round} mixed colors or lost images`);
      assert.equal(images.length, 6);
    }
  });

  test('LV-08: medium selects nine distinct identities among the 12 without replacement', () => {
    const images = selectLevelImages('medium', seededRandom(99));
    assert.equal(images.length, 9);
    assert.equal(new Set(images).size, 9);
    images.forEach(id => assert.ok(CARD_CATALOG.includes(id)));
  });

  test('LV-08: medium leaves exactly three images out of the round', () => {
    const images = new Set(selectLevelImages('medium', seededRandom(1234)));
    const absent = CARD_CATALOG.filter(id => !images.has(id));
    assert.equal(absent.length, 3);
  });

  test('LV-08: distinct pseudo-random sequences can produce different subsets', () => {
    const a = new Set(selectLevelImages('medium', seededRandom(1)));
    const b = new Set(selectLevelImages('medium', seededRandom(2)));
    const c = new Set(selectLevelImages('medium', seededRandom(3)));
    const signatures = new Set([a, b, c].map(set => [...set].sort().join(',')));
    assert.ok(signatures.size > 1, 'seleções deveriam variar com a fonte aleatória');
  });

  test('LV-09: hard uses all 12 images', () => {
    const images = selectLevelImages('hard', seededRandom(5));
    assert.equal(images.length, 12);
    assert.deepEqual(new Set(images), new Set(CARD_CATALOG));
  });

  test('selection does not mutate the global catalog', () => {
    const before = [...CARD_CATALOG];
    selectLevelImages('medium', seededRandom(11));
    selectLevelImages('easy', seededRandom(11));
    selectLevelImages('hard', seededRandom(11));
    assert.deepEqual([...CARD_CATALOG], before);
  });

  test('unknown level throws an error', () => {
    assert.throws(() => selectLevelImages('expert', () => 0));
  });
});

describe('deck composition', () => {
  test('LV-10: easy generates 12 cards, six pairs, each image twice, unique keys', () => {
    const deck = createDeck('easy', seededRandom(21));
    assert.equal(deck.length, 12);
    assert.equal(countBy(deck, 'key').size, 12);
    const pairs = countBy(deck, 'pairId');
    assert.equal(pairs.size, 6);
    pairs.forEach(count => assert.equal(count, 2));
  });

  test('LV-10: medium generates 18 cards and nine distinct pairs', () => {
    const deck = createDeck('medium', seededRandom(21));
    assert.equal(deck.length, 18);
    assert.equal(countBy(deck, 'key').size, 18);
    const pairs = countBy(deck, 'pairId');
    assert.equal(pairs.size, 9);
    pairs.forEach(count => assert.equal(count, 2));
  });

  test('LV-10: hard generates 24 cards, two of each of the 12 images', () => {
    const deck = createDeck('hard', seededRandom(21));
    assert.equal(deck.length, 24);
    assert.equal(countBy(deck, 'key').size, 24);
    const pairs = countBy(deck, 'pairId');
    assert.equal(pairs.size, 12);
    CARD_CATALOG.forEach(id => assert.equal(pairs.get(id), 2));
  });

  test('LV-13: same level, catalog and seed produce a reproducible deck', () => {
    const first = createDeck('medium', seededRandom(555));
    const second = createDeck('medium', seededRandom(555));
    assert.deepEqual(first, second);
  });
});

describe('win per level (unit part of LV-11/LV-14)', () => {
  for (const [level, expectedPairs] of [['easy', 6], ['medium', 9], ['hard', 12]]) {
    test(`LV-11: ${level} wins only on the last of ${expectedPairs} pairs`, () => {
      const deck = createDeck(level, seededRandom(77));
      const state = createGameState(expectedPairs);
      startRound(state);

      const byPair = new Map();
      deck.forEach(card => {
        if (!byPair.has(card.pairId)) byPair.set(card.pairId, []);
        byPair.get(card.pairId).push(card.key);
      });

      let timestamp = 1000;
      let sawEarlyVictory = false;
      let lastOutcome = null;
      for (const keys of byPair.values()) {
        selectCard(state, deck, keys[0], timestamp);
        lastOutcome = selectCard(state, deck, keys[1], timestamp += 500);
        if (lastOutcome.type === 'victory' && state.matchedPairs < expectedPairs) {
          sawEarlyVictory = true;
        }
      }

      assert.equal(sawEarlyVictory, false);
      assert.equal(lastOutcome.type, 'victory');
      assert.equal(state.matchedPairs, expectedPairs);
    });
  }

  test('LV-14: selection rules preserved on the hard level', () => {
    const deck = createDeck('hard', seededRandom(31));
    const state = createGameState(12);
    startRound(state);

    const [a, b] = deck;
    assert.equal(selectCard(state, deck, a.key, 100).type, 'first-card-selected');
    assert.equal(selectCard(state, deck, a.key, 200).reason, 'same-card');
    const outcome = selectCard(state, deck, b.key, 300);
    assert.ok(['match', 'mismatch'].includes(outcome.type));
    assert.equal(state.attempts, 1);
  });
});
