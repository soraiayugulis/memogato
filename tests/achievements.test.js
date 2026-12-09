import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACHIEVEMENTS,
  createInitialProgress,
  applyCompletion,
  isValidProgress
} from '../achievements.js';
const FIRST_DATE = '2026-12-07T10:00:00.000Z';
const NEXT_DATE = '2026-12-07T11:00:00.000Z';

function complete(progress, level, completedAt = FIRST_DATE) {
  return applyCompletion(progress, { level, completedAt });
}

function completeSequence(levels) {
  return levels.reduce((progress, level) => complete(progress, level).progress, createInitialProgress());
}

describe('transições de conquistas', () => {
  for (const level of ['easy', 'medium']) {
    test(`AB-24: concluir ${level} incrementa somente seu contador sem conceder conquista`, () => {
      const result = complete(createInitialProgress(), level);

      assert.deepEqual(result, {
        progress: {
          version: 1,
          completions: { easy: 0, medium: 0, hard: 0, [level]: 1 },
          unlockedAt: {}
        },
        newlyUnlocked: []
      });
    });
  }

  test('AB-05: primeira difícil concede desafio aceito uma vez e preserva a primeira data', () => {
    const first = complete(createInitialProgress(), 'hard');
    const second = complete(first.progress, 'hard', NEXT_DATE);

    assert.deepEqual(first.newlyUnlocked, ['first-hard-completion']);
    assert.deepEqual(first.progress.unlockedAt, { 'first-hard-completion': FIRST_DATE });
    assert.deepEqual(first.progress.completions, { easy: 0, medium: 0, hard: 1 });
    assert.deepEqual(second.newlyUnlocked, []);
    assert.equal(second.progress.completions.hard, 2);
    assert.deepEqual(second.progress.unlockedAt, first.progress.unlockedAt);
  });

  for (const level of ['easy', 'medium', 'hard']) {
    test(`AB-06: quarta, quinta e sexta conclusões no ${level} delimitam a segunda conquista`, () => {
      const fourth = completeSequence(Array(4).fill(level));
      const fifth = complete(fourth, level, NEXT_DATE);
      const sixth = complete(fifth.progress, level, '2026-12-07T12:00:00.000Z');

      assert.equal(fourth.completions[level], 4);
      assert.equal(Object.hasOwn(fourth.unlockedAt, 'five-games-one-level'), false);
      assert.equal(fifth.progress.completions[level], 5);
      assert.deepEqual(fifth.newlyUnlocked, ['five-games-one-level']);
      assert.equal(fifth.progress.unlockedAt['five-games-one-level'], NEXT_DATE);
      assert.equal(sixth.progress.completions[level], 6);
      assert.deepEqual(sixth.newlyUnlocked, []);
      assert.deepEqual(sixth.progress.unlockedAt, fifth.progress.unlockedAt);
    });
  }

  test('AB-07: duas fáceis, duas médias e uma difícil não somam cinco no mesmo nível', () => {
    const progress = completeSequence(['easy', 'easy', 'medium', 'medium']);
    const result = complete(progress, 'hard', NEXT_DATE);

    assert.deepEqual(result.progress.completions, { easy: 2, medium: 2, hard: 1 });
    assert.deepEqual(result.newlyUnlocked, ['first-hard-completion', 'all-levels-played']);
    assert.equal(Object.hasOwn(result.progress.unlockedAt, 'five-games-one-level'), false);
  });

  test('AB-08: primeira difícil após fácil e médio concede duas em ordem e com a mesma data', () => {
    const progress = completeSequence(['easy', 'medium']);
    const result = complete(progress, 'hard', NEXT_DATE);

    assert.deepEqual(result.newlyUnlocked, ['first-hard-completion', 'all-levels-played']);
    assert.deepEqual(result.progress.unlockedAt, {
      'first-hard-completion': NEXT_DATE,
      'all-levels-played': NEXT_DATE
    });
  });

  test('AB-09: quinta média concede a segunda sem concluir todos os níveis', () => {
    const progress = completeSequence(['easy', 'easy', 'easy', ...Array(4).fill('medium')]);
    const result = complete(progress, 'medium');

    assert.deepEqual(result.progress.completions, { easy: 3, medium: 5, hard: 0 });
    assert.deepEqual(result.newlyUnlocked, ['five-games-one-level']);
    assert.equal(Object.hasOwn(result.progress.unlockedAt, 'all-levels-played'), false);
  });

  test('terceira conquista é concedida também quando fácil ou médio é o último nível', () => {
    for (const [previous, last] of [[['hard', 'medium'], 'easy'], [['easy', 'hard'], 'medium']]) {
      const progress = completeSequence(previous);
      const result = complete(progress, last, NEXT_DATE);

      assert.deepEqual(result.newlyUnlocked, ['all-levels-played']);
      assert.equal(result.progress.unlockedAt['first-hard-completion'], FIRST_DATE);
      assert.equal(result.progress.unlockedAt['all-levels-played'], NEXT_DATE);
      assert.deepEqual(complete(result.progress, last).newlyUnlocked, []);
    }
  });

  test('cinco conclusões posteriores em outro nível não reconcedem a segunda conquista', () => {
    const first = completeSequence(Array(5).fill('easy'));
    const result = completeSequence([...Array(5).fill('easy'), ...Array(5).fill('hard')]);
    const next = complete(result, 'hard', NEXT_DATE);

    assert.deepEqual(result.completions, { easy: 5, medium: 0, hard: 5 });
    assert.equal(Object.keys(result.unlockedAt).length, 2);
    assert.equal(result.unlockedAt['five-games-one-level'], first.unlockedAt['five-games-one-level']);
    assert.deepEqual(next.newlyUnlocked, []);
    assert.deepEqual(next.progress.unlockedAt, result.unlockedAt);
  });

  test('AB-24: mesmos inputs produzem a mesma saída sem mutar ou compartilhar objetos de entrada', () => {
    const progress = completeSequence(['easy', 'medium']);
    const before = structuredClone(progress);
    Object.freeze(progress.completions);
    Object.freeze(progress.unlockedAt);
    Object.freeze(progress);
    const completion = Object.freeze({ level: 'hard', completedAt: NEXT_DATE });

    const first = applyCompletion(progress, completion);
    const second = applyCompletion(progress, completion);

    assert.deepEqual(first, second);
    assert.deepEqual(progress, before);
    assert.notEqual(first.progress, progress);
    assert.notEqual(first.progress.completions, progress.completions);
    assert.notEqual(first.progress.unlockedAt, progress.unlockedAt);
    first.progress.completions.easy = 100;
    first.progress.unlockedAt['first-hard-completion'] = FIRST_DATE;
    assert.equal(second.progress.completions.easy, 1);
    assert.equal(second.progress.unlockedAt['first-hard-completion'], NEXT_DATE);
  });
});

