import ptBR from './locales/pt-BR.js';
import en from './locales/en.js';

export const LOCALES = Object.freeze(['pt-BR', 'en']);

const STRINGS = {
  'pt-BR': ptBR,
  'en': en
};

function resolveLocale(locale, fallback) {
  if (locale && STRINGS[locale]) return locale;
  if (locale) {
    const base = locale.split('-')[0];
    const match = LOCALES.find(supported => supported === base || supported.startsWith(`${base}-`));
    if (match) return match;
  }
  return fallback;
}

function interpolate(template, params) {
  return template.replace(/\{(\w+)\}/g, (placeholder, name) =>
    params && params[name] !== undefined ? String(params[name]) : placeholder
  );
}

export function createI18n(locale, fallback = 'pt-BR') {
  const requested = locale ?? (typeof navigator !== 'undefined' ? navigator.language : undefined);
  const effective = resolveLocale(requested, fallback);

  function lookup(key) {
    return STRINGS[effective][key] ?? STRINGS[fallback][key] ?? null;
  }

  function t(key, params) {
    const template = lookup(key);
    if (template === null) {
      console.warn(`memogato: missing i18n key "${key}"`);
      return key;
    }
    return interpolate(template, params);
  }

  function plural(count, key, params = {}) {
    const category = new Intl.PluralRules(effective).select(count);
    const template = lookup(`${key}.${category}`) ?? lookup(`${key}.other`);
    if (template === null) {
      console.warn(`memogato: missing i18n key "${key}.${category}"`);
      return key;
    }
    return interpolate(template, { n: count, ...params });
  }

  return { t, plural, locale: effective };
}
