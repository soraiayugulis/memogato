import { test, expect } from '@playwright/test';
import { pairGroups, cardIdentities } from './pairs.js';

const ATTEMPTS_KEY = 'memogato.daily-attempts.v1';
const DAILY_KEY = 'memogato.daily.v1';
const cards = page => page.locator('.memory-card');
const fab = page => page.locator('.modal-start .challenge-fab:not(.challenge-fab--alt)');
const confirmation = page => page.locator('.modal-confirm');
const controls = page => page.locator('.game-controls');
const result = page => page.locator('.modal-eco-result');

async function startOrdem(page) {
  await page.goto('/index.html?desafio=ordem');
  await fab(page).click();
  await expect(cards(page)).toHaveCount(18);
  await expect(controls(page)).toBeVisible();
}

async function used(page) {
  return page.evaluate(key => {
    const payload = JSON.parse(localStorage.getItem(key));
    return Object.values(payload?.attempts ?? {}).reduce((sum, entry) => sum + entry.used, 0);
  }, ATTEMPTS_KEY);
}

async function restart(page) {
  await controls(page).getByRole('button', { name: 'reiniciar', exact: true }).click();
  await confirmation(page).getByRole('button', { name: 'reiniciar', exact: true }).click();
}

async function quit(page) {
  await controls(page).getByRole('button', { name: 'desistir', exact: true }).click();
  await confirmation(page).getByRole('button', { name: 'desistir', exact: true }).click();
}

test('ORD-AC-08/09/15: dado saldo, iniciar duplicado cobra uma vez e reload não retoma tabuleiro', async ({ page }) => {
  await page.goto('/index.html?desafio=ordem');
  await fab(page).dispatchEvent('click');
  await fab(page).dispatchEvent('click');
  await expect(cards(page)).toHaveCount(18);
  expect(await used(page)).toBe(1);
  await page.reload();
  await expect(cards(page)).toHaveCount(0);
  expect(await used(page)).toBe(1);
});

test('ORD-AC-11/12/13: reinício muda disposição, cancelamento não cobra e terceira tentativa não reinicia', async ({ page }) => {
  await startOrdem(page);
  const before = (await cardIdentities(page)).sort();
  const order = await cardIdentities(page);
  await controls(page).getByRole('button', { name: 'reiniciar', exact: true }).click();
  await confirmation(page).getByRole('button', { name: 'cancelar', exact: true }).click();
  expect(await used(page)).toBe(1);
  await restart(page);
  expect(await used(page)).toBe(2);
  expect(await cardIdentities(page)).not.toEqual(order);
  expect((await cardIdentities(page)).sort()).toEqual(before);
  await restart(page);
  expect(await used(page)).toBe(3);
  await expect(controls(page).getByRole('button', { name: 'reiniciar', exact: true })).toBeDisabled();
  await quit(page);
  await expect(fab(page)).toBeDisabled();
  expect(await page.evaluate(key => localStorage.getItem(key), DAILY_KEY)).toBeNull();
});

test('ORD-AC-10/11/17: falha ao salvar reinício preserva partida e resolução de mismatch', async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (window.failAttempts && key === 'memogato.daily-attempts.v1') throw new Error('quota');
      return set.call(this, key, value);
    };
  });
  await startOrdem(page);
  const groups = await pairGroups(page);
  const order = await cardIdentities(page);
  await cards(page).nth(groups[0][0]).dispatchEvent('click');
  await cards(page).nth(groups[1][0]).dispatchEvent('click');
  await page.evaluate(() => { window.failAttempts = true; });
  await restart(page);
  expect(await used(page)).toBe(1);
  expect(await cardIdentities(page)).toEqual(order);
  await page.clock.runFor(1600);
  await expect(page.locator('.memory-card.flip')).toHaveCount(0);
  await cards(page).nth(groups[0][0]).dispatchEvent('click');
  await expect(page.locator('.memory-card.flip')).toHaveCount(1);
  await page.evaluate(() => { window.failAttempts = false; });
  await restart(page);
  expect(await used(page)).toBe(2);
});

test('ORD-AC-08/10: falha de preload não cobra e permite tentar novamente', async ({ page }) => {
  await page.route('**/img/*.jpeg', route => route.abort());
  await page.goto('/index.html?desafio=ordem');
  await fab(page).click();
  await expect(page.locator('.challenge-notice')).toBeVisible();
  await expect(cards(page)).toHaveCount(0);
  expect(await used(page)).toBe(0);
  await page.unroute('**/img/*.jpeg');
  await fab(page).click();
  await expect(cards(page)).toHaveCount(18);
  expect(await used(page)).toBe(1);
});

test('ORD-AC-10/14: contador corrompido bloqueia ordem sem reparar nem bloquear jogo convencional', async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, '{invalid'), ATTEMPTS_KEY);
  await page.goto('/index.html?desafio=ordem');
  await fab(page).click();
  await expect(cards(page)).toHaveCount(0);
  await expect(page.locator('.challenge-notice')).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key), ATTEMPTS_KEY)).toBe('{invalid');
  await page.locator('.modal-start').getByRole('button', { name: 'começar', exact: true }).click();
  await page.getByRole('button', { name: 'fácil!', exact: true }).click();
  await expect(cards(page)).toHaveCount(12);
});

test('ORD-AC-20: reinício após meia-noite consome novo dia, sem devolver o anterior', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 21, 23, 59, 0) });
  await startOrdem(page);
  await page.clock.setFixedTime(new Date(2026, 11, 22, 0, 1, 0));
  await restart(page);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).attempts, ATTEMPTS_KEY)).toEqual({
    '2026-12-21': { challengeId: 'ordem', used: 1 },
    '2026-12-22': { challengeId: 'ordem', used: 1 }
  });
});
