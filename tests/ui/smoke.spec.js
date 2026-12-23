import { test, expect } from '@playwright/test';
import { cardIdentities } from './pairs.js';

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html');
});

test('LV-38 smoke: initial modal as-is with exact title and buttons', async ({ page }) => {
  const startModal = page.locator('.modal-overlay.modal-start');
  await expect(startModal).toBeVisible();
  await expect(startModal.locator('.modal-title')).toHaveText('vamos jogar!');

  const buttons = startModal.locator('.modal-button');
  await expect(buttons).toHaveCount(3);
  await expect(buttons.nth(0)).toHaveText('começar');
  await expect(buttons.nth(1)).toHaveText('meus recordes');
  await expect(buttons.nth(2)).toHaveText('minhas conquistas');
});

test('smoke: board starts empty until level choice', async ({ page }) => {
  await expect(page.locator('.memory-card')).toHaveCount(0);
});

test('smoke: my records opens the records modal and back returns', async ({ page }) => {
  const startModal = page.locator('.modal-overlay.modal-start');
  const recordsModal = page.locator('.modal-overlay.modal-records');

  await startModal.getByRole('button', { name: 'meus recordes' }).click();
  await expect(startModal).toBeHidden();
  await expect(recordsModal).toBeVisible();
  await expect(recordsModal.locator('.modal-title')).toHaveText('meus recordes');
  await expect(recordsModal.locator('.records-empty')).toHaveText('nenhum recorde no nível médio ainda. vamos jogar?');

  await recordsModal.getByRole('button', { name: 'voltar' }).click();
  await expect(recordsModal).toBeHidden();
  await expect(startModal).toBeVisible();
});

test('smoke: start opens level selection; choice starts a round', async ({ page }) => {
  const startModal = page.locator('.modal-overlay.modal-start');
  await startModal.getByRole('button', { name: 'começar' }).click();
  await expect(startModal).toBeHidden();

  const levelModal = page.locator('.modal-overlay.modal-level');
  await levelModal.getByRole('button', { name: 'fácil!' }).click();
  await expect(levelModal).toBeHidden();
  await expect(page.locator('.memory-card')).toHaveCount(12);

  const card = page.locator('.memory-card').first();
  await card.click();
  await expect(card).toHaveClass(/flip/);
});

const SEEDED_RANDOM_INIT = `
  Math.random = (() => {
    let seed = 42;
    return () => {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  })();
`;

test('smoke: injected randomness is reproducible across loads', async ({ browser }) => {
  const readOrders = async () => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.addInitScript(SEEDED_RANDOM_INIT);
    await page.goto('/index.html');
    await page.locator('.modal-overlay.modal-start')
      .getByRole('button', { name: 'começar' }).click();
    await page.locator('.modal-overlay.modal-level')
      .getByRole('button', { name: 'médio!' }).click();
    await expect(page.locator('.memory-card')).toHaveCount(18);
    const orders = await cardIdentities(page);
    await context.close();
    return orders;
  };

  const [first, second] = await Promise.all([readOrders(), readOrders()]);
  expect(first).toHaveLength(18);
  expect(first).toEqual(second);
});

test('smoke: storage isolated between tests', async ({ page }) => {
  const rankings = await page.evaluate(() => localStorage.getItem('memogato.rankings'));
  expect(rankings).toBeNull();
});
