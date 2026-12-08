import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialProgress } from '../achievements.js';
import { clearRankings } from '../scripts.js';
import { createAchievementProgress } from '../achievement-progress.js';

const KEY = 'memogato.progress.v1';
const DATE = '2026-12-07T10:00:00.000Z';
const NEXT = '2026-12-07T11:00:00.000Z';

function fakeStorage(initial = {}) {
  const data = { ...initial };
  return {
    reads: [], writes: [], failRead: false, failWrite: false,
    getItem(key) {
      this.reads.push(key);
      if (this.failRead) throw new Error('read unavailable');
      return Object.hasOwn(data, key) ? data[key] : null;
    },
    setItem(key, value) {
      this.writes.push([key, value]);
      if (this.failWrite) throw new Error('quota exceeded');
      data[key] = value;
    },
    dump: () => ({ ...data })
  };
}

function finish(controller, level = 'easy', date = DATE) {
  return controller.completeRound(controller.beginRound(level), date);
}

test('AB-10/11: conclusão é única mesmo após outra partida e snapshots não vazam referências', () => {
  const storage = fakeStorage();
  const controller = createAchievementProgress({ storage });
  const handle = controller.beginRound('hard');
  const first = controller.completeRound(handle, DATE);
  assert.deepEqual(first.newlyUnlocked, ['first-hard-completion']);
  assert.equal(first.snapshot.completions.hard, 1);
  assert.equal(first.persistenceStatus, 'saved');
  assert.deepEqual(JSON.parse(storage.dump()[KEY]), first.snapshot);
  first.snapshot.completions.hard = 100;
  first.newlyUnlocked.push('fake');
  assert.deepEqual(controller.completeRound(handle, NEXT).newlyUnlocked, []);
  finish(controller, 'hard', NEXT);
  assert.deepEqual(controller.completeRound(handle, NEXT).newlyUnlocked, []);
  assert.equal(controller.getSnapshot().snapshot.completions.hard, 2);
  assert.equal(controller.getSnapshot().snapshot.unlockedAt['first-hard-completion'], DATE);
  assert.equal(storage.writes.length, 2);
  assert.deepEqual(storage.reads, [KEY]);
});

test('AB-04: início, cancelamento, substituição e handles estrangeiros não contam', () => {
  const storage = fakeStorage();
  const controller = createAchievementProgress({ storage });
  const cancelled = controller.beginRound('easy');
  controller.cancelRound(cancelled);
  assert.deepEqual(controller.completeRound(cancelled, DATE).newlyUnlocked, []);
  const replaced = controller.beginRound('medium');
  const current = controller.beginRound('easy');
  controller.cancelRound(replaced);
  const foreign = createAchievementProgress({ storage: fakeStorage() }).beginRound('hard');
  for (const handle of [replaced, foreign, {}, null, undefined, 'easy', 1]) {
    controller.cancelRound(handle);
    assert.deepEqual(controller.completeRound(handle, DATE).newlyUnlocked, []);
  }
  assert.deepEqual(controller.getSnapshot().snapshot, createInitialProgress());
  assert.equal(storage.writes.length, 0);
  assert.equal(controller.completeRound(current, DATE).snapshot.completions.easy, 1);
});

test('nível ou data inválidos não consomem a partida válida', () => {
  const storage = fakeStorage();
  const controller = createAchievementProgress({ storage });
  const handle = controller.beginRound('hard');
  for (const level of ['expert', '__proto__', 'constructor', null, undefined]) {
    assert.equal(controller.beginRound(level), null);
  }
  for (const date of [undefined, null, '', 'invalid', '2026-12-07T10:00:00Z']) {
    assert.deepEqual(controller.completeRound(handle, date).newlyUnlocked, []);
  }
  assert.equal(storage.writes.length, 0);
  assert.deepEqual(controller.completeRound(handle, DATE).newlyUnlocked, ['first-hard-completion']);
});

