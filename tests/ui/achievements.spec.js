import { test, expect } from '@playwright/test';

const KEY = 'memogato.progress.v1';
const DATE = '2026-12-07T10:00:00.000Z';
const PENDING = 'não foi possível salvar seu progresso. ele permanece disponível nesta sessão.';
const TEMPORARY = 'não foi possível carregar seu progresso salvo. nesta sessão, novas conquistas não serão salvas.';
const modal = (page, name) => page.locator(`.modal-${name}`);
const button = (page, name, label) => modal(page, name).getByRole('button', { name: label, exact: true });
const snapshot = (easy = 0, medium = 0, hard = 0, unlockedAt = {}) => ({ version: 1, completions: { easy, medium, hard }, unlockedAt });

async function setup(page, options = {}) {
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
  const pairs = await cards.evaluateAll(elements => {
    const groups = new Map();
    elements.forEach((el, index) => {
      const id = el.dataset.framework;
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(index);
    });
    return [...groups.values()];
  });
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

test('AB-01/02/03: álbum inicial não importa ranking nem revela condições no DOM', async ({ page }) => {
  await setup(page, { rankings: { easy: [], medium: [], hard: [{ date: DATE, attempts: 12, durationMs: 6000 }] } });
  await expect(modal(page, 'start').getByRole('button')).toHaveText(['começar', 'meus recordes', 'minhas conquistas']);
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
});

test('AB-05/10/13: primeira difícil persiste uma vez; reload mantém álbum sem reconceder', async ({ page }) => {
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

test('AB-06/19: quinta fácil concede a segunda; sexta não repete aviso nem descrição acessível', async ({ page }) => {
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

test('AB-08: primeira difícil após fácil/médio anuncia ambas na ordem, sem abrir álbum', async ({ page }) => {
  await setup(page, { progress: snapshot(1, 1) });
  await play(page, 'hard');
  await expect(modal(page, 'victory')).toContainText('2 novas conquistas!');
  await expect(modal(page, 'victory').locator('.achievement-announcement li')).toHaveText(['desafio aceito!', 'de tudo um pouco!']);
  await expect(modal(page, 'victory').locator('.modal-title')).toBeFocused();
  await expect(modal(page, 'victory').locator('.modal-title')).toHaveAttribute('aria-describedby', 'memogato-victory-details');
  await expect(modal(page, 'achievements')).toBeHidden();
  await expect(page.locator('[aria-live], [role="alert"]')).toHaveCount(0);
  const progress = await saved(page);
  expect(new Set(Object.values(progress.unlockedAt)).size).toBe(1);
});

test('AB-12: vitória fora do top-5 ainda conta para conquistas', async ({ page }) => {
  const best = { date: DATE, attempts: 0, durationMs: 0 };
  await setup(page, { rankings: { easy: Array(5).fill(best), medium: [], hard: [] } });
  await play(page);
  expect((await saved(page)).completions.easy).toBe(1);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('memogato.rankings')).easy)).toEqual(Array(5).fill(best));
});

test('AB-15/16: falha de progresso não impede ranking; álbum mantém memória e retry remove aviso', async ({ page }) => {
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

test('AB-23: erro só de ranking não impede concessão nem navegação da vitória', async ({ page }) => {
  await setup(page, { failRanking: true });
  await play(page, 'hard');
  expect((await saved(page)).completions.hard).toBe(1);
  await expect(modal(page, 'victory')).toContainText('nova conquista: desafio aceito!');
  await expect(modal(page, 'victory')).not.toContainText(PENDING);
  await album(page);
  await expect(modal(page, 'achievements').locator('.achievement-name')).toHaveText(['desafio aceito!']);
});

for (const mode of ['corrupt', 'read', 'getter']) {
  test(`AB-17/18: ${mode} mantém jogo operável e comunica progresso temporário`, async ({ page }) => {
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

test('AB-14/20: álbum completo mantém ordem e limpar cada ranking preserva snapshot', async ({ page }) => {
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
  test(`${scenario.id}: avalia contadores por nível, sem somar conclusões diferentes`, async ({ page }) => {
    await setup(page, { progress: scenario.initial });
    await play(page, scenario.level);
    const progress = await saved(page);
    expect(Object.keys(progress.unlockedAt)).toHaveLength(scenario.names.length);
    await album(page);
    await expect(modal(page, 'achievements').locator('.achievement-name')).toHaveText(scenario.names);
  });
}

test('AB-26: build declara os três módulos runtime e assets estão disponíveis na fonte', async ({ request }) => {
  const response = await request.get('/package.json');
  const pkg = await response.json();
  for (const name of ['achievements.js', 'achievement-progress.js', 'achievement-card.js']) {
    expect(pkg.scripts['build:web'].split(/\s+/)).toContain(name);
    expect((await request.get(`/${name}`)).ok()).toBe(true);
  }
  expect((await request.get('/img/memogato-crown.png')).ok()).toBe(true);
});

test('AB-04: preparação falha e partida parcial não contam', async ({ page }) => {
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
