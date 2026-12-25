import { createApp } from './app/app.js';
import { createI18n } from './i18n/i18n.js';

if (typeof document !== 'undefined') {
  createApp({ i18n: createI18n() });
}