describe('limites e entradas inválidas', () => {
  for (const level of ['easy', 'medium', 'hard']) {
    test(`AB-25: contador ${level} satura sem overflow nem reconcessão`, () => {
      const progress = {
        version: 1,
        completions: { easy: 1, medium: 1, hard: 1, [level]: Number.MAX_SAFE_INTEGER - 1 },
        unlockedAt: {
          'first-hard-completion': FIRST_DATE,
          'five-games-one-level': FIRST_DATE,
          'all-levels-played': FIRST_DATE
        }
      };
      const lastSafe = complete(progress, level, NEXT_DATE);
      const saturated = complete(lastSafe.progress, level, NEXT_DATE);

      assert.equal(lastSafe.progress.completions[level], Number.MAX_SAFE_INTEGER);
      assert.deepEqual(saturated.progress, lastSafe.progress);
      assert.deepEqual(lastSafe.newlyUnlocked, []);
      assert.deepEqual(saturated.newlyUnlocked, []);
      assert.ok(isValidProgress(saturated.progress));
    });
  }

  test('nível ausente, desconhecido ou herdado não produz efeitos', () => {
    const progress = createInitialProgress();
    for (const level of [undefined, null, '', 'expert', 'EASY', 'fácil', 'constructor', '__proto__', 1, {}, []]) {
      assert.deepEqual(complete(progress, level), { progress, newlyUnlocked: [] });
    }
    assert.deepEqual(progress, createInitialProgress());
  });

  test('conclusão ausente ou malformada não lança nem altera progresso', () => {
    const progress = createInitialProgress();
    for (const completion of [undefined, null, false, 1, 'hard', [], {}]) {
      assert.deepEqual(applyCompletion(progress, completion), { progress, newlyUnlocked: [] });
    }
  });

  test('horário inválido ou não canônico não incrementa nem concede', () => {
    const progress = completeSequence(['easy', 'medium']);
    for (const completedAt of [
      undefined, null, 0, new Date(FIRST_DATE), '', 'inválida',
      '2026-12-07', '2026-12-07T10:00:00Z', '2026-12-07T10:00:00.000+00:00',
      '2026-12-07T11:00:00.000+01:00', '2026-02-30T10:00:00.000Z'
    ]) {
      assert.deepEqual(applyCompletion(progress, { level: 'hard', completedAt }), {
        progress, newlyUnlocked: []
      });
    }
  });
});

