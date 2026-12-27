import { test, expect } from '@playwright/test';
import { pairGroups } from './pairs.js';

const KEY = 'memogato.progress.v1';
const DATE = '2026-12-07T10:00:00.000Z';
const PENDING = 'não foi possível salvar seu progresso. ele permanece disponível nesta sessão.';
const TEMPORARY = 'não foi possível carregar seu progresso salvo. nesta sessão, novas conquistas não serão salvas.';
const modal = (page, name) => page.locator(`.modal-${name}`);
const button = (page, name, label) => modal(page, name).getByRole('button', { name: label, exact: true });
const snapshot = (easy = 0, medium = 0, hard = 0, unlockedAt = {}) => ({ version: 1, completions: { easy, medium, hard }, unlockedAt });

test.use({ timezoneId: 'America/Sao_Paulo' });

async function setup(page, { day = 26, ...options } = {}) {
  await page.clock.setFixedTime(new Date(`2026-12-${day}T10:00:00-03:00`));
  await page.addInitScript(({ key, options }) => {
    const storage = window.localStorage;
    if (options.raw !== undefined) storage.setItem(key, options.raw);
    if (options.progress) storage.setItem(key, JSON.stringify(options.progress));
    if (options.rankings) storage.setItem('memogato.rankings', JSON.stringify(options.rankings));
    const get = Storage.prototype.getItem;
    const set = Storage.prototype.setItem;
    window.__readFailure = Boolean(options.failRead);
    window.__progressWrites = 0;
    Storage.prototype.getItem = function (name) {
      if (name === key && window.__readFailure) throw new Error('read unavailable');
      return get.call(this, name);
    };
    Storage.prototype.setItem = function (name, value) {
      if (name === key) {
        window.__progressWrites += 1;
        if (window.__progressWrites <= (options.failWrites || 0)) throw new Error('quota exceeded');
      }
      if (name === 'memogato.rankings' && options.failRanking) throw new Error('ranking unavailable');
      return set.call(this, name, value);
    };
    if (options.failGetter) Object.defineProperty(window, 'localStorage', {
      get() { throw new Error('storage unavailable'); }
    });
  }, { key: KEY, options });
  await page.goto(process.env.MEMOGATO_TEST_ENTRY || '/index.html');
}

async function play(page, level = 'easy') {
  if (await modal(page, 'victory').isVisible()) await button(page, 'victory', 'mais uma vez!').click();
  else await button(page, 'start', 'começar').click();
  const labels = { easy: 'fácil!', medium: 'médio!', hard: 'difícil!' };
  await button(page, 'level', labels[level]).click();
  await expect(modal(page, 'level')).toBeHidden();
  const cards = page.locator('.memory-card');
  await expect(cards).toHaveCount({ easy: 12, medium: 18, hard: 24 }[level]);
  const pairs = await pairGroups(page);
  for (const [first, second] of pairs) {
    await cards.nth(first).click();
    await cards.nth(second).click();
  }
  await expect(modal(page, 'victory')).toBeVisible();
}

async function album(page) {
  if (await modal(page, 'victory').isVisible()) await button(page, 'victory', 'voltar').click();
  await button(page, 'start', 'minhas conquistas').click();
  await expect(page.getByRole('dialog', { name: 'minhas conquistas', exact: true })).toBeVisible();
}

async function saved(page) {
  return page.evaluate(key => JSON.parse(localStorage.getItem(key)), KEY);
}

