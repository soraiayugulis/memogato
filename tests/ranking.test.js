import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RANKING_KEY,
  RANKING_MAX,
  computeScore,
  loadRankings,
  saveRound,
  clearRankings,
  formatDuration,
  formatDate
} from '../scripts.js';

function createFakeStorage(initial = {}) {
  const data = { ...initial };
  return {
    getItem: key => (key in data ? data[key] : null),
    setItem: (key, value) => { data[key] = String(value); },
    removeItem: key => { delete data[key]; },
    dump: () => ({ ...data })
  };
}

test('deve computar score como tentativas + segundos', () => {
  assert.equal(computeScore({ attempts: 8, durationMs: 60000 }), 68);
  assert.equal(computeScore({ attempts: 8, durationMs: 60999 }), 68);
  assert.equal(computeScore({ attempts: 6, durationMs: 30000 }), 36);
});

test('deve ler array vazio quando a chave não existe', () => {
  const storage = createFakeStorage();

  assert.deepEqual(loadRankings(storage), []);
});

test('deve ler array vazio quando o JSON está corrompido', () => {
  const storage = createFakeStorage({ [RANKING_KEY]: '{invalid json' });

  assert.deepEqual(loadRankings(storage), []);
});

test('deve manter apenas top-5 ordenado por score', () => {
  const storage = createFakeStorage();
  const rounds = [
    { date: '2026-12-01T10:00:00Z', attempts: 10, durationMs: 90000 },  // 100
    { date: '2026-12-02T10:00:00Z', attempts: 8, durationMs: 60000 },   // 68
    { date: '2026-12-03T10:00:00Z', attempts: 6, durationMs: 30000 },   // 36
    { date: '2026-12-04T10:00:00Z', attempts: 12, durationMs: 120000 }, // 132
    { date: '2026-12-05T10:00:00Z', attempts: 7, durationMs: 50000 },   // 57
    { date: '2026-12-06T10:00:00Z', attempts: 9, durationMs: 70000 },   // 79
    { date: '2026-12-07T10:00:00Z', attempts: 6, durationMs: 20000 }    // 26
  ];
  rounds.forEach(round => saveRound(storage, round));

  const rankings = loadRankings(storage);

  assert.equal(rankings.length, RANKING_MAX);
  assert.equal(RANKING_MAX, 5);
  const scores = rankings.map(computeScore);
  assert.deepEqual(scores, [26, 36, 57, 68, 79]);
  assert.equal(rankings[0].attempts, 6);
});

test('deve desempatar por menor número de tentativas', () => {
  const storage = createFakeStorage();
  saveRound(storage, { date: '2026-12-01T10:00:00Z', attempts: 9, durationMs: 51000 }); // 60
  saveRound(storage, { date: '2026-12-02T10:00:00Z', attempts: 7, durationMs: 53000 }); // 60

  const rankings = loadRankings(storage);

  assert.equal(rankings[0].attempts, 7);
  assert.equal(rankings[1].attempts, 9);
});

test('deve limpar todos os recordes', () => {
  const storage = createFakeStorage();
  saveRound(storage, { date: '2026-12-01T10:00:00Z', attempts: 6, durationMs: 30000 });

  clearRankings(storage);

  assert.deepEqual(loadRankings(storage), []);
  assert.equal(storage.dump()[RANKING_KEY], undefined);
});

test('não deve lançar exceção quando a escrita falha', () => {
  const storage = {
    getItem: () => null,
    setItem: () => { throw new Error('quota exceeded'); },
    removeItem: () => {}
  };

  assert.doesNotThrow(() =>
    saveRound(storage, { date: '2026-12-01T10:00:00Z', attempts: 6, durationMs: 30000 })
  );
});

test('deve formatar duração como mm:ss', () => {
  assert.equal(formatDuration(0), '00:00');
  assert.equal(formatDuration(59000), '00:59');
  assert.equal(formatDuration(60000), '01:00');
  assert.equal(formatDuration(60500), '01:00');
  assert.equal(formatDuration(4520000), '75:20');
});

test('deve formatar data como dd/mm/aa', () => {
  const date = new Date(2026, 11, 6, 15, 30);

  assert.equal(formatDate(date.toISOString()), '06/12/26');
});
