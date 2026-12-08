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

test('LV-16: deve gravar a vitória com o nível jogado', () => {
  const storage = createFakeStorage();
  saveRound(storage, { date: '2026-12-07T10:00:00Z', attempts: 20, durationMs: 60000, level: 'hard' });

  const [saved] = JSON.parse(storage.dump()[RANKING_KEY]);
  assert.equal(saved.level, 'hard');
});

test('LV-17: difícil precede fácil mesmo com pontuação pior', () => {
  const storage = createFakeStorage();
  saveRound(storage, { date: '2026-12-01T10:00:00Z', attempts: 6, durationMs: 6000, level: 'easy' });
  saveRound(storage, { date: '2026-12-02T10:00:00Z', attempts: 100, durationMs: 300000, level: 'hard' });

  const rankings = loadRankings(storage);
  assert.equal(rankings[0].level, 'hard');
  assert.equal(rankings[1].level, 'easy');
});

test('LV-18: médio fica entre difícil e fáceis', () => {
  const storage = createFakeStorage();
  saveRound(storage, { date: '2026-12-01T10:00:00Z', attempts: 6, durationMs: 6000, level: 'easy' });
  saveRound(storage, { date: '2026-12-02T10:00:00Z', attempts: 100, durationMs: 300000, level: 'hard' });
  saveRound(storage, { date: '2026-12-03T10:00:00Z', attempts: 50, durationMs: 120000, level: 'medium' });

  const levels = loadRankings(storage).map(r => r.level);
  assert.deepEqual(levels, ['hard', 'medium', 'easy']);
});

test('LV-19: mesmo nível ordena por score da fórmula atual', () => {
  const storage = createFakeStorage();
  saveRound(storage, { date: '2026-12-01T10:00:00Z', attempts: 10, durationMs: 20000, level: 'easy' }); // 30
  saveRound(storage, { date: '2026-12-02T10:00:00Z', attempts: 12, durationMs: 10000, level: 'easy' }); // 22

  const rankings = loadRankings(storage);
  assert.equal(rankings[0].attempts, 12);
  assert.equal(rankings[1].attempts, 10);
});

test('LV-20: empate de score no mesmo nível desempata por tentativas', () => {
  const storage = createFakeStorage();
  saveRound(storage, { date: '2026-12-01T10:00:00Z', attempts: 12, durationMs: 18000, level: 'medium' }); // 30
  saveRound(storage, { date: '2026-12-02T10:00:00Z', attempts: 10, durationMs: 20000, level: 'medium' }); // 30

  const rankings = loadRankings(storage);
  assert.equal(rankings[0].attempts, 10);
  assert.equal(rankings[1].attempts, 12);
});

test('LV-21: empate completo preserva ordem relativa sem desempate por milissegundos', () => {
  const storage = createFakeStorage();
  const first = { date: '2026-12-01T10:00:00Z', attempts: 10, durationMs: 20500, level: 'easy' };
  const second = { date: '2026-12-02T10:00:00Z', attempts: 10, durationMs: 20100, level: 'easy' };
  saveRound(storage, first);
  saveRound(storage, second);

  const rankings = loadRankings(storage);
  assert.equal(rankings[0].date, first.date);
  assert.equal(rankings[1].date, second.date);
});

test('LV-22: difícil desloca fáceis e mantém top-5', () => {
  const storage = createFakeStorage();
  for (let i = 0; i < 5; i += 1) {
    saveRound(storage, { date: `2026-12-0${i + 1}T10:00:00Z`, attempts: 6 + i, durationMs: 30000, level: 'easy' });
  }
  saveRound(storage, { date: '2026-12-07T10:00:00Z', attempts: 200, durationMs: 600000, level: 'hard' });

  const rankings = loadRankings(storage);
  assert.equal(rankings.length, 5);
  assert.equal(rankings[0].level, 'hard');
  assert.equal(rankings.filter(r => r.level === 'easy').length, 4);
});

test('LV-23: cinco difíceis excluem novo médio ou fácil', () => {
  const storage = createFakeStorage();
  for (let i = 0; i < 5; i += 1) {
    saveRound(storage, { date: `2026-12-0${i + 1}T10:00:00Z`, attempts: 100 + i, durationMs: 300000, level: 'hard' });
  }
  saveRound(storage, { date: '2026-12-07T10:00:00Z', attempts: 9, durationMs: 20000, level: 'medium' });
  saveRound(storage, { date: '2026-12-08T10:00:00Z', attempts: 6, durationMs: 10000, level: 'easy' });

  const rankings = loadRankings(storage);
  assert.equal(rankings.length, 5);
  assert.ok(rankings.every(r => r.level === 'hard'));
});