for (const [index, [id, name]] of [
  ['eco', 'eco'], ['darkness', 'escuridão'], ['sequence', 'sequência'], ['triplet', 'trinca'], ['flash', 'flash']
].entries()) {
  test(`AB-01/02/03: initial album preserves ranking isolation and secrecy on the ${id} day`, async ({ page }) => {
    await setup(page, { day: 22 + index, rankings: { easy: [], medium: [], hard: [{ date: DATE, attempts: 12, durationMs: 6000 }] } });
    await expect(modal(page, 'start').getByRole('button')).toHaveCount(4);
    await expect(modal(page, 'start').locator('.modal-actions button')).toHaveText(['começar', 'meus recordes', 'minhas conquistas']);
    await expect(page.locator('.daily-entry')).toBeVisible();
    await expect(page.locator('.daily-entry')).toHaveAccessibleName(`desafio ${name}`);
    await expect(page.locator('.challenge-fab--alt')).toHaveCount(0);
    await album(page);
    await expect(modal(page, 'achievements').locator('.achievement-note')).toHaveText('continue jogando para descobrir mais conquistas!');
    await expect(modal(page, 'achievements')).not.toContainText('o progresso conta a partir da chegada');
    await expect(modal(page, 'achievements').locator('.achievement-counter')).toHaveCount(0);
    await expect(modal(page, 'achievements')).not.toContainText(/\b[0-3] de 3\b/);
    await expect(modal(page, 'achievements').getByRole('listitem')).toHaveCount(3);
    const html = await modal(page, 'achievements').evaluate(el => el.outerHTML);
    expect(html).not.toMatch(/first-hard-completion|five-games-one-level|all-levels-played|desafio aceito|de novo, de novo|de tudo um pouco|difícil|médio|fácil/);
    await expect(modal(page, 'achievements').locator('.modal-title')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(button(page, 'achievements', 'voltar')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(button(page, 'achievements', 'voltar')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(button(page, 'start', 'minhas conquistas')).toBeFocused();
    expect(await saved(page)).toBeNull();
    expect(await page.evaluate(() => ({
      completion: localStorage.getItem('memogato.daily.v1'),
      attempts: localStorage.getItem('memogato.daily-attempts.v1')
    }))).toEqual({ completion: null, attempts: null });
  });
}

test('AB-05/10/13: first hard persists once; reload keeps the album without regranting', async ({ page }) => {
  await setup(page);
  await play(page, 'hard');
  await expect(modal(page, 'victory')).toContainText('nova conquista: desafio aceito!');
  await page.locator('.memory-card').first().dispatchEvent('click');
  expect(await page.evaluate(() => window.__progressWrites)).toBe(1);
  const original = await saved(page);
  expect(original.completions.hard).toBe(1);
  await album(page);
  await expect(modal(page, 'achievements').locator('.achievement-name')).toHaveText(['desafio aceito!']);
  await page.reload();
  await album(page);
  await expect(modal(page, 'achievements').locator('.achievement-name')).toHaveText(['desafio aceito!']);
  await button(page, 'achievements', 'voltar').click();
  await play(page, 'hard');
  await expect(modal(page, 'victory').locator('.achievement-announcement')).toHaveCount(0);
  expect((await saved(page)).unlockedAt).toEqual(original.unlockedAt);
});

test('REF-AC-23: completed album pages preserve every achievement at 200% without scrolling', async ({ page }) => {
  const unlockedAt = {
    'first-hard-completion': DATE,
    'five-games-one-level': DATE,
    'all-levels-played': DATE
  };
  await setup(page, { progress: snapshot(5, 1, 1, unlockedAt) });
  await page.setViewportSize({ width: 360, height: 640 });
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  await button(page, 'start', 'minhas conquistas').click();

  const album = modal(page, 'achievements');
  const cards = album.locator('.achievement-card');
  const pagination = album.locator('.achievement-pagination');
  await expect(cards).toHaveCount(3);
  await expect(album.locator('.achievement-card:visible')).toHaveCount(1);
  await expect(pagination).toBeVisible();
  await expect(pagination.locator('.content-pagination-status')).toHaveText('1 de 4');
  await expect(album.locator('.achievement-card:not([hidden]) .achievement-name')).toHaveText('desafio aceito!');

  for (const [index, name] of ['de novo, de novo!', 'de tudo um pouco!'].entries()) {
    await pagination.getByRole('button', { name: 'próxima', exact: true }).click();
    await expect(pagination.locator('.content-pagination-status')).toHaveText(`${index + 2} de 4`);
    await expect(album.locator('.achievement-card:not([hidden]) .achievement-name')).toHaveText(name);
  }
  await pagination.getByRole('button', { name: 'próxima', exact: true }).click();
  await expect(pagination.locator('.content-pagination-status')).toHaveText('4 de 4');
  await expect(album.locator('.achievement-info')).toBeVisible();
  await expect(album.locator('.achievement-info .achievement-note')).toBeVisible();
  await expect(album.locator('.achievement-card:visible')).toHaveCount(0);
  await expect(pagination.getByRole('button', { name: 'próxima', exact: true })).toBeDisabled();
  await pagination.getByRole('button', { name: 'anterior', exact: true }).click();
  await expect(album.locator('.achievement-card:not([hidden]) .achievement-name')).toHaveText('de tudo um pouco!');
  await pagination.getByRole('button', { name: 'anterior', exact: true }).click();
  await expect(album.locator('.achievement-card:not([hidden]) .achievement-name')).toHaveText('de novo, de novo!');

  const layout = await album.locator('.modal-panel').evaluate(panel => ({
    panelWidth: panel.clientWidth,
    panelScrollWidth: panel.scrollWidth,
    panelHeight: panel.clientHeight,
    panelScrollHeight: panel.scrollHeight,
    viewportHeight: innerHeight,
    rootFontSize: getComputedStyle(document.documentElement).fontSize,
    card: panel.querySelector('.achievement-card:not([hidden])').getBoundingClientRect().toJSON()
  }));
  expect(layout.rootFontSize).toBe('32px');
  expect(layout.panelScrollWidth).toBeLessThanOrEqual(layout.panelWidth + 1);
  expect(layout.panelScrollHeight).toBeLessThanOrEqual(layout.panelHeight + 1);
  expect(layout.card.top).toBeGreaterThanOrEqual(0);
  expect(layout.card.bottom).toBeLessThanOrEqual(layout.viewportHeight);
});

test('AB-06/19: fifth easy grants the second; sixth does not repeat notice or accessible description', async ({ page }) => {
  await setup(page, { progress: snapshot(4) });
  await play(page);
  await expect(modal(page, 'victory')).toContainText('nova conquista: de novo, de novo!');
  const first = await saved(page);
  await play(page);
  await expect(modal(page, 'victory').locator('.achievement-announcement')).toHaveCount(0);
  await expect(modal(page, 'victory').locator('.modal-title')).not.toHaveAttribute('aria-describedby');
  expect((await saved(page)).completions.easy).toBe(6);
  expect((await saved(page)).unlockedAt).toEqual(first.unlockedAt);
});

test('AB-08: first hard after easy/medium announces both in order, without opening the album', async ({ page }) => {
  await setup(page, { progress: snapshot(1, 1) });
  await play(page, 'hard');
  await expect(modal(page, 'victory')).toContainText('2 novas conquistas!');
  await expect(modal(page, 'victory').locator('.achievement-announcement li')).toHaveText(['desafio aceito!', 'de tudo um pouco!']);
  await expect(modal(page, 'victory').locator('.modal-title')).toBeFocused();
  await expect(modal(page, 'victory').locator('.modal-title')).toHaveAttribute('aria-describedby', 'memogato-victory-details');
  await expect(modal(page, 'achievements')).toBeHidden();
  await expect(page.locator('[aria-live]:not([aria-live="off"]), [role="alert"]')).toHaveCount(0);
  const progress = await saved(page);
  expect(new Set(Object.values(progress.unlockedAt)).size).toBe(1);
});

test('AB-12: a win outside the top-5 still counts for achievements', async ({ page }) => {
  const best = { date: DATE, attempts: 0, durationMs: 0 };
  await setup(page, { rankings: { easy: Array(5).fill(best), medium: [], hard: [] } });
  await play(page);
  expect((await saved(page)).completions.easy).toBe(1);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('memogato.rankings')).easy)).toEqual(Array(5).fill(best));
});

