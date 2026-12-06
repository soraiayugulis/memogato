import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PHASES,
  createGameState,
  selectCard,
  restartGameState,
  startRound
} from '../scripts.js';

function createCards() {
  return Array.from({ length: 12 }, (_, index) => ({
    key: String(index),
    pairId: `memogato-${String.fromCharCode(97 + Math.floor(index / 2))}`
  }));
}

function selectPair(state, cards, pairIndex, now) {
  selectCard(state, cards, String(pairIndex * 2), now);
  return selectCard(state, cards, String(pairIndex * 2 + 1), now);
}

test('deve iniciar rodada zerando tentativas e gravando relógio', () => {
  const state = createGameState();

  startRound(state, 1000);

  assert.equal(state.attempts, 0);
  assert.equal(state.roundStartedAt, 1000);
  assert.equal(state.lastDurationMs, null);
});

test('não deve contar primeira carta do par como tentativa', () => {
  const state = createGameState();
  const cards = createCards();
  startRound(state, 0);

  const outcome = selectCard(state, cards, '0');

  assert.equal(outcome.type, 'first-card-selected');
  assert.equal(state.attempts, 0);
});

test('deve contar tentativa na segunda carta em caso de match', () => {
  const state = createGameState();
  const cards = createCards();
  startRound(state, 0);

  const outcome = selectPair(state, cards, 0);

  assert.equal(outcome.type, 'match');
  assert.equal(state.attempts, 1);
});

test('deve contar tentativa na segunda carta em caso de mismatch', () => {
  const state = createGameState();
  const cards = createCards();
  startRound(state, 0);

  selectCard(state, cards, '0');
  const outcome = selectCard(state, cards, '2');

  assert.equal(outcome.type, 'mismatch');
  assert.equal(state.attempts, 1);
});

test('não deve contar seleções ignoradas como tentativa', () => {
  const state = createGameState();
  const cards = createCards();
  startRound(state, 0);

  selectCard(state, cards, '0');
  selectCard(state, cards, '0');
  selectCard(state, cards, '99');

  assert.equal(state.attempts, 0);
});

test('deve medir duração entre início e vitória com relógio injetado', () => {
  const state = createGameState();
  const cards = createCards();
  startRound(state, 1000);
  let outcome;

  for (let pairIndex = 0; pairIndex < 6; pairIndex += 1) {
    outcome = selectPair(state, cards, pairIndex, 61000);
  }

  assert.equal(outcome.type, 'victory');
  assert.equal(state.phase, PHASES.COMPLETED);
  assert.equal(state.attempts, 6);
  assert.equal(state.lastDurationMs, 60000);
});

test('deve zerar tentativas e relógio ao reiniciar', () => {
  const state = createGameState();
  const cards = createCards();
  startRound(state, 0);
  selectPair(state, cards, 0);

  restartGameState(state);

  assert.equal(state.attempts, 0);
  assert.equal(state.roundStartedAt, null);
  assert.equal(state.lastDurationMs, null);
});
