import { LEVELS, CARD_SETS, CARD_CATALOG } from './levels.js';

const EASY_COLOR_SETS = Object.freeze([CARD_SETS.black, CARD_SETS.white]);

export function shuffledCopy(items, random) {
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

export function createShuffleOrders(cardCount, random = Math.random) {
  return Array.from({ length: cardCount }, () => Math.floor(random() * cardCount));
}
