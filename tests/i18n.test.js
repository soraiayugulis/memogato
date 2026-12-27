import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createI18n, LOCALES } from '../src/i18n/i18n.js';

test('daily result and sequence target labels are translated without missing keys', () => {
  const keys = ['targets', 'target.pending', 'target.fulfilled', 'target.violated', 'target.next',
    'targetLabel', 'cardHidden', 'cardFound'];
  for (const locale of LOCALES) {
    const { t } = createI18n(locale);
    const warnings = captureWarn(() => {
      for (const key of [...keys.map(suffix => `sequence.${suffix}`),
        'challenge.result.title', 'challenge.result.failure', 'challenge.result.playTime',
        'challenge.result.moves', 'challenge.result.penalties', 'challenge.result.scoreTime',
        'challenge.result.time', 'challenge.result.notSaved', 'sequence.again']) {
        const text = t(key, { n: 3, duration: '01:23', position: 1, name: 'A', status: 'pending' });
        assert.notEqual(text, key);
        assert.doesNotMatch(text, /\{\w+\}/);
        if (locale === 'en' && key !== 'challenge.result.notSaved' && key !== 'sequence.again') {
          assert.notEqual(text, createI18n('pt-BR').t(key));
        }
      }
    });
    assert.deepEqual(warnings, []);
  }
});

test('Flash instructions use approved literal copy and runtime phases remain translated', () => {
  for (const locale of LOCALES) {
    const { t } = createI18n(locale);
    const warnings = captureWarn(() => {
      assert.equal(t('challenge.name.flash'), 'flash');
      for (const key of ['challenge.attempt', 'flash.phase.countdown', 'flash.stage', 'flash.progress', 'flash.stagesCompleted',
        'flash.stepsCompleted', 'flash.duration', 'flash.count', 'flash.stageProgress']) {
        const text = t(key, { n: 1, total: 3, limit: 3, stage: 2 });
        assert.notEqual(text, key);
        assert.doesNotMatch(text, /\{\w+\}/);
      }
      assert.equal(t('challenge.instructions.flash'), locale === 'en'
        ? 'a genius cat! follow the flash order!'
        : 'um genius de gatos! siga a ordem de selecao!');
      for (const phase of ['presenting', 'awaiting-input', 'stage-break', 'completed', 'failed', 'cancelled']) {
        const key = `flash.phase.${phase}`;
        assert.notEqual(t(key), key);
      }
    });
    assert.deepEqual(warnings, []);
  }
});

test('daily instructions use the approved single-paragraph copy in both locales', () => {
  const expected = {
    'pt-BR': [
      'encontre os pares, mas esteja atento, as cartas gostam de mudar de lugar...',
      'luzes apagadas! encontre os pares nessa escuridão!',
      'qualquer par é aceito, se a sequência for seguida corretamente. tenha cuidado, pares fora da ordem causam penalidade no tempo de jogo',
      'dois é bom, mas três é ainda mais!'
    ],
    en: [
      'find the pairs, but be aware, the cards like to change their places...',
      'lights out! find the pairs in this darkness!',
      'any match is accepted, if the sequence is followed correctly. be careful, matches out of order cause game time penalties',
      'two is good, but three is even better!'
    ]
  };
  for (const locale of LOCALES) {
    const { t } = createI18n(locale);
    const warnings = captureWarn(() => {
      for (const [index, id] of ['eco', 'darkness', 'sequence', 'triplet'].entries()) {
        const text = t(`challenge.instructions.${id}`);
        assert.ok(text.length < 280);
        assert.equal(text, expected[locale][index]);
        assert.equal(text.split('\n').length, 1);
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

describe('createI18n — locale resolution', () => {
  test('I-01: explicit pt-BR locale resolves pt-BR', () => {
    const i18n = createI18n('pt-BR');
    assert.equal(i18n.locale, 'pt-BR');
    assert.equal(i18n.t('start.title'), 'vamos jogar!');
  });

  test('I-02: explicit en locale resolves en', () => {
    const i18n = createI18n('en');
    assert.equal(i18n.locale, 'en');
    assert.equal(i18n.t('start.title'), "let's play!");
  });

  test('I-03: navigator.language en-US resolves en', () => {
    withNavigatorLanguage('en-US', () => {
      assert.equal(createI18n().locale, 'en');
    });
  });

  test('I-04: pt-PT and pt fall back to pt-BR via the base subtag', () => {
    assert.equal(createI18n('pt-PT').locale, 'pt-BR');
    assert.equal(createI18n('pt').locale, 'pt-BR');
  });

  test('base subtag of en-US and en resolves en', () => {
    assert.equal(createI18n('en-US').locale, 'en');
    assert.equal(createI18n('en-GB').locale, 'en');
  });

  test('I-05: unknown locale falls back to pt-BR', () => {
    assert.equal(createI18n('fr-FR').locale, 'pt-BR');
    assert.equal(createI18n('fr-FR').t('start.title'), 'vamos jogar!');
  });

  test('a different explicit fallback is respected', () => {
    assert.equal(createI18n('fr-FR', 'en').locale, 'en');
  });

  test('missing locale and navigator use the fallback', () => {
    withNavigatorLanguage(undefined, () => {
      assert.equal(createI18n().locale, 'pt-BR');
    });
  });

  test('LOCALES exposes pt-BR and en', () => {
    assert.deepEqual([...LOCALES], ['pt-BR', 'en']);
  });
});

describe('t(key, params) — interpolation and misses', () => {
  test('interpolates {level} with the given value', () => {
    const i18n = createI18n('pt-BR');
    assert.equal(
      i18n.t('records.empty', { level: 'fácil' }),
      'nenhum recorde no nível fácil ainda. vamos jogar?'
    );
  });

  test('missing param leaves the placeholder literal', () => {
    const i18n = createI18n('pt-BR');
    assert.equal(i18n.t('records.empty'), 'nenhum recorde no nível {level} ainda. vamos jogar?');
    assert.equal(i18n.t('records.empty', {}), 'nenhum recorde no nível {level} ainda. vamos jogar?');
  });

  test('non-string values are converted', () => {
    const i18n = createI18n('en');
    assert.equal(i18n.t('records.rank', { n: 2 }), '#2');
  });

  test('I-06: missing key returns the key itself and emits a warn', () => {
    const i18n = createI18n('en');
    const warnings = captureWarn(() => {
      assert.equal(i18n.t('missing.key'), 'missing.key');
    });
    assert.equal(warnings.length, 1);
  });

  test('key missing in the locale falls back before missing', () => {
    const i18n = createI18n('en');
    const warnings = captureWarn(() => {
      assert.equal(typeof i18n.t('nav.back'), 'string');
      assert.equal(i18n.t('nav.back'), 'back');
    });
    assert.equal(warnings.length, 0);
  });
});

describe('plural(count, key) — Intl.PluralRules', () => {
  test('I-07 pt-BR: one interpolates {name}, other interpolates {n}', () => {
    const i18n = createI18n('pt-BR');
    assert.equal(
      i18n.plural(1, 'victory.new', { name: 'desafio aceito!' }),
      'nova conquista: desafio aceito!'
    );
    assert.equal(i18n.plural(3, 'victory.new'), '3 novas conquistas!');
  });

  test('I-07 en: one interpolates {name}, other interpolates {n}', () => {
    const i18n = createI18n('en');
    assert.equal(
      i18n.plural(1, 'victory.new', { name: 'challenge accepted!' }),
      'new achievement: challenge accepted!'
    );
    assert.equal(i18n.plural(3, 'victory.new'), '3 new achievements!');
  });
});
