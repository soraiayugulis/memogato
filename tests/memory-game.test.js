import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UNFLIP_DELAY_MS,
  PHASES,
  createGameState,
  selectCard,
  resolveMismatch,
  restartGameState
} from '../src/game/memory-game.js';
import { createShuffleOrders } from '../src/game/deck.js';

function createCards() {
  return Array.from({ length: 12 }, (_, index) => ({
    key: String(index),
    pairId: `memogato-${String.fromCharCode(97 + Math.floor(index / 2))}`
  }));
}

function selectPair(state, cards, pairIndex) {
  const firstKey = String(pairIndex * 2);
  const secondKey = String(pairIndex * 2 + 1);
  selectCard(state, cards, firstKey);
  return selectCard(state, cards, secondKey);
}

test('creates the initial round state', () => {
  const state = createGameState();

  assert.equal(state.phase, PHASES.IDLE);
  assert.equal(state.hasFlippedCard, false);
  assert.equal(state.lockBoard, false);
  assert.equal(state.firstCard, null);
  assert.equal(state.secondCard, null);
  assert.deepEqual(state.matchedCards, []);
  assert.equal(state.matchedPairs, 0);
  assert.equal(state.totalPairs, 6);
});

test('registers the first card without comparing', () => {
  const state = createGameState();
  const cards = createCards();

  const outcome = selectCard(state, cards, '0');

  assert.equal(outcome.type, 'first-card-selected');
  assert.deepEqual(outcome.cardKeys, ['0']);
  assert.equal(state.phase, PHASES.ONE_FLIPPED);
  assert.equal(state.hasFlippedCard, true);
  assert.equal(state.firstCard, '0');
  assert.equal(state.secondCard, null);
});

test('ignores a second click on the same first card', () => {
  const state = createGameState();
  const cards = createCards();

  selectCard(state, cards, '0');
  const outcome = selectCard(state, cards, '0');

  assert.equal(outcome.type, 'ignored');
  assert.equal(outcome.reason, 'same-card');
  assert.equal(state.phase, PHASES.ONE_FLIPPED);
  assert.equal(state.secondCard, null);
});

test('ignores an unknown card', () => {
  const state = createGameState();
  const cards = createCards();

  const outcome = selectCard(state, cards, '99');

  assert.equal(outcome.type, 'ignored');
  assert.equal(outcome.reason, 'unknown-card');
  assert.equal(state.phase, PHASES.IDLE);
});

test('confirms a correct pair before the win and resets the round', () => {
  const state = createGameState();
  const cards = createCards();

  const outcome = selectPair(state, cards, 0);

  assert.equal(outcome.type, 'match');
  assert.deepEqual(outcome.cardKeys, ['0', '1']);
  assert.equal(state.phase, PHASES.IDLE);
  assert.equal(state.hasFlippedCard, false);
  assert.equal(state.lockBoard, false);
  assert.equal(state.firstCard, null);
  assert.equal(state.secondCard, null);
  assert.equal(state.matchedPairs, 1);
  assert.deepEqual(state.matchedCards, ['0', '1']);
});

test('blocks the round after an incorrect pair until resolution', () => {
  const state = createGameState();
  const cards = createCards();

  selectCard(state, cards, '0');
  const mismatch = selectCard(state, cards, '2');

  assert.equal(mismatch.type, 'mismatch');
  assert.deepEqual(mismatch.cardKeys, ['0', '2']);
  assert.equal(state.phase, PHASES.LOCKED);
  assert.equal(state.lockBoard, true);
  assert.equal(UNFLIP_DELAY_MS, 1500);

  const lockedClick = selectCard(state, cards, '4');
  assert.equal(lockedClick.type, 'ignored');
  assert.equal(lockedClick.reason, 'locked');

  const resolved = resolveMismatch(state);
  assert.equal(resolved.type, 'mismatch-resolved');
  assert.deepEqual(resolved.cardKeys, ['0', '2']);
  assert.equal(state.phase, PHASES.IDLE);
  assert.equal(state.hasFlippedCard, false);
  assert.equal(state.lockBoard, false);
  assert.equal(state.firstCard, null);
  assert.equal(state.secondCard, null);
});

test('does not resolve mismatch outside the blocked state', () => {
  const state = createGameState();

  const outcome = resolveMismatch(state);

  assert.equal(outcome.type, 'ignored');
  assert.equal(state.phase, PHASES.IDLE);
});

test('ignores an already matched card', () => {
  const state = createGameState();
  const cards = createCards();

  selectPair(state, cards, 0);
  const outcome = selectCard(state, cards, '0');

  assert.equal(outcome.type, 'ignored');
  assert.equal(outcome.reason, 'already-matched');
  assert.equal(state.phase, PHASES.IDLE);
});

test('completes the round upon finding the sixth pair', () => {
  const state = createGameState();
  const cards = createCards();
  let outcome;

  for (let pairIndex = 0; pairIndex < 6; pairIndex += 1) {
    outcome = selectPair(state, cards, pairIndex);
  }

  assert.equal(outcome.type, 'victory');
  assert.equal(outcome.matchedPairs, 6);
  assert.equal(state.phase, PHASES.COMPLETED);
  assert.equal(state.matchedPairs, 6);
  assert.equal(state.matchedCards.length, 12);
  assert.equal(state.hasFlippedCard, false);
  assert.equal(state.lockBoard, false);
});

test('ignores clicks after the round is completed', () => {
  const state = createGameState();
  const cards = createCards();

  for (let pairIndex = 0; pairIndex < 6; pairIndex += 1) {
    selectPair(state, cards, pairIndex);
  }

  const outcome = selectCard(state, cards, '0');

  assert.equal(outcome.type, 'ignored');
  assert.equal(outcome.reason, 'completed');
  assert.equal(state.phase, PHASES.COMPLETED);
});

test('restarts the round state', () => {
  const state = createGameState();
  const cards = createCards();

  for (let pairIndex = 0; pairIndex < 6; pairIndex += 1) {
    selectPair(state, cards, pairIndex);
  }

  restartGameState(state);

  assert.equal(state.phase, PHASES.IDLE);
  assert.equal(state.hasFlippedCard, false);
  assert.equal(state.lockBoard, false);
  assert.equal(state.firstCard, null);
  assert.equal(state.secondCard, null);
  assert.deepEqual(state.matchedCards, []);
  assert.equal(state.matchedPairs, 0);
  assert.equal(state.totalPairs, 6);
});

test('generates shuffle orders with controlled randomness', () => {
  const randomValues = [0, 0.5, 0.999999, 0.25];
  let index = 0;

  const orders = createShuffleOrders(4, () => randomValues[index++]);

  assert.deepEqual(orders, [0, 2, 3, 1]);
  assert.equal(index, 4);
});

test('keeps shuffle orders within range for 12 cards', () => {
  const orders = createShuffleOrders(12, () => 0.999999);

  assert.equal(orders.length, 12);
  assert.ok(orders.every(order => Number.isInteger(order)));
  assert.ok(orders.every(order => order >= 0 && order <= 11));
});
