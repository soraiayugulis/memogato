import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDailyChallengeProgress,
  dateKeyForLocalDate,
  isValidDateKey,
  isValidDailyPayload,
  challengeForDateKey,
  DAILY_CHALLENGES,
  DAILY_STORAGE_KEY
} from '../daily-challenge.js';

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    _map: map
  };
}

function makeProgress({ storage = memoryStorage(), date = new Date(2026, 11, 14, 10, 0, 0) } = {}) {
  return createDailyChallengeProgress({ storage, now: () => date });
}

const validPayload = completions => JSON.stringify({ version: 1, completions });
const ATTEMPTS_KEY = 'memogato.daily-attempts.v1';
const attemptsPayload = attempts => JSON.stringify({ version: 1, attempts });

test('SEQ-AC-08/09/13/15: consumir pedido uma vez limita três e restaura após reload', () => {
  const storage = memoryStorage();
  const progress = makeProgress({ storage });
  const first = progress.consumeAttempt('2026-12-14', 'sequence', 'request-1');
  assert.equal(first.admitted, true);
  assert.equal(first.used, 1);
  assert.deepEqual(progress.consumeAttempt('2026-12-14', 'sequence', 'request-1'), first);
  assert.equal(progress.consumeAttempt('2026-12-14', 'sequence', 'request-2').used, 2);
  assert.equal(makeProgress({ storage }).admissionStatus('2026-12-14', 'sequence').remaining, 1);
  assert.equal(progress.consumeAttempt('2026-12-14', 'sequence', 'request-3').used, 3);
  assert.equal(progress.consumeAttempt('2026-12-14', 'sequence', 'request-4').admitted, false);
  assert.equal(progress.admissionStatus('2026-12-14', 'sequence').reason, 'exhausted');
  assert.deepEqual(JSON.parse(storage.getItem(ATTEMPTS_KEY)), {
    version: 1, attempts: { '2026-12-14': { challengeId: 'sequence', used: 3 } }
  });
  assert.equal(storage.getItem(DAILY_STORAGE_KEY), null);
  assert.equal(progress.admissionStatus('2026-12-14', 'eco').available, true);
});

test('SEQ-AC-10: contador inválido ou indisponível bloqueia sem reparar; retry relê', () => {
  for (const raw of ['{bad', 'null', JSON.stringify({ version: 2, attempts: {} }), attemptsPayload({
    '2026-12-14': { challengeId: 'sequence', used: 4 }
  }), attemptsPayload({ '2026-12-14': { challengeId: 'sequence', used: 1.5 } }), attemptsPayload({
    '2026-02-30': { challengeId: 'sequence', used: 1 }
  }), attemptsPayload({ '2026-12-14': { challengeId: 'constructor', used: 1 } })]) {
    const storage = memoryStorage({ [ATTEMPTS_KEY]: raw });
    const progress = makeProgress({ storage });
    assert.equal(progress.consumeAttempt('2026-12-14', 'sequence', 'request').admitted, false);
    assert.equal(progress.admissionStatus('2026-12-14', 'sequence').reason, 'storage');
    progress.clear('2026-12-14');
    assert.equal(storage.getItem(ATTEMPTS_KEY), raw);
  }
  const storage = memoryStorage();
  const get = storage.getItem;
  let broken = true;
  storage.getItem = key => { if (broken) throw new Error('read'); return get(key); };
  const progress = makeProgress({ storage });
  assert.equal(progress.consumeAttempt('2026-12-14', 'sequence', 'retry').admitted, false);
  broken = false;
  assert.equal(progress.consumeAttempt('2026-12-14', 'sequence', 'retry').used, 1);
  assert.equal(createDailyChallengeProgress({ storage: null }).consumeAttempt('2026-12-14', 'sequence', 'request').admitted, false);
});

test('SEQ-AC-10/11: falha de escrita não consome nem deduplica pedido antes do sucesso', () => {
  const storage = memoryStorage();
  const set = storage.setItem;
  storage.setItem = () => { throw new Error('write'); };
  const progress = makeProgress({ storage });
  assert.equal(progress.consumeAttempt('2026-12-14', 'sequence', 'retry').admitted, false);
  assert.equal(progress.admissionStatus('2026-12-14', 'sequence').used, 0);
  storage.setItem = set;
  assert.equal(progress.consumeAttempt('2026-12-14', 'sequence', 'retry').used, 1);
});

