import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RANKING_KEY,
  RANKING_MAX,
  computeScore,
  loadRankings,
  saveRound,
  clearRankings,
  initialRankingsLevel,
  formatDuration,
  formatDate
} from '../scripts.js';

const EMPTY_RANKINGS = { easy: [], medium: [], hard: [] };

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

test('deve ler listas vazias por nível quando a chave não existe', () => {
  const storage = createFakeStorage();

  assert.deepEqual(loadRankings(storage), EMPTY_RANKINGS);
  assert.equal(storage.dump()[RANKING_KEY], undefined, 'leitura não deve escrever');
});

test('deve resetar quando o JSON está corrompido', () => {
  const storage = createFakeStorage({ [RANKING_KEY]: '{invalid json' });

  assert.deepEqual(loadRankings(storage), EMPTY_RANKINGS);
  assert.deepEqual(JSON.parse(storage.dump()[RANKING_KEY]), EMPTY_RANKINGS);
});

test('deve resetar o payload legado em array plano sem migrar registros', () => {
  const legacy = [
    { date: '2026-12-01T10:00:00Z', attempts: 6, durationMs: 30000, level: 'easy' },
    { date: '2026-12-02T10:00:00Z', attempts: 30, durationMs: 90000, level: 'hard' }
  ];
  const storage = createFakeStorage({ [RANKING_KEY]: JSON.stringify(legacy) });

  assert.deepEqual(loadRankings(storage), EMPTY_RANKINGS);
  assert.deepEqual(JSON.parse(storage.dump()[RANKING_KEY]), EMPTY_RANKINGS);
});

test('deve resetar quando um nível presente não é lista', () => {
  const storage = createFakeStorage({
    [RANKING_KEY]: JSON.stringify({ easy: 5, medium: [], hard: [] })
  });

  assert.deepEqual(loadRankings(storage), EMPTY_RANKINGS);
  assert.deepEqual(JSON.parse(storage.dump()[RANKING_KEY]), EMPTY_RANKINGS);
});

test('deve ler lista ausente em objeto válido como vazia sem reescrever', () => {
  const entry = { date: '2026-12-01T10:00:00Z', attempts: 6, durationMs: 30000 };
  const payload = { easy: [entry] };
  const storage = createFakeStorage({ [RANKING_KEY]: JSON.stringify(payload) });

  const rankings = loadRankings(storage);

  assert.deepEqual(rankings.easy, [entry]);
  assert.deepEqual(rankings.medium, []);
  assert.deepEqual(rankings.hard, []);
  assert.equal(storage.dump()[RANKING_KEY], JSON.stringify(payload), 'leitura não deve reescrever');
});

test('deve descartar entradas que não são objetos dentro de uma lista válida', () => {
  const valid = { date: '2026-12-01T10:00:00Z', attempts: 6, durationMs: 30000 };
  const storage = createFakeStorage({
    [RANKING_KEY]: JSON.stringify({ easy: [null, 'x', valid], medium: [], hard: [] })
  });

  assert.deepEqual(loadRankings(storage).easy, [valid]);
});

test('deve manter apenas top-5 por nível ordenado por score', () => {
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
  rounds.forEach(round => saveRound(storage, { ...round, level: 'easy' }));

  const rankings = loadRankings(storage);

  assert.equal(rankings.easy.length, RANKING_MAX);
  assert.equal(RANKING_MAX, 5);
  const scores = rankings.easy.map(computeScore);
  assert.deepEqual(scores, [26, 36, 57, 68, 79]);
  assert.equal(rankings.easy[0].attempts, 6);
});

test('deve desempatar por menor número de tentativas', () => {
  const storage = createFakeStorage();
  saveRound(storage, { date: '2026-12-01T10:00:00Z', attempts: 9, durationMs: 51000, level: 'medium' }); // 60
  saveRound(storage, { date: '2026-12-02T10:00:00Z', attempts: 7, durationMs: 53000, level: 'medium' }); // 60

  const rankings = loadRankings(storage);

  assert.equal(rankings.medium[0].attempts, 7);
  assert.equal(rankings.medium[1].attempts, 9);
});