test('LV-26/LV-40: legado sem nível é tratado como fácil preservando dados', () => {
  const legacy = { date: '2026-11-30T10:00:00Z', attempts: 6, durationMs: 30000 };
  const storage = createFakeStorage({ [RANKING_KEY]: JSON.stringify([legacy]) });

  const [loaded] = loadRankings(storage);
  assert.equal(loaded.level, 'easy');
  assert.equal(loaded.attempts, 6);
  assert.equal(loaded.durationMs, 30000);
  assert.equal(loaded.date, legacy.date);

  saveRound(storage, { date: '2026-12-07T10:00:00Z', attempts: 30, durationMs: 90000, level: 'medium' });
  const rankings = loadRankings(storage);
  assert.equal(rankings[0].level, 'medium');
  assert.equal(rankings[1].level, 'easy');
  assert.equal(rankings[1].date, legacy.date);
});

test('LV-30: leitura não escreve; gravação descarta inválidos e preserva legados', () => {
  const entries = [
    { date: '2026-12-01T10:00:00Z', attempts: 6, durationMs: 30000, level: 'hard' },
    { date: '2026-12-02T10:00:00Z', attempts: 6, durationMs: 30000 }, // legado → easy
    { date: '2026-12-03T10:00:00Z', attempts: 6, durationMs: 30000, level: null },
    { date: '2026-12-04T10:00:00Z', attempts: 6, durationMs: 30000, level: '' },
    { date: '2026-12-05T10:00:00Z', attempts: 6, durationMs: 30000, level: 'expert' }
  ];
  const storage = createFakeStorage({ [RANKING_KEY]: JSON.stringify(entries) });

  const loaded = loadRankings(storage);
  assert.equal(loaded.length, 2);
  assert.equal(loaded[0].level, 'hard');
  assert.equal(loaded[1].level, 'easy');
  assert.equal(JSON.parse(storage.dump()[RANKING_KEY]).length, 5, 'leitura não deve escrever');

  saveRound(storage, { date: '2026-12-07T10:00:00Z', attempts: 40, durationMs: 90000, level: 'medium' });

  const persisted = JSON.parse(storage.dump()[RANKING_KEY]);
  assert.equal(persisted.length, 3);
  assert.deepEqual(persisted.map(r => r.level), ['hard', 'medium', 'easy']);
  assert.ok(persisted.every(r => r.level && r.level !== 'expert'));
  assert.equal(persisted[2].date, '2026-12-02T10:00:00Z');
});

test('LV-30: falha de escrita preserva o storage anterior', () => {
  const original = JSON.stringify([
    { date: '2026-12-01T10:00:00Z', attempts: 6, durationMs: 30000, level: null },
    { date: '2026-12-02T10:00:00Z', attempts: 8, durationMs: 40000 }
  ]);
  let current = original;
  const storage = {
    getItem: key => (key === RANKING_KEY ? current : null),
    setItem: () => { throw new Error('quota exceeded'); },
    removeItem: () => {}
  };

  assert.doesNotThrow(() =>
    saveRound(storage, { date: '2026-12-07T10:00:00Z', attempts: 20, durationMs: 60000, level: 'easy' })
  );
  assert.equal(current, original);
});

test('LV-28: falha de escrita não interrompe a partida', () => {
  const storage = {
    getItem: () => JSON.stringify([{ date: '2026-12-01T10:00:00Z', attempts: 6, durationMs: 30000, level: 'easy' }]),
    setItem: () => { throw new Error('quota exceeded'); },
    removeItem: () => {}
  };

  assert.doesNotThrow(() =>
    saveRound(storage, { date: '2026-12-07T10:00:00Z', attempts: 6, durationMs: 30000, level: 'hard' })
  );
});

test('LV-40: nível inválido não aparece nem em leitura isolada', () => {
  const storage = createFakeStorage({
    [RANKING_KEY]: JSON.stringify([
      { date: '2026-12-01T10:00:00Z', attempts: 6, durationMs: 30000, level: 'expert' }
    ])
  });

  assert.deepEqual(loadRankings(storage), []);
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