function changedProgress(change, base = createInitialProgress()) {
  const progress = structuredClone(base);
  change(progress);
  return progress;
}

function invalidProgressCases() {
  const hard = {
    version: 1,
    completions: { easy: 0, medium: 0, hard: 1 },
    unlockedAt: { 'first-hard-completion': FIRST_DATE }
  };
  return [
    ['objeto vazio', {}],
    ['array', []],
    ['null', null],
    ['undefined', undefined],
    ['booleano', false],
    ['número', 1],
    ['string JSON', JSON.stringify(createInitialProgress())],
    ['versão ausente', changedProgress(p => { delete p.version; })],
    ['versão desconhecida', changedProgress(p => { p.version = 2; })],
    ['versão string', changedProgress(p => { p.version = '1'; })],
    ['campo extra na raiz', changedProgress(p => { p.roundId = 'old-round'; })],
    ['contadores ausentes', changedProgress(p => { delete p.completions; })],
    ['contadores null', changedProgress(p => { p.completions = null; })],
    ['contadores array', changedProgress(p => { p.completions = []; })],
    ['nível extra', changedProgress(p => { p.completions.expert = 1; })],
    ['mapa de concessões ausente', changedProgress(p => { delete p.unlockedAt; })],
    ['mapa de concessões null', changedProgress(p => { p.unlockedAt = null; })],
    ['mapa de concessões array', changedProgress(p => { p.unlockedAt = []; })],
    ['ID desconhecido', changedProgress(p => { p.unlockedAt.unknown = FIRST_DATE; })],
    ['ID constructor', changedProgress(p => { p.unlockedAt.constructor = FIRST_DATE; })],
    ['ID __proto__', { ...createInitialProgress(), unlockedAt: JSON.parse('{"__proto__":"2026-12-07T10:00:00.000Z"}') }],
    ['primeira difícil sem concessão', changedProgress(p => { p.completions.hard = 1; })],
    ['primeira difícil sem condição', changedProgress(p => { p.unlockedAt['first-hard-completion'] = FIRST_DATE; })],
    ['cinco no nível sem concessão', changedProgress(p => { p.completions.medium = 5; })],
    ['cinco no nível sem condição', changedProgress(p => { p.unlockedAt['five-games-one-level'] = FIRST_DATE; })],
    ['todos os níveis sem concessão', { ...hard, completions: { easy: 1, medium: 1, hard: 1 } }],
    ['todos os níveis sem condição', changedProgress(p => { p.unlockedAt['all-levels-played'] = FIRST_DATE; })],
    ...[undefined, null, 42, '', 'inválida', '2026-12-07T10:00:00Z',
      '2026-12-07T10:00:00.000+00:00', '2026-02-30T10:00:00.000Z'
    ].map((date, index) => [`data inválida ${index + 1}`, changedProgress(p => {
      p.unlockedAt['first-hard-completion'] = date;
    }, hard)])
  ];
}