test('SEQ-AC-14/16/20: sucesso em memória bloqueia e retry grava dia original após falhas', () => {
  const storage = memoryStorage();
  const set = storage.setItem;
  const progress = makeProgress({ storage });
  progress.consumeAttempt('2026-12-14', 'sequence', 'request');
  storage.setItem = () => { throw new Error('write'); };
  assert.equal(progress.complete('2026-12-14', 'sequence').persisted, false);
  assert.equal(progress.admissionStatus('2026-12-14', 'sequence').reason, 'completed');
  assert.equal(progress.retryComplete('2026-12-14').persisted, false);
  storage.setItem = set;
  assert.equal(progress.retryComplete('2026-12-14').persisted, true);
  assert.equal(makeProgress({ storage }).isCompleted('2026-12-14'), true);
  assert.equal(JSON.parse(storage.getItem(ATTEMPTS_KEY)).attempts['2026-12-14'].used, 1);
  assert.deepEqual(JSON.parse(storage.getItem(DAILY_STORAGE_KEY)).completions['2026-12-14'], { challengeId: 'sequence', ruleVersion: 1 });
  assert.equal(progress.admissionStatus('2026-12-15', 'sequence').available, true);
  assert.equal(progress.retryComplete('2026-12-15').persisted, false);
});

test('SEQ-AC-16: retry não sobrescreve conclusão inválida e recupera falha transitória de leitura', () => {
  const storage = memoryStorage({ [DAILY_STORAGE_KEY]: '{broken' });
  const progress = makeProgress({ storage });
  progress.complete('2026-12-14', 'sequence');
  assert.equal(progress.retryComplete('2026-12-14').persisted, false);
  assert.equal(storage.getItem(DAILY_STORAGE_KEY), '{broken');
  storage.setItem(DAILY_STORAGE_KEY, validPayload({ '2026-12-10': { challengeId: 'eco', ruleVersion: 1 } }));
  assert.equal(progress.retryComplete('2026-12-14').persisted, true);
  assert.deepEqual(Object.keys(JSON.parse(storage.getItem(DAILY_STORAGE_KEY)).completions).sort(), ['2026-12-10', '2026-12-14']);
});

test('SEQ-AC-20: clear remove conclusão e consumo só do dia corrente; dev não estoura payload', () => {
  const storage = memoryStorage({
    [ATTEMPTS_KEY]: attemptsPayload({ '2026-12-13': { challengeId: 'sequence', used: 2 }, '2026-12-14': { challengeId: 'sequence', used: 3 } })
  });
  const progress = makeProgress({ storage });
  progress.complete('2026-12-14', 'sequence');
  assert.equal(progress.consumeAttempt('2026-12-14', 'sequence', 'dev', { bypass: true }).admitted, true);
  assert.equal(JSON.parse(storage.getItem(ATTEMPTS_KEY)).attempts['2026-12-14'].used, 3);
  progress.clear('2026-12-14');
  assert.equal(progress.isCompleted('2026-12-14'), false);
  assert.deepEqual(JSON.parse(storage.getItem(ATTEMPTS_KEY)).attempts, { '2026-12-13': { challengeId: 'sequence', used: 2 } });
});

test('dateKeyForLocalDate usa data civil local, não UTC', () => {
  // 23:30 local; em UTC pode ser outro dia dependendo do fuso
  const key = dateKeyForLocalDate(new Date(2026, 0, 5, 23, 30, 0));
  assert.equal(key, '2026-01-05');
  assert.equal(dateKeyForLocalDate(new Date(2026, 11, 31, 0, 0, 0)), '2026-12-31');
});

test('virada em 00:00:00.000 local produz nova data', () => {
  const before = makeProgress({ date: new Date(2026, 11, 14, 23, 59, 59, 999) });
  const after = makeProgress({ date: new Date(2026, 11, 15, 0, 0, 0, 0) });
  assert.equal(before.currentDateKey(), '2026-12-14');
  assert.equal(after.currentDateKey(), '2026-12-15');
});

test('isValidDateKey rejeita datas inexistentes e formatos errados', () => {
  assert.equal(isValidDateKey('2026-02-29'), false);
  assert.equal(isValidDateKey('2024-02-29'), true);
  assert.equal(isValidDateKey('2026-13-01'), false);
  assert.equal(isValidDateKey('2026-00-10'), false);
  assert.equal(isValidDateKey('2026-04-31'), false);
  assert.equal(isValidDateKey('14/12/2026'), false);
  assert.equal(isValidDateKey('2026-12-14T00:00:00'), false);
  assert.equal(isValidDateKey(20261214), false);
  assert.equal(isValidDateKey(''), false);
});

