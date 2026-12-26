export const CHALLENGES = Object.freeze({
  eco: Object.freeze({ id: 'eco', ruleVersion: 1, level: 'medium', rows: 6, columns: 3, pairCount: 9 }),
  darkness: Object.freeze({ id: 'darkness', ruleVersion: 1, rows: 3, columns: 4, pairCount: 6 }),
  sequence: Object.freeze({ id: 'sequence', ruleVersion: 1, level: 'medium', rows: 6, columns: 3, pairCount: 9, dailyAttemptLimit: 3 }),
  triplet: Object.freeze({ id: 'triplet', ruleVersion: 1, groupCount: 6, rows: 6, columns: 3 }),
  flash: Object.freeze({ id: 'flash', ruleVersion: 1, targetCount: 5, sequenceLength: 8, stageLengths: Object.freeze([4, 6, 8]), dailyAttemptLimit: 3 })
});

export const CHALLENGE_BACK_IMAGES = Object.freeze({ darkness: 'img/memogato-back-black.jpeg' });

export const DARKNESS_THEME_CLASS = 'theme-darkness';
export const SEQUENCE_THEME_CLASS = 'theme-sequence';

export const CHALLENGE_IDS = Object.freeze(Object.keys(CHALLENGES));

export const knownChallenge = id => Object.hasOwn(CHALLENGES, id);
export const dailyAttemptLimit = id => CHALLENGES[id]?.dailyAttemptLimit ?? null;
