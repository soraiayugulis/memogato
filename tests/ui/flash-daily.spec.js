import { test, expect } from '@playwright/test';

const instructions = page => page.locator('.modal-challenge-instructions');
const controls = page => page.locator('.game-controls');

async function start(page) {
  await page.goto('/index.html?challenge=flash');
  await page.locator('.challenge-fab:not(.challenge-fab--alt)').click();
  await instructions(page).getByRole('button', { name: 'começar', exact: true }).click();
  await expect(page.locator('.flash-target')).toHaveCount(5);
}

async function used(page) {
  return page.evaluate(() => {
    const payload = JSON.parse(localStorage.getItem('memogato.daily-attempts.v1'));
    return payload ? Object.values(payload.attempts).reduce((sum, entry) => sum + entry.used, 0) : 0;
  });
}

test('FLA-AC-13: quit confirms before reentry consumes another persisted attempt', async ({ page }) => {
  await start(page);
  expect(await used(page)).toBe(1);
  await controls(page).getByRole('button', { name: 'desistir', exact: true }).click();
  await expect(page.locator('.modal-confirm .modal-title')).toHaveText('tem certeza...? :(');
  await page.locator('.modal-confirm').getByRole('button', { name: 'cancelar', exact: true }).click();
  await expect(page.locator('.flash-target')).toHaveCount(5);
  await controls(page).getByRole('button', { name: 'desistir', exact: true }).click();
  await page.locator('.modal-confirm').getByRole('button', { name: 'desistir', exact: true }).click();
  await expect(page.locator('.modal-start')).toBeVisible();
  await expect(page.locator('.modal-confirm')).toBeHidden();
  await page.locator('.challenge-fab:not(.challenge-fab--alt)').click();
  await instructions(page).getByRole('button', { name: 'começar', exact: true }).click();
  await expect(page.locator('.flash-target')).toHaveCount(5);
  expect(await used(page)).toBe(2);
});

for (const phase of ['countdown', 'presenting', 'awaiting-input', 'stage-break']) {
  test(`FLA-AC-13: simulated visibility loss ends flash during ${phase} without refund or resume`, async ({ page }) => {
    await page.clock.install();
    await start(page);
    if (phase !== 'countdown') await page.clock.runFor(3000);
    if (!['countdown', 'presenting'].includes(phase)) {
      const keys = [];
      for (let step = 0; step < 4; step += 1) {
        keys.push(await page.locator('.flash-target.is-highlighted').getAttribute('data-position'));
        await page.clock.runFor(850);
      }
      if (phase === 'stage-break') {
        for (const position of keys) {
          await page.locator(`.flash-target[data-position="${position}"]`).dispatchEvent('click');
          await page.clock.runFor(100);
        }
      }
    }
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
      Object.defineProperty(document, 'hidden', { configurable: true, value: false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.clock.runFor(10000);
    await expect(page.locator('.modal-start')).toBeVisible();
    await expect(page.locator('.flash-target')).toHaveCount(0);
    expect(await used(page)).toBe(1);
    expect(await page.evaluate(() => localStorage.getItem('memogato.daily.v1'))).toBeNull();
  });
}

test('restart confirms once and failure preserves the current board', async ({ page }) => {
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    window.failedAttemptWrites = 0;
    Storage.prototype.setItem = function(key, value) {
      if (window.failAttempts && key === 'memogato.daily-attempts.v1') {
        window.failedAttemptWrites += 1;
        throw new Error('storage unavailable');
      }
      return set.call(this, key, value);
    };
  });
  await start(page);
  await page.evaluate(() => {
    window.originalTarget = document.querySelector('.flash-target');
    window.failAttempts = true;
  });
  const restart = controls(page).getByRole('button', { name: 'reiniciar', exact: true });
  await restart.click();
  await expect(page.locator('.modal-confirm .modal-title')).toHaveText('vamos tentar novamente?');
  await page.locator('.modal-confirm').getByRole('button', { name: 'reiniciar', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.failedAttemptWrites)).toBe(1);
  await expect(page.locator('.modal-confirm')).toBeHidden();
  expect(await page.evaluate(() => window.originalTarget === document.querySelector('.flash-target'))).toBe(true);
  expect(await used(page)).toBe(1);
  await page.evaluate(() => { window.failAttempts = false; });
  await restart.click();
  await page.locator('.modal-confirm').getByRole('button', { name: 'reiniciar', exact: true }).click();
  await expect.poll(() => used(page)).toBe(2);
  expect(await page.evaluate(() => window.originalTarget === document.querySelector('.flash-target'))).toBe(false);
});

test('visibility loss during preload invalidates preparation without charging', async ({ page }) => {
  const waiting = [];
  await page.route(/\/img\/memogato-(black|white)-.*\.jpeg/, route => { waiting.push(route); });
  await page.goto('/index.html?challenge=flash');
  await page.locator('.challenge-fab:not(.challenge-fab--alt)').click();
  await instructions(page).getByRole('button', { name: 'começar', exact: true }).click();
  await expect.poll(() => waiting.length).toBeGreaterThan(0);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await Promise.all(waiting.map(route => route.continue()));
  await expect(page.locator('.modal-start')).toBeVisible();
  await expect(page.locator('.flash-target')).toHaveCount(0);
  expect(await used(page)).toBe(0);
});

test('third attempt disables restart while quit still requires confirmation', async ({ page }) => {
  await page.addInitScript(() => {
    const today = new Date();
    const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    localStorage.setItem('memogato.daily-attempts.v1', JSON.stringify({
      version: 1, attempts: { [key]: { challengeId: 'flash', used: 2 } }
    }));
  });
  await start(page);
  await expect(controls(page).getByRole('button', { name: 'reiniciar', exact: true })).toBeDisabled();
  await controls(page).getByRole('button', { name: 'desistir', exact: true }).click();
  await expect(page.locator('.modal-confirm .modal-title')).toHaveText('tem certeza...? :(');
  await page.locator('.modal-confirm').getByRole('button', { name: 'desistir', exact: true }).click();
  await expect(page.locator('.modal-start')).toBeVisible();
  await expect(page.locator('.challenge-fab:not(.challenge-fab--alt)')).toBeHidden();
  expect(await used(page)).toBe(3);
});