test('isValidDailyPayload exige envelope version 1 com conclusões reconhecidas', () => {
  assert.equal(isValidDailyPayload(null), false);
  assert.equal(isValidDailyPayload({}), false);
  assert.equal(isValidDailyPayload({ version: 2, completions: {} }), false);
  assert.equal(isValidDailyPayload({ version: 1 }), false);
  assert.equal(isValidDailyPayload({ version: 1, completions: [] }), false);
  assert.equal(isValidDailyPayload({ version: 1, completions: { '2026-02-29': { challengeId: 'eco', ruleVersion: 1 } } }), false);
  assert.equal(isValidDailyPayload({ version: 1, completions: { '2026-12-14': { challengeId: 'outro', ruleVersion: 1 } } }), false);
  assert.equal(isValidDailyPayload({ version: 1, completions: { '2026-12-14': { challengeId: 'eco', ruleVersion: 2 } } }), false);
  assert.equal(isValidDailyPayload({ version: 1, completions: { '2026-12-14': { challengeId: 'escuridao', ruleVersion: 2 } } }), false);
  assert.equal(isValidDailyPayload({ version: 1, completions: {} }), true);
  assert.equal(isValidDailyPayload({ version: 1, completions: { '2026-12-14': { challengeId: 'eco', ruleVersion: 1 } } }), true);
  assert.equal(isValidDailyPayload({ version: 1, completions: { '2026-12-14': { challengeId: 'escuridao', ruleVersion: 1 } } }), true);
});

test('payload válido carrega conclusões e isCompleted responde por data', () => {
  const storage = memoryStorage({
    [DAILY_STORAGE_KEY]: validPayload({ '2026-12-13': { challengeId: 'eco', ruleVersion: 1 } })
  });
  const progress = makeProgress({ storage });
  assert.equal(progress.isCompleted('2026-12-13'), true);
  assert.equal(progress.isCompleted('2026-12-14'), false);
  assert.equal(progress.isAvailable(), true);
});

test('payload ausente permite gravação normal com o desafio informado', () => {
  const storage = memoryStorage();
  const progress = makeProgress({ storage });
  const outcome = progress.complete('2026-12-14', 'escuridao');
  assert.equal(outcome.persisted, true);
  assert.deepEqual(JSON.parse(storage._map.get(DAILY_STORAGE_KEY)), {
    version: 1,
    completions: { '2026-12-14': { challengeId: 'escuridao', ruleVersion: 1 } }
  });
});

test('complete rejeita challengeId desconhecido', () => {
  const progress = makeProgress();
  assert.throws(() => progress.complete('2026-12-14', 'outro'), /challengeId/);
});

test('payload inválido ou futuro permanece byte a byte inalterado e conclusão fica em memória', () => {
  for (const raw of ['{lixo', validPayload({ '2026-12-14': { challengeId: 'eco', ruleVersion: 2 } }), JSON.stringify({ version: 9, completions: {} })]) {
    const storage = memoryStorage({ [DAILY_STORAGE_KEY]: raw });
    const progress = makeProgress({ storage });
    assert.equal(progress.isCompleted('2026-12-14'), false);
    const outcome = progress.complete('2026-12-14', 'eco');
    assert.equal(outcome.persisted, false);
    assert.equal(progress.isCompleted('2026-12-14'), true);
    assert.equal(storage._map.get(DAILY_STORAGE_KEY), raw);
  }
});

test('storage ausente ou falha de leitura produz conclusão só em memória', () => {
  const progress = createDailyChallengeProgress({ storage: null, now: () => new Date(2026, 11, 14) });
  assert.equal(progress.complete('2026-12-14', 'eco').persisted, false);
  assert.equal(progress.isAvailable(), false);

  const broken = { getItem() { throw new Error('falha'); }, setItem() { throw new Error('falha'); } };
  const progress2 = createDailyChallengeProgress({ storage: broken, now: () => new Date(2026, 11, 14) });
  assert.equal(progress2.complete('2026-12-14', 'eco').persisted, false);
  assert.equal(progress2.isCompleted('2026-12-14'), true);
});

test('falha de escrita mantém conclusão em memória e avisa não persistido', () => {
  const storage = memoryStorage();
  storage.setItem = () => { throw new Error('quota'); };
  const progress = makeProgress({ storage });
  assert.equal(progress.complete('2026-12-14', 'eco').persisted, false);
  assert.equal(progress.isCompleted('2026-12-14'), true);
  assert.equal(progress.isAvailable(), false);
});