test('empate completo preserva a ordem de inserção', () => {
  const storage = createFakeStorage();
  const first = { date: '2026-12-01T10:00:00Z', attempts: 10, durationMs: 20500, level: 'easy' };
  const second = { date: '2026-12-02T10:00:00Z', attempts: 10, durationMs: 20100, level: 'easy' };
  saveRound(storage, first);
  saveRound(storage, second);

  const rankings = loadRankings(storage);

  assert.equal(rankings.easy[0].date, first.date);
  assert.equal(rankings.easy[1].date, second.date);
});

test('cinco difíceis não eliminam recordes de fácil ou médio', () => {
  const storage = createFakeStorage();
  for (let i = 0; i < 5; i += 1) {
    saveRound(storage, { date: `2026-12-0${i + 1}T10:00:00Z`, attempts: 100 + i, durationMs: 300000, level: 'hard' });
  }
  saveRound(storage, { date: '2026-12-07T10:00:00Z', attempts: 9, durationMs: 20000, level: 'medium' });
  saveRound(storage, { date: '2026-12-08T10:00:00Z', attempts: 6, durationMs: 10000, level: 'easy' });

  const rankings = loadRankings(storage);

  assert.equal(rankings.hard.length, 5);
  assert.equal(rankings.medium.length, 1);
  assert.equal(rankings.easy.length, 1);
});

test('deve gravar a vitória somente na lista do nível jogado', () => {
  const storage = createFakeStorage();
  saveRound(storage, { date: '2026-12-07T10:00:00Z', attempts: 20, durationMs: 60000, level: 'hard' });

  const persisted = JSON.parse(storage.dump()[RANKING_KEY]);

  assert.equal(persisted.hard.length, 1);
  assert.equal(persisted.hard[0].attempts, 20);
  assert.equal(persisted.easy.length, 0);
  assert.equal(persisted.medium.length, 0);
  assert.equal(persisted.hard[0].level, undefined, 'nível implícito pelo grupo');
});

test('não deve gravar rodada sem nível ou com nível inválido', () => {
  const storage = createFakeStorage();

  saveRound(storage, { date: '2026-12-01T10:00:00Z', attempts: 6, durationMs: 30000 });
  saveRound(storage, { date: '2026-12-02T10:00:00Z', attempts: 6, durationMs: 30000, level: 'expert' });

  assert.equal(storage.dump()[RANKING_KEY], undefined);
});

test('deve limpar apenas o nível informado preservando a chave', () => {
  const storage = createFakeStorage();
  saveRound(storage, { date: '2026-12-01T10:00:00Z', attempts: 6, durationMs: 30000, level: 'easy' });
  saveRound(storage, { date: '2026-12-02T10:00:00Z', attempts: 30, durationMs: 90000, level: 'hard' });

  clearRankings(storage, 'easy');

  const rankings = loadRankings(storage);
  assert.deepEqual(rankings.easy, []);
  assert.equal(rankings.hard.length, 1);
  assert.ok(storage.dump()[RANKING_KEY], 'a chave não deve ser removida');
});

test('não deve lançar exceção quando a escrita falha', () => {
  const storage = {
    getItem: () => null,
    setItem: () => { throw new Error('quota exceeded'); },
    removeItem: () => {}
  };

  assert.doesNotThrow(() =>
    saveRound(storage, { date: '2026-12-07T10:00:00Z', attempts: 6, durationMs: 30000, level: 'easy' })
  );
});

test('falha de escrita preserva o storage anterior', () => {
  const original = JSON.stringify({ easy: [{ date: '2026-12-01T10:00:00Z', attempts: 6, durationMs: 30000 }] });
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

test('seleção inicial segue prioridade médio → fácil → difícil', () => {
  const withAll = { easy: [{}], medium: [{}], hard: [{}] };
  const onlyEasyAndHard = { easy: [{}], medium: [], hard: [{}] };
  const onlyHard = { easy: [], medium: [], hard: [{}] };
  const allEmpty = { easy: [], medium: [], hard: [] };

  assert.equal(initialRankingsLevel(withAll), 'medium');
  assert.equal(initialRankingsLevel(onlyEasyAndHard), 'easy');
  assert.equal(initialRankingsLevel(onlyHard), 'hard');
  assert.equal(initialRankingsLevel(allEmpty), 'medium');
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
