import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PHASES,
  createGameState,
  selectCard,
  restartGameState,
  startRound,
  pauseRound,
  resumeRound
} from '../scripts.js';

function createCards() {
  return Array.from({ length: 12 }, (_, index) => ({
    key: String(index),
    pairId: `memogato-${String.fromCharCode(97 + Math.floor(index / 2))}`
  }));
}

function selectPair(state, cards, pairIndex, firstTimestamp, secondTimestamp = firstTimestamp) {
  selectCard(state, cards, String(pairIndex * 2), firstTimestamp);
  return selectCard(state, cards, String(pairIndex * 2 + 1), secondTimestamp);
}

test('GC-01: iniciar rodada zera tentativas e duração sem iniciar relógio', () => {
  const state = createGameState();
  state.attempts = 3;
  state.roundStartedAt = 1000;
  state.lastDurationMs = 5000;
  state.pausedAt = 2000;
  state.pausedMs = 500;

  startRound(state);

  assert.equal(state.attempts, 0);
  assert.equal(state.roundStartedAt, null);
  assert.equal(state.lastDurationMs, null);
  assert.equal(state.pausedAt, null);
  assert.equal(state.pausedMs, 0);
});

test('GC-02: primeira seleção válida inicia relógio e seleções posteriores preservam início', () => {
  const state = createGameState();
  const cards = createCards();
  startRound(state);

  assert.equal(selectCard(state, cards, '0', 0).type, 'first-card-selected');
  assert.equal(state.roundStartedAt, 0);
  assert.equal(selectCard(state, cards, '0', 100).type, 'ignored');
  assert.equal(state.roundStartedAt, 0);
  assert.equal(selectCard(state, cards, '1', 1000).type, 'match');
  assert.equal(state.roundStartedAt, 0);
  assert.equal(selectCard(state, cards, '2', 2000).type, 'first-card-selected');
  assert.equal(state.roundStartedAt, 0);
});

for (const [reason, key, overrides] of [
  ['unknown-card', '99', {}],
  ['same-card', '0', { firstCard: '0', hasFlippedCard: true, phase: PHASES.ONE_FLIPPED }],
  ['locked', '0', { lockBoard: true, phase: PHASES.LOCKED }],
  ['already-matched', '0', { matchedCards: ['0', '1'], matchedPairs: 1 }],
  ['completed', '0', { phase: PHASES.COMPLETED }]
]) {
  test(`GC-03: seleção ignorada por ${reason} não inicia relógio`, () => {
    const state = Object.assign(createGameState(), overrides);

    assert.deepEqual(selectCard(state, createCards(), key, 1000), { type: 'ignored', reason });
    assert.equal(state.roundStartedAt, null);
  });
}

for (const [id, pauses, expected] of [
  ['GC-05', [[2000, 5000]], 57000],
  ['GC-06', [[2000, 5000], [10000, 15000]], 52000]
]) {
  test(`${id}: duração desconta intervalos de pausa`, () => {
    const state = createGameState();
    const cards = createCards();
    startRound(state);
    selectCard(state, cards, '0', 1000);

    for (const [from, to] of pauses) {
      pauseRound(state, from);
      assert.equal(state.pausedAt, from);
      resumeRound(state, to);
      assert.equal(state.pausedAt, null);
    }
    selectCard(state, cards, '1', 20000);
    for (let index = 1; index < 6; index += 1) selectPair(state, cards, index, 61000);

    assert.equal(state.phase, PHASES.COMPLETED);
    assert.equal(state.lastDurationMs, expected);
    assert.equal(state.pausedMs, 60000 - expected);
  });
}

test('GC-07: pausa antes do início e retomada sem pausa são no-op', () => {
  const state = createGameState();
  const initial = structuredClone(state);
  pauseRound(state, 0);
  resumeRound(state, 1000);
  assert.deepEqual(state, initial);

  selectCard(state, createCards(), '0', 1000);
  const playing = structuredClone(state);
  resumeRound(state, 2000);
  assert.deepEqual(state, playing);
});

test('GC-07: pausa dupla e retomada dupla não alteram o intervalo original', () => {
  const state = createGameState();
  selectCard(state, createCards(), '0', 0);
  pauseRound(state, 0);
  pauseRound(state, 1000);
  assert.equal(state.pausedAt, 0);
  resumeRound(state, 2000);
  resumeRound(state, 3000);
  assert.equal(state.pausedAt, null);
  assert.equal(state.pausedMs, 2000);
});

test('GC-07: pausa após vitória é no-op', () => {
  const state = createGameState();
  const cards = createCards();
  for (let index = 0; index < 6; index += 1) selectPair(state, cards, index, index * 1000);
  const completed = structuredClone(state);
  pauseRound(state, 10000);
  resumeRound(state, 20000);
  assert.deepEqual(state, completed);
});

for (const reset of [startRound, restartGameState]) {
  test(`GC-08: ${reset.name} zera campos do cronômetro após pausa`, () => {
    const state = createGameState();
    assert.equal(state.pausedAt, null);
    assert.equal(state.pausedMs, 0);
    selectCard(state, createCards(), '0', 1000);
    pauseRound(state, 2000);
    resumeRound(state, 5000);
    pauseRound(state, 6000);

    reset(state);

    assert.equal(state.roundStartedAt, null);
    assert.equal(state.lastDurationMs, null);
    assert.equal(state.pausedAt, null);
    assert.equal(state.pausedMs, 0);
  });
}

test('não deve contar primeira carta do par como tentativa', () => {
  const state = createGameState();
  const cards = createCards();
  startRound(state);

  const outcome = selectCard(state, cards, '0');

  assert.equal(outcome.type, 'first-card-selected');
  assert.equal(state.attempts, 0);
});

test('deve contar tentativa na segunda carta em caso de match', () => {
  const state = createGameState();
  const cards = createCards();
  startRound(state);

  const outcome = selectPair(state, cards, 0);

  assert.equal(outcome.type, 'match');
  assert.equal(state.attempts, 1);
});

test('deve contar tentativa na segunda carta em caso de mismatch', () => {
  const state = createGameState();
  const cards = createCards();
  startRound(state);

  selectCard(state, cards, '0');
  const outcome = selectCard(state, cards, '2');

  assert.equal(outcome.type, 'mismatch');
  assert.equal(state.attempts, 1);
});

test('não deve contar seleções ignoradas como tentativa', () => {
  const state = createGameState();
  const cards = createCards();
  startRound(state);

  selectCard(state, cards, '0');
  selectCard(state, cards, '0');
  selectCard(state, cards, '99');

  assert.equal(state.attempts, 0);
});

test('GC-04: mede duração do primeiro clique em 1000 até vitória em 61000', () => {
  const state = createGameState();
  const cards = createCards();
  startRound(state);
  let outcome;

  for (let pairIndex = 0; pairIndex < 6; pairIndex += 1) {
    outcome = selectPair(state, cards, pairIndex, 1000 + pairIndex * 10000, 11000 + pairIndex * 10000);
  }

  assert.equal(outcome.type, 'victory');
  assert.equal(state.phase, PHASES.COMPLETED);
  assert.equal(state.attempts, 6);
  assert.equal(state.lastDurationMs, 60000);
});

test('deve zerar tentativas e relógio ao reiniciar', () => {
  const state = createGameState();
  const cards = createCards();
  startRound(state);
  selectPair(state, cards, 0);

  restartGameState(state);

  assert.equal(state.attempts, 0);
  assert.equal(state.roundStartedAt, null);
  assert.equal(state.lastDurationMs, null);
});