describe('validação estrita do snapshot', () => {
  test('aceita progresso vazio, parcial e completo sem mutar a entrada', () => {
    const snapshots = [
      createInitialProgress(),
      { version: 1, completions: { easy: 4, medium: 0, hard: 0 }, unlockedAt: {} },
      {
        version: 1,
        completions: { easy: 0, medium: 0, hard: 1 },
        unlockedAt: { 'first-hard-completion': FIRST_DATE }
      },
      {
        version: 1,
        completions: { easy: 5, medium: 0, hard: 0 },
        unlockedAt: { 'five-games-one-level': FIRST_DATE }
      },
      {
        version: 1,
        completions: { easy: 1, medium: 1, hard: 1 },
        unlockedAt: { 'first-hard-completion': FIRST_DATE, 'all-levels-played': NEXT_DATE }
      },
      {
        version: 1,
        completions: { easy: 5, medium: 5, hard: 5 },
        unlockedAt: {
          'first-hard-completion': FIRST_DATE,
          'five-games-one-level': FIRST_DATE,
          'all-levels-played': NEXT_DATE
        }
      }
    ];
    for (const progress of snapshots) {
      const before = structuredClone(progress);
      assert.equal(isValidProgress(progress), true);
      assert.deepEqual(progress, before);
    }
  });

  for (const [name, progress] of invalidProgressCases()) {
    test(`rejeita ${name} sem reparar o snapshot`, () => {
      const before = structuredClone(progress);
      assert.equal(isValidProgress(progress), false);
      assert.deepEqual(progress, before);
      assert.deepEqual(complete(progress, 'hard'), { progress, newlyUnlocked: [] });
      assert.deepEqual(progress, before);
    });
  }

  for (const level of ['easy', 'medium', 'hard']) {
    test(`rejeita contador ${level} ausente, não inteiro seguro ou negativo`, () => {
      const missing = changedProgress(p => { delete p.completions[level]; });
      assert.equal(isValidProgress(missing), false);
      assert.deepEqual(complete(missing, level), { progress: missing, newlyUnlocked: [] });
      for (const value of [-1, 0.5, NaN, Infinity, -Infinity, '1', null, Number.MAX_SAFE_INTEGER + 1]) {
        const progress = changedProgress(p => { p.completions[level] = value; });
        assert.equal(isValidProgress(progress), false, String(value));
        assert.deepEqual(complete(progress, level), { progress, newlyUnlocked: [] });
      }
    });
  }

  test('toda transição válida mantém snapshot válido, inclusive sem novas concessões', () => {
    let progress = createInitialProgress();
    for (const level of ['medium', 'hard', ...Array(6).fill('easy'), ...Array(5).fill('medium')]) {
      progress = complete(progress, level).progress;
      assert.equal(isValidProgress(progress), true);
    }
  });
});

describe('catálogo de conquistas', () => {
  test('AB-20: mantém exatamente três IDs e chaves de texto na ordem aprovada', () => {
    assert.deepEqual(ACHIEVEMENTS.map(({ id, nameKey, descriptionKey }) => ({ id, nameKey, descriptionKey })), [
      {
        id: 'first-hard-completion',
        nameKey: 'achievement.first-hard-completion.name',
        descriptionKey: 'achievement.first-hard-completion.description'
      },
      {
        id: 'five-games-one-level',
        nameKey: 'achievement.five-games-one-level.name',
        descriptionKey: 'achievement.five-games-one-level.description'
      },
      {
        id: 'all-levels-played',
        nameKey: 'achievement.all-levels-played.name',
        descriptionKey: 'achievement.all-levels-played.description'
      }
    ]);
    assert.ok(Object.isFrozen(ACHIEVEMENTS));
    ACHIEVEMENTS.forEach(achievement => assert.ok(Object.isFrozen(achievement)));
  });

  test('cria snapshots iniciais independentes, zerados e versionados', () => {
    const first = createInitialProgress();
    const second = createInitialProgress();

    assert.deepEqual(first, {
      version: 1,
      completions: { easy: 0, medium: 0, hard: 0 },
      unlockedAt: {}
    });
    assert.deepEqual(second, first);
    first.completions.easy = 1;
    first.unlockedAt['first-hard-completion'] = '2026-12-07T10:00:00.000Z';
    assert.equal(second.completions.easy, 0);
    assert.deepEqual(second.unlockedAt, {});
  });
});
