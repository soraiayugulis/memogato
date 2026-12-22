import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createI18n, LOCALES } from '../strings.js';

test('SEQ-AC-18: textos de ordem estão traduzidos e interpolam sem chaves ausentes', () => {
  const keys = ['back', 'attempt', 'violation', 'lastAttempt', 'exhausted',
    'success', 'failure', 'storageError', 'restartError', 'dayChanged', 'notSaved', 'again', 'saveAgain',
    'playTime', 'penalties', 'totalTime', 'moves', 'movesValue', 'timeValue', 'targets', 'target.pending',
    'target.fulfilled', 'target.violated', 'target.next', 'targetLabel', 'cardHidden', 'cardFound'];
  for (const locale of LOCALES) {
    const { t } = createI18n(locale);
    const warnings = captureWarn(() => {
      for (const suffix of keys) {
        const key = `sequence.${suffix}`;
        const text = t(key, { n: 3, duration: '01:23', position: 1, name: 'A', status: 'pending' });
        assert.notEqual(text, key);
        assert.doesNotMatch(text, /\{\w+\}/);
        if (locale === 'en') assert.notEqual(text, createI18n('pt-BR').t(key));
      }
    });
    assert.deepEqual(warnings, []);
  }
});

test('instruções compartilhadas têm textos curtos e traduzidos para cada desafio', () => {
  for (const locale of LOCALES) {
    const { t } = createI18n(locale);
    const warnings = captureWarn(() => {
      for (const id of ['eco', 'escuridao', 'sequence']) {
        const text = t(`challenge.instructions.${id}`);
        assert.ok(text.length < 280);
        assert.equal(text.split('\n').length, { eco: 2, escuridao: 1, sequence: 3 }[id]);
        assert.doesNotMatch(text, /challenge\.instructions|\{\w+\}/);
        const title = t('challenge.instructions.title', { name: t(`challenge.name.${id}`) });
        assert.ok(title.includes(t(`challenge.name.${id}`)));
        for (const action of ['start', 'back']) assert.notEqual(t(`challenge.instructions.${action}`), `challenge.instructions.${action}`);
      }
    });
    assert.deepEqual(warnings, []);
  }
});

function withNavigatorLanguage(language, fn) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    value: { language },
    configurable: true
  });
  try {
    fn();
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'navigator', descriptor);
    else delete globalThis.navigator;
  }
}

function captureWarn(fn) {
  const original = console.warn;
  const calls = [];
  console.warn = (...args) => calls.push(args.join(' '));
  try {
    fn();
  } finally {
    console.warn = original;
  }
  return calls;
}

describe('createI18n — resolução de locale', () => {
  test('I-01: locale explícito pt-BR resolve pt-BR', () => {
    const i18n = createI18n('pt-BR');
    assert.equal(i18n.locale, 'pt-BR');
    assert.equal(i18n.t('start.title'), 'vamos jogar!');
  });

  test('I-02: locale explícito en resolve en', () => {
    const i18n = createI18n('en');
    assert.equal(i18n.locale, 'en');
    assert.equal(i18n.t('start.title'), "let's play!");
  });

  test('I-03: navigator.language en-US resolve en', () => {
    withNavigatorLanguage('en-US', () => {
      assert.equal(createI18n().locale, 'en');
    });
  });

  test('I-04: pt-PT e pt caem para pt-BR pela subtag base', () => {
    assert.equal(createI18n('pt-PT').locale, 'pt-BR');
    assert.equal(createI18n('pt').locale, 'pt-BR');
  });

  test('subtag base de en-US e en resolve en', () => {
    assert.equal(createI18n('en-US').locale, 'en');
    assert.equal(createI18n('en-GB').locale, 'en');
  });

  test('I-05: locale desconhecido cai para o fallback pt-BR', () => {
    assert.equal(createI18n('fr-FR').locale, 'pt-BR');
    assert.equal(createI18n('fr-FR').t('start.title'), 'vamos jogar!');
  });

  test('fallback explícito diferente é respeitado', () => {
    assert.equal(createI18n('fr-FR', 'en').locale, 'en');
  });

  test('locale e navigator ausentes usam o fallback', () => {
    withNavigatorLanguage(undefined, () => {
      assert.equal(createI18n().locale, 'pt-BR');
    });
  });

  test('LOCALES expõe pt-BR e en', () => {
    assert.deepEqual([...LOCALES], ['pt-BR', 'en']);
  });
});

describe('t(key, params) — interpolação e faltas', () => {
  test('interpola {level} com o valor fornecido', () => {
    const i18n = createI18n('pt-BR');
    assert.equal(
      i18n.t('records.empty', { level: 'fácil' }),
      'nenhum recorde no nível fácil ainda. vamos jogar?'
    );
  });

  test('param ausente deixa o placeholder literal', () => {
    const i18n = createI18n('pt-BR');
    assert.equal(i18n.t('records.empty'), 'nenhum recorde no nível {level} ainda. vamos jogar?');
    assert.equal(i18n.t('records.empty', {}), 'nenhum recorde no nível {level} ainda. vamos jogar?');
  });

  test('valores não-string são convertidos', () => {
    const i18n = createI18n('en');
    assert.equal(i18n.t('records.rank', { n: 2 }), '#2');
  });

  test('I-06: chave inexistente retorna a própria chave e emite warn', () => {
    const i18n = createI18n('en');
    const warnings = captureWarn(() => {
      assert.equal(i18n.t('missing.key'), 'missing.key');
    });
    assert.equal(warnings.length, 1);
  });

  test('chave ausente no locale cai para o fallback antes de faltar', () => {
    const i18n = createI18n('en');
    const warnings = captureWarn(() => {
      assert.equal(typeof i18n.t('nav.back'), 'string');
      assert.equal(i18n.t('nav.back'), 'back');
    });
    assert.equal(warnings.length, 0);
  });
});

describe('plural(count, key) — Intl.PluralRules', () => {
  test('I-07 pt-BR: one interpola {name}, other interpola {n}', () => {
    const i18n = createI18n('pt-BR');
    assert.equal(
      i18n.plural(1, 'victory.new', { name: 'desafio aceito!' }),
      'nova conquista: desafio aceito!'
    );
    assert.equal(i18n.plural(3, 'victory.new'), '3 novas conquistas!');
  });

  test('I-07 en: one interpola {name}, other interpola {n}', () => {
    const i18n = createI18n('en');
    assert.equal(
      i18n.plural(1, 'victory.new', { name: 'challenge accepted!' }),
      'new achievement: challenge accepted!'
    );
    assert.equal(i18n.plural(3, 'victory.new'), '3 new achievements!');
  });
});