test('AB-15/16: falha mantém concessão e retry só ocorre na próxima vitória com snapshot inteiro', () => {
  const storage = fakeStorage({ [KEY]: JSON.stringify({
    version: 1, completions: { easy: 4, medium: 0, hard: 0 }, unlockedAt: {}
  }) });
  const original = storage.dump()[KEY];
  const controller = createAchievementProgress({ storage });
  storage.failWrite = true;
  const handle = controller.beginRound('easy');
  const fifth = controller.completeRound(handle, DATE);
  assert.equal(fifth.persistenceStatus, 'pending-write');
  assert.deepEqual(fifth.newlyUnlocked, ['five-games-one-level']);
  assert.equal(storage.dump()[KEY], original);
  controller.getSnapshot();
  controller.completeRound(handle, NEXT);
  assert.equal(storage.writes.length, 1);
  storage.failWrite = false;
  const sixth = finish(controller, 'easy', NEXT);
  assert.equal(sixth.persistenceStatus, 'saved');
  assert.deepEqual(sixth.newlyUnlocked, []);
  assert.equal(sixth.snapshot.completions.easy, 6);
  assert.equal(sixth.snapshot.unlockedAt['five-games-one-level'], DATE);
  assert.deepEqual(JSON.parse(storage.dump()[KEY]), sixth.snapshot);
  assert.equal(storage.writes.length, 2);
});

test('AB-13/14: reload preserva concessões sem anúncio e ranking permanece intocado', () => {
  const storage = fakeStorage({ 'memogato.rankings': 'legacy rankings' });
  const controller = createAchievementProgress({ storage });
  finish(controller, 'hard');
  const reloaded = createAchievementProgress({ storage });
  assert.deepEqual(reloaded.getSnapshot(), controller.getSnapshot());
  assert.deepEqual(finish(reloaded, 'hard', NEXT).newlyUnlocked, []);
  assert.equal(storage.dump()['memogato.rankings'], 'legacy rankings');
  assert.ok(storage.writes.every(([key]) => key === KEY));
});

test('AB-17/18: sessão temporária nunca escreve mesmo após storage voltar; novo bootstrap relê', () => {
  for (const brokenRead of [false, true]) {
    const storage = fakeStorage({ [KEY]: '{invalid' });
    storage.failRead = brokenRead;
    const controller = createAchievementProgress({ storage });
    storage.failRead = false;
    const result = finish(controller, 'hard');
    assert.equal(result.persistenceStatus, 'temporary');
    assert.deepEqual(result.newlyUnlocked, ['first-hard-completion']);
    finish(controller, 'easy');
    assert.equal(storage.writes.length, 0);
    assert.equal(storage.dump()[KEY], '{invalid');
    assert.deepEqual(storage.reads, [KEY]);
    const reloaded = createAchievementProgress({ storage });
    assert.deepEqual(reloaded.getSnapshot().snapshot, createInitialProgress());
    assert.deepEqual(storage.reads, [KEY, KEY]);
  }
});

test('falhas consecutivas acumulam todos os níveis e persistem concessões atomicamente', () => {
  const storage = fakeStorage();
  storage.failWrite = true;
  const controller = createAchievementProgress({ storage });
  finish(controller, 'easy');
  finish(controller, 'medium');
  const hard = finish(controller, 'hard', NEXT);
  assert.equal(hard.persistenceStatus, 'pending-write');
  assert.deepEqual(hard.newlyUnlocked, ['first-hard-completion', 'all-levels-played']);
  assert.equal(storage.dump()[KEY], undefined);
  storage.failWrite = false;
  const saved = finish(controller, 'easy', NEXT);
  assert.deepEqual(saved.newlyUnlocked, []);
  assert.deepEqual(saved.snapshot.completions, { easy: 2, medium: 1, hard: 1 });
  assert.equal(saved.snapshot.unlockedAt['all-levels-played'], NEXT);
  assert.deepEqual(JSON.parse(storage.dump()[KEY]), saved.snapshot);
  assert.equal(storage.writes.length, 4);
});

test('memória e deduplicação são atualizadas antes de tentar a escrita', () => {
  let controller;
  let handle;
  let writes = 0;
  const storage = {
    getItem: () => null,
    setItem() {
      writes += 1;
      assert.equal(controller.getSnapshot().snapshot.completions.hard, 1);
      assert.equal(controller.getSnapshot().persistenceStatus, 'pending-write');
      assert.deepEqual(controller.completeRound(handle, NEXT).newlyUnlocked, []);
    }
  };
  controller = createAchievementProgress({ storage });
  handle = controller.beginRound('hard');
  const result = controller.completeRound(handle, DATE);
  assert.equal(result.persistenceStatus, 'saved');
  controller.cancelRound(handle);
  assert.equal(controller.getSnapshot().snapshot.completions.hard, 1);
  assert.equal(writes, 1);
});

