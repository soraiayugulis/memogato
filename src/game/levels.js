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