test('AB-15/16: progress failure does not prevent ranking; album keeps memory and retry removes the notice', async ({ page }) => {
  await setup(page, { progress: snapshot(4), failWrites: 1 });
  await play(page);
  await expect(modal(page, 'victory')).toContainText(PENDING);
  expect((await saved(page)).completions.easy).toBe(4);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('memogato.rankings')).easy.length)).toBe(1);
  await album(page);
  await expect(modal(page, 'achievements')).toContainText(PENDING);
  await expect(modal(page, 'achievements').locator('.achievement-name')).toHaveText(['de novo, de novo!']);
  await button(page, 'achievements', 'voltar').click();
  await play(page);
  await expect(modal(page, 'victory')).not.toContainText(PENDING);
  await expect(modal(page, 'victory').locator('.achievement-announcement')).toHaveCount(0);
  expect((await saved(page)).completions.easy).toBe(6);
  expect(await page.evaluate(() => window.__progressWrites)).toBe(2);
});

test('AB-23: ranking-only error does not prevent granting or win navigation', async ({ page }) => {
  await setup(page, { failRanking: true });
  await play(page, 'hard');
  expect((await saved(page)).completions.hard).toBe(1);
  await expect(modal(page, 'victory')).toContainText('nova conquista: desafio aceito!');
  await expect(modal(page, 'victory')).not.toContainText(PENDING);
  await album(page);
  await expect(modal(page, 'achievements').locator('.achievement-name')).toHaveText(['desafio aceito!']);
});

