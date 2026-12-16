import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  LEVELS,
  CARD_CATALOG,
  selectLevelImages,
  createDeck,
  createGameState,
  startRound,
  selectCard
} from '../scripts.js';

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

const WHITE_SET = ['memogato-white-a', 'memogato-white-b', 'memogato-white-c', 'memogato-white-d', 'memogato-white-e', 'memogato-white-f'];
const BLACK_SET = ['memogato-black-g', 'memogato-black-h', 'memogato-black-i', 'memogato-black-j', 'memogato-black-k', 'memogato-black-l'];

describe('configuração dos níveis', () => {
  test('LV-prep: níveis fácil, médio e difícil com pares, linhas e colunas', () => {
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

  test('catálogo contém exatamente as 12 imagens white a–f e black g–l', () => {
    assert.equal(CARD_CATALOG.length, 12);
    assert.deepEqual([...CARD_CATALOG], [...WHITE_SET, ...BLACK_SET]);
  });
});

describe('seleção de imagens por nível', () => {
  test('LV-07: fácil sorteia conjunto white quando random < 0.5', () => {
    const images = selectLevelImages('easy', () => 0.1);
    assert.deepEqual(new Set(images), new Set(WHITE_SET));
  });

  test('LV-07: fácil sorteia conjunto black quando random >= 0.5', () => {
    const images = selectLevelImages('easy', () => 0.9);
    assert.deepEqual(new Set(images), new Set(BLACK_SET));
  });

  test('LV-07: fácil nunca mistura black e white e repetição de cor é válida', () => {
    const random = seededRandom(7);
    for (let round = 0; round < 10; round += 1) {
      const images = selectLevelImages('easy', random);
      const set = new Set(images);
      const isBlack = BLACK_SET.every(id => set.has(id));
      const isWhite = WHITE_SET.every(id => set.has(id));
      assert.ok(isBlack !== isWhite, `rodada ${round} misturou cores ou perdeu imagens`);
      assert.equal(images.length, 6);
    }
  });

  test('LV-08: médio seleciona nove identidades distintas entre as 12 sem reposição', () => {
    const images = selectLevelImages('medium', seededRandom(99));
    assert.equal(images.length, 9);
    assert.equal(new Set(images).size, 9);
    images.forEach(id => assert.ok(CARD_CATALOG.includes(id)));
  });

  test('LV-08: médio deixa exatamente três imagens fora da rodada', () => {
    const images = new Set(selectLevelImages('medium', seededRandom(1234)));
    const absent = CARD_CATALOG.filter(id => !images.has(id));
    assert.equal(absent.length, 3);
  });

  test('LV-08: sequências pseudoaleatórias distintas podem gerar subconjuntos diferentes', () => {
    const a = new Set(selectLevelImages('medium', seededRandom(1)));
    const b = new Set(selectLevelImages('medium', seededRandom(2)));
    const c = new Set(selectLevelImages('medium', seededRandom(3)));
    const signatures = new Set([a, b, c].map(set => [...set].sort().join(',')));
    assert.ok(signatures.size > 1, 'seleções deveriam variar com a fonte aleatória');
  });

  test('LV-09: difícil usa todas as 12 imagens', () => {
    const images = selectLevelImages('hard', seededRandom(5));
    assert.equal(images.length, 12);
    assert.deepEqual(new Set(images), new Set(CARD_CATALOG));
  });

  test('seleção não muta o catálogo global', () => {
    const before = [...CARD_CATALOG];
    selectLevelImages('medium', seededRandom(11));
    selectLevelImages('easy', seededRandom(11));
    selectLevelImages('hard', seededRandom(11));
    assert.deepEqual([...CARD_CATALOG], before);
  });

  test('nível desconhecido lança erro', () => {
    assert.throws(() => selectLevelImages('expert', () => 0));
  });
});

describe('composição do baralho', () => {
  test('LV-10: fácil gera 12 cartas, seis pares, cada imagem duas vezes, chaves únicas', () => {
    const deck = createDeck('easy', seededRandom(21));
    assert.equal(deck.length, 12);
    assert.equal(countBy(deck, 'key').size, 12);
    const pairs = countBy(deck, 'pairId');
    assert.equal(pairs.size, 6);
    pairs.forEach(count => assert.equal(count, 2));
  });

  test('LV-10: médio gera 18 cartas e nove pares distintos', () => {
    const deck = createDeck('medium', seededRandom(21));
    assert.equal(deck.length, 18);
    assert.equal(countBy(deck, 'key').size, 18);
    const pairs = countBy(deck, 'pairId');
    assert.equal(pairs.size, 9);
    pairs.forEach(count => assert.equal(count, 2));
  });

  test('LV-10: difícil gera 24 cartas, duas de cada uma das 12 imagens', () => {
    const deck = createDeck('hard', seededRandom(21));
    assert.equal(deck.length, 24);
    assert.equal(countBy(deck, 'key').size, 24);
    const pairs = countBy(deck, 'pairId');
    assert.equal(pairs.size, 12);
    CARD_CATALOG.forEach(id => assert.equal(pairs.get(id), 2));
  });

  test('LV-13: mesmo nível, catálogo e seed produzem baralho reproduzível', () => {
    const first = createDeck('medium', seededRandom(555));
    const second = createDeck('medium', seededRandom(555));
    assert.deepEqual(first, second);
  });
});

describe('vitória por nível (parte unitária de LV-11/LV-14)', () => {
  for (const [level, expectedPairs] of [['easy', 6], ['medium', 9], ['hard', 12]]) {
    test(`LV-11: ${level} vence somente no último de ${expectedPairs} pares`, () => {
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

  test('LV-14: regras de seleção preservadas no nível difícil', () => {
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