test('gravação preserva conclusões válidas de outras datas e é idempotente', () => {
  const storage = memoryStorage({
    [DAILY_STORAGE_KEY]: validPayload({ '2026-12-10': { challengeId: 'eco', ruleVersion: 1 } })
  });
  const progress = makeProgress({ storage });
  progress.complete('2026-12-14', 'eco');
  progress.complete('2026-12-14', 'eco');
  const saved = JSON.parse(storage._map.get(DAILY_STORAGE_KEY));
  assert.deepEqual(Object.keys(saved.completions).sort(), ['2026-12-10', '2026-12-14']);
});

test('disponibilidade segue a data corrente; conclusão futura não bloqueia hoje', () => {
  const storage = memoryStorage({
    [DAILY_STORAGE_KEY]: validPayload({ '2026-12-14': { challengeId: 'eco', ruleVersion: 1 }, '2027-01-01': { challengeId: 'eco', ruleVersion: 1 } })
  });
  assert.equal(makeProgress({ storage, date: new Date(2026, 11, 14) }).isAvailable(), false);
  assert.equal(makeProgress({ storage, date: new Date(2026, 11, 15) }).isAvailable(), true);
});

test('retrocesso de relógio não apaga conclusões', () => {
  const storage = memoryStorage();
  let date = new Date(2026, 11, 14, 12);
  const progress = createDailyChallengeProgress({ storage, now: () => date });
  progress.complete('2026-12-14', 'eco');
  date = new Date(2026, 11, 10, 12);
  assert.equal(progress.isCompleted('2026-12-14'), true);
  assert.equal(progress.isAvailable(), true);
});

test('snapshot expõe data corrente, disponibilidade e durabilidade', () => {
  const storage = memoryStorage();
  const progress = makeProgress({ storage });
  const before = progress.snapshot();
  assert.equal(before.dateKey, '2026-12-14');
  assert.equal(before.isAvailable, true);
  assert.equal(before.durable, true);
  progress.complete('2026-12-14', 'eco');
  const after = progress.snapshot();
  assert.equal(after.isAvailable, false);
  assert.deepEqual(after.completions.sort(), ['2026-12-14']);
});

test('agenda alterna desafios por índice de dia e é determinística', () => {
  const first = challengeForDateKey('2026-12-14');
  assert.equal(challengeForDateKey('2026-12-14'), first);
  assert.notEqual(challengeForDateKey('2026-12-15'), first);
  assert.equal(challengeForDateKey('2026-12-18'), first);
  assert.deepEqual(
    ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04', '2026-01-05'].map(challengeForDateKey),
    ['eco', 'escuridao', 'sequence', 'triplet', 'eco']
  );
  assert.equal(challengeForDateKey('2025-12-31'), 'triplet');
  assert.ok(['eco', 'escuridao', 'sequence', 'triplet'].includes(first));
});

test('agenda não quebra antes da época nem em limites de mês/ano', () => {
  for (const dateKey of ['2025-12-31', '2026-01-01', '2026-02-28', '2024-02-29', '2027-01-01']) {
    assert.ok(['eco', 'escuridao', 'sequence', 'triplet'].includes(challengeForDateKey(dateKey)), dateKey);
  }
  assert.throws(() => challengeForDateKey('2026-02-30'));
});

test('datas consecutivas com desafios diferentes gravam entradas corretas', () => {
  const storage = memoryStorage();
  const progress = makeProgress({ storage });
  progress.complete('2026-12-14', 'escuridao');
  progress.complete('2026-12-15', 'eco');
  const saved = JSON.parse(storage._map.get(DAILY_STORAGE_KEY));
  assert.equal(saved.completions['2026-12-14'].challengeId, 'escuridao');
  assert.equal(saved.completions['2026-12-15'].challengeId, 'eco');
});

test('payload legado só com eco carrega e nova conclusão preserva entradas', () => {
  const storage = memoryStorage({
    [DAILY_STORAGE_KEY]: validPayload({ '2026-12-10': { challengeId: 'eco', ruleVersion: 1 } })
  });
  const progress = makeProgress({ storage });
  progress.complete('2026-12-14', 'escuridao');
  const saved = JSON.parse(storage._map.get(DAILY_STORAGE_KEY));
  assert.equal(saved.completions['2026-12-10'].challengeId, 'eco');
  assert.equal(saved.completions['2026-12-14'].challengeId, 'escuridao');
});

test('offeredChallengeId segue a agenda do dia corrente', () => {
  const progress = makeProgress();
  assert.equal(progress.offeredChallengeId(), challengeForDateKey('2026-12-14'));
});