for (const mode of ['corrupt', 'read', 'getter']) {
  test(`AB-17/18: ${mode} keeps the game operable and communicates temporary progress`, async ({ page }) => {
    const original = mode === 'corrupt' ? '{original invalid' : JSON.stringify(snapshot(4));
    await setup(page, { raw: original, failRead: mode === 'read', failGetter: mode === 'getter' });
    await play(page, 'hard');
    await expect(modal(page, 'victory')).toContainText(TEMPORARY);
    await expect(modal(page, 'victory')).toContainText('nova conquista: desafio aceito!');
    await album(page);
    await expect(modal(page, 'achievements')).toContainText(TEMPORARY);
    await expect(modal(page, 'achievements').locator('.achievement-name')).toHaveText(['desafio aceito!']);
    expect(await page.evaluate(() => window.__progressWrites)).toBe(0);
    if (mode !== 'getter') {
      expect(await page.evaluate(key => { window.__readFailure = false; return localStorage.getItem(key); }, KEY)).toBe(original);
    }
  });
}

test('AB-14/20: complete album keeps order and clearing each ranking preserves the snapshot', async ({ page }) => {
  const progress = snapshot(5, 1, 1, { 'first-hard-completion': DATE, 'five-games-one-level': DATE, 'all-levels-played': DATE });
  const record = { date: DATE, attempts: 12, durationMs: 6000 };
  await setup(page, { progress, rankings: { easy: [record], medium: [record], hard: [record] } });
  for (const level of ['fácil', 'médio', 'difícil']) {
    await button(page, 'start', 'meus recordes').click();
    await modal(page, 'records').getByRole('tab', { name: level, exact: true }).click();
    await button(page, 'records', 'limpar este nível').click();
    await button(page, 'records', 'apagar').click();
    await button(page, 'records', 'voltar').click();
    expect(await saved(page)).toEqual(progress);
  }
  await album(page);
  await expect(modal(page, 'achievements').locator('.achievement-counter')).toHaveCount(0);
  await expect(modal(page, 'achievements').locator('.achievement-name')).toHaveText(['desafio aceito!', 'de novo, de novo!', 'de tudo um pouco!']);
  expect(await modal(page, 'achievements').evaluate(el => el.outerHTML)).not.toContain(DATE);
  expect(await page.evaluate(() => window.__progressWrites)).toBe(0);
});

for (const scenario of [
  { id: 'AB-07', initial: snapshot(2, 2), level: 'hard', names: ['desafio aceito!', 'de tudo um pouco!'] },
  { id: 'AB-09', initial: snapshot(3, 4), level: 'medium', names: ['de novo, de novo!'] }
]) {
  test(`${scenario.id}: evaluates per-level counters without adding different completions`, async ({ page }) => {
    await setup(page, { progress: scenario.initial });
    await play(page, scenario.level);
    const progress = await saved(page);
    expect(Object.keys(progress.unlockedAt)).toHaveLength(scenario.names.length);
    await album(page);
    await expect(modal(page, 'achievements').locator('.achievement-name')).toHaveText(scenario.names);
  });
}

test('AB-26: build declares the three runtime modules and assets are available at the source', async ({ request }) => {
  const response = await request.get('/package.json');
  const pkg = await response.json();
  expect(pkg.scripts['build:web']).toContain('src');
  for (const name of ['src/achievements/achievements.js', 'src/achievements/achievement-progress.js', 'src/achievements/achievement-card.js']) {
    expect((await request.get(`/${name}`)).ok()).toBe(true);
  }
  expect((await request.get('/img/memogato-crown.png')).ok()).toBe(true);
});

test('AB-04: failed preparation and partial round do not count', async ({ page }) => {
  await setup(page);
  await page.route('**/img/memogato-*.jpeg', route => route.abort());
  await button(page, 'start', 'começar').click();
  await button(page, 'level', 'fácil!').click();
  await expect(modal(page, 'start')).toBeVisible();
  expect(await saved(page)).toBeNull();
  await page.unroute('**/img/memogato-*.jpeg');
  await button(page, 'start', 'começar').click();
  await button(page, 'level', 'fácil!').click();
  await expect(page.locator('.memory-card')).toHaveCount(12);
  await page.locator('.memory-card').first().click();
  await page.locator('.memory-card img').first().dispatchEvent('error');
  await expect(modal(page, 'start')).toBeVisible();
  expect(await saved(page)).toBeNull();
  await play(page);
  expect((await saved(page)).completions.easy).toBe(1);
});