test('AB-14: limpar ranking de qualquer nível preserva o progresso persistido', () => {
  const record = { date: DATE, attempts: 12, durationMs: 6000 };
  const storage = fakeStorage({
    'memogato.rankings': JSON.stringify({ easy: [record], medium: [record], hard: [record] })
  });
  const controller = createAchievementProgress({ storage });
  finish(controller, 'hard');
  const original = storage.dump()[KEY];
  for (const level of ['easy', 'medium', 'hard']) {
    clearRankings(storage, level);
    assert.equal(storage.dump()[KEY], original);
  }
  assert.equal(createAchievementProgress({ storage }).getSnapshot().snapshot.completions.hard, 1);
});

test('novo bootstrap recupera snapshot original após falha de leitura, sem memória temporária', () => {
  const storage = fakeStorage();
  finish(createAchievementProgress({ storage }), 'hard');
  const original = storage.dump()[KEY];
  storage.failRead = true;
  const temporary = createAchievementProgress({ storage });
  finish(temporary, 'easy');
  storage.failRead = false;
  const recovered = createAchievementProgress({ storage }).getSnapshot();
  assert.equal(recovered.persistenceStatus, 'saved');
  assert.deepEqual(recovered.snapshot.completions, { easy: 0, medium: 0, hard: 1 });
  assert.equal(storage.dump()[KEY], original);
  assert.equal(storage.writes.length, 1);
});

test('sem storage ainda permite completar e deduplicar na sessão temporária', () => {
  const controller = createAchievementProgress();
  const handle = controller.beginRound('hard');
  const result = controller.completeRound(handle, DATE);
  assert.deepEqual(result.newlyUnlocked, ['first-hard-completion']);
  assert.equal(result.persistenceStatus, 'temporary');
  assert.deepEqual(controller.completeRound(handle, NEXT).newlyUnlocked, []);
  assert.equal(controller.getSnapshot().snapshot.completions.hard, 1);
});

test('AB-01: ausência de progresso começa em zero sem consultar ranking legado', () => {
  const storage = fakeStorage({ 'memogato.rankings': '[{"level":"hard"}]' });
  const controller = createAchievementProgress({ storage });
  assert.deepEqual(controller.getSnapshot(), { snapshot: createInitialProgress(), persistenceStatus: 'saved' });
  controller.getSnapshot();
  assert.deepEqual(storage.reads, [KEY]);
  assert.deepEqual(storage.writes, []);
});

test('AB-13: carrega snapshot válido sem escrever nem compartilhar referências retornadas', () => {
  const snapshot = {
    version: 1, completions: { easy: 0, medium: 0, hard: 1 },
    unlockedAt: { 'first-hard-completion': DATE }
  };
  const storage = fakeStorage({ [KEY]: JSON.stringify(snapshot) });
  const controller = createAchievementProgress({ storage });
  const result = controller.getSnapshot();
  assert.deepEqual(result.snapshot, snapshot);
  result.snapshot.completions.hard = 100;
  result.snapshot.unlockedAt['first-hard-completion'] = NEXT;
  assert.deepEqual(controller.getSnapshot().snapshot, snapshot);
  assert.deepEqual(storage.writes, []);
});

for (const raw of ['', '{invalid', 'null', '[]', '{"version":2}', JSON.stringify({
  version: 1, completions: { easy: 0, medium: 0, hard: 1 }, unlockedAt: {}
})]) {
  test(`AB-17: preserva conteúdo inválido ${JSON.stringify(raw)} sem reparar`, () => {
    const storage = fakeStorage({ [KEY]: raw });
    const controller = createAchievementProgress({ storage });
    assert.deepEqual(controller.getSnapshot(), { snapshot: createInitialProgress(), persistenceStatus: 'temporary' });
    assert.equal(storage.dump()[KEY], raw);
    assert.deepEqual(storage.writes, []);
  });
}

test('AB-18: leitura indisponível e storage ausente produzem estado temporário', () => {
  const storage = fakeStorage({ [KEY]: 'original' });
  storage.failRead = true;
  assert.equal(createAchievementProgress({ storage }).getSnapshot().persistenceStatus, 'temporary');
  assert.equal(createAchievementProgress().getSnapshot().persistenceStatus, 'temporary');
  assert.equal(createAchievementProgress({ storage: null }).getSnapshot().persistenceStatus, 'temporary');
  assert.equal(storage.dump()[KEY], 'original');
  assert.deepEqual(storage.writes, []);
});