test('challengeOverride força o desafio oferecido; inválido é ignorado', () => {
  const forced = createDailyChallengeProgress({
    storage: memoryStorage(),
    now: () => new Date(2026, 11, 14),
    challengeOverride: 'escuridao'
  });
  assert.equal(forced.offeredChallengeId(), 'escuridao');

  const invalid = createDailyChallengeProgress({
    storage: memoryStorage(),
    now: () => new Date(2026, 11, 14),
    challengeOverride: 'outro'
  });
  assert.equal(invalid.offeredChallengeId(), challengeForDateKey('2026-12-14'));
});

test('clear remove só a conclusão da data e persiste quando durável', () => {
  const storage = memoryStorage({
    [DAILY_STORAGE_KEY]: validPayload({
      '2026-12-13': { challengeId: 'eco', ruleVersion: 1 },
      '2026-12-14': { challengeId: 'escuridao', ruleVersion: 1 }
    })
  });
  const progress = makeProgress({ storage });
  progress.clear('2026-12-14');
  assert.equal(progress.isCompleted('2026-12-14'), false);
  assert.equal(progress.isCompleted('2026-12-13'), true);
  const saved = JSON.parse(storage._map.get(DAILY_STORAGE_KEY));
  assert.deepEqual(Object.keys(saved.completions), ['2026-12-13']);
});

test('triplet está registrado com ruleVersion 1 e payload válido', () => {
  assert.equal(DAILY_CHALLENGES.triplet.ruleVersion, 1);
  assert.equal(isValidDailyPayload({ version: 1, completions: { '2026-12-14': { challengeId: 'triplet', ruleVersion: 1 } } }), true);
  assert.equal(isValidDailyPayload({ version: 1, completions: { '2026-12-14': { challengeId: 'triplet', ruleVersion: 2 } } }), false);
  assert.equal(isValidDailyPayload({ version: 1, completions: { '2026-12-14': { challengeId: 'trinca', ruleVersion: 1 } } }), false);
});

test('admissão de triplet não consulta nem grava contador de tentativas', () => {
  const storage = memoryStorage();
  const progress = makeProgress({ storage });
  assert.deepEqual(progress.admissionStatus('2026-12-14', 'triplet'), { available: true, reason: null, used: 0, remaining: null });
  const outcome = progress.consumeAttempt('2026-12-14', 'triplet', 'request-1');
  assert.equal(outcome.admitted, true);
  assert.equal(outcome.used, 0);
  assert.equal(storage.getItem(ATTEMPTS_KEY), null);
});

test('override desafio=triplet oferece triplet e conclui no dia corrente', () => {
  const storage = memoryStorage();
  const progress = createDailyChallengeProgress({
    storage,
    now: () => new Date(2026, 11, 14),
    challengeOverride: 'triplet'
  });
  assert.equal(progress.offeredChallengeId(), 'triplet');
  progress.complete('2026-12-14', 'triplet');
  assert.deepEqual(JSON.parse(storage._map.get(DAILY_STORAGE_KEY)).completions['2026-12-14'], { challengeId: 'triplet', ruleVersion: 1 });
});

test('desafio=triplet em dia já concluído retorna completed', () => {
  const storage = memoryStorage({
    [DAILY_STORAGE_KEY]: validPayload({ '2026-12-14': { challengeId: 'eco', ruleVersion: 1 } })
  });
  const progress = createDailyChallengeProgress({
    storage,
    now: () => new Date(2026, 11, 14),
    challengeOverride: 'triplet'
  });
  const status = progress.admissionStatus('2026-12-14', 'triplet');
  assert.equal(status.available, false);
  assert.equal(status.reason, 'completed');
});

test('retry de triplet após virada grava no dia original', () => {
  const storage = memoryStorage();
  const set = storage.setItem;
  let date = new Date(2026, 11, 14, 23, 59, 0);
  const progress = createDailyChallengeProgress({ storage, now: () => date });
  storage.setItem = () => { throw new Error('quota'); };
  progress.complete('2026-12-14', 'triplet');
  assert.equal(progress.isCompleted('2026-12-14'), true);
  date = new Date(2026, 11, 15, 0, 5, 0);
  storage.setItem = set;
  assert.equal(progress.retryComplete('2026-12-14').persisted, true);
  const saved = JSON.parse(storage._map.get(DAILY_STORAGE_KEY));
  assert.deepEqual(saved.completions, { '2026-12-14': { challengeId: 'triplet', ruleVersion: 1 } });
});
