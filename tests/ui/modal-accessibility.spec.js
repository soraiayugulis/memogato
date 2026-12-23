import { test, expect } from '@playwright/test';
import { pairGroups } from './pairs.js';

const modal = (page, name) => page.locator(`.modal-${name}`);
const title = (page, name) => modal(page, name).locator('.modal-title');
const button = (page, name, label) => modal(page, name).getByRole('button', { name: label, exact: true });

async function playEasy(page) {
  await button(page, 'start', 'começar').click();
  await button(page, 'level', 'fácil!').click();
  await expect(page.locator('.memory-card')).toHaveCount(12);
}

async function win(page) {
  await playEasy(page);
  const cards = page.locator('.memory-card');
  const groups = await pairGroups(page);
  for (const [first, second] of groups) {
    await cards.nth(first).click();
    await cards.nth(second).click();
  }
  await expect(modal(page, 'victory')).toBeVisible();
}

async function seedRecords(page) {
  await page.addInitScript(() => {
    localStorage.setItem('memogato.rankings', JSON.stringify({
      easy: [], medium: [{ date: '2026-12-07T10:00:00.000Z', attempts: 12, durationMs: 6000 }], hard: []
    }));
  });
}

test('named initial dialog, focused title and unique IDs across all modals', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(page.getByRole('dialog', { name: 'vamos jogar!', exact: true })).toBeVisible();
  await expect(title(page, 'start')).toBeFocused();
  const dialogs = await page.locator('[role="dialog"]').evaluateAll(elements => elements.map(dialog => {
    const id = dialog.getAttribute('aria-labelledby');
    return {
      id, named: Boolean(document.getElementById(id)?.textContent),
      modal: dialog.getAttribute('aria-modal'),
      titleTabindex: document.getElementById(id)?.getAttribute('tabindex')
    };
  }));
  expect(dialogs).toHaveLength(8);
  expect(new Set(dialogs.map(dialog => dialog.id)).size).toBe(8);
  expect(dialogs.every(dialog => dialog.named && dialog.modal === 'true' && dialog.titleTabindex === '-1')).toBe(true);
  await expect(title(page, 'start')).toHaveCSS('outline-style', 'none');
});

test('Tab and Shift+Tab contain focus on the initial screen; Escape and backdrop click do not close', async ({ page }) => {
  await page.goto('/index.html');
  await expect(title(page, 'start')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'start', 'começar')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'start', 'meus recordes')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'start', 'minhas conquistas')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(modal(page, 'start').locator('.challenge-fab')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'start', 'começar')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(modal(page, 'start').locator('.challenge-fab')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(button(page, 'start', 'minhas conquistas')).toBeFocused();
  await page.keyboard.press('Escape');
  await modal(page, 'start').click({ position: { x: 2, y: 2 } });
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(modal(page, 'start')).toBeVisible();
});

for (const method of ['Escape', 'voltar']) {
  test(`selection returns to origin with ${method}, without starting a round`, async ({ page }) => {
    await page.goto('/index.html');
    await button(page, 'start', 'começar').click();
    await expect(title(page, 'level')).toBeFocused();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await page.keyboard.press('Shift+Tab');
    await expect(button(page, 'level', 'voltar')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(button(page, 'level', 'fácil!')).toBeFocused();
    if (method === 'Escape') await page.keyboard.press('Escape');
    else await button(page, 'level', 'voltar').click();
    await expect(button(page, 'start', 'começar')).toBeFocused();
    await expect(page.locator('.memory-card')).toHaveCount(0);
  });
}

test('records respect tab roving, disabled button and return to the origin action', async ({ page }) => {
  await page.goto('/index.html');
  for (let cycle = 0; cycle < 3; cycle += 1) {
    await button(page, 'start', 'meus recordes').click();
    await expect(title(page, 'records')).toBeFocused();
    await expect(page.getByRole('dialog', { name: 'meus recordes', exact: true })).toBeVisible();
    await expect(button(page, 'records', 'limpar este nível')).toBeDisabled();
    await page.keyboard.press('Tab');
    await expect(modal(page, 'records').getByRole('tab', { name: 'médio', exact: true })).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(modal(page, 'records').getByRole('tab', { name: 'difícil', exact: true })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(button(page, 'records', 'voltar')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(modal(page, 'records').getByRole('tab', { name: 'difícil', exact: true })).toBeFocused();
    if (cycle === 1) await button(page, 'records', 'voltar').click();
    else await page.keyboard.press('Escape');
    await expect(button(page, 'start', 'meus recordes')).toBeFocused();
  }
});

test('confirmation recalculates controls and Escape cancels without leaving records', async ({ page }) => {
  await seedRecords(page);
  await page.goto('/index.html');
  await button(page, 'start', 'meus recordes').click();
  await button(page, 'records', 'limpar este nível').click();
  await expect(button(page, 'records', 'cancelar')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(button(page, 'records', 'apagar')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'records', 'cancelar')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(button(page, 'records', 'limpar este nível')).toBeFocused();
  await expect(modal(page, 'records').locator('tbody tr')).toHaveCount(1);
  await expect(modal(page, 'records')).toBeVisible();
});

test('confirmation uses the initial tab level when it is not medium', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('memogato.rankings', JSON.stringify({
      easy: [{ date: '2026-12-07T10:00:00.000Z', attempts: 10, durationMs: 5000 }], medium: [], hard: []
    }));
  });
  await page.goto('/index.html');
  await button(page, 'start', 'meus recordes').click();
  await expect(modal(page, 'records').getByRole('tab', { name: 'fácil', exact: true })).toHaveAttribute('aria-selected', 'true');
  await button(page, 'records', 'limpar este nível').click();
  await expect(modal(page, 'records').locator('.records-confirm')).toHaveText('apagar os recordes do nível fácil?');
  await button(page, 'records', 'apagar').click();
  await expect(modal(page, 'records').locator('.records-empty')).toHaveText('nenhum recorde no nível fácil ainda. vamos jogar?');
  await expect(button(page, 'records', 'limpar este nível')).toBeDisabled();
});

test('accepted confirmation returns focus to the tab when clear becomes disabled', async ({ page }) => {
  await seedRecords(page);
  await page.goto('/index.html');
  await button(page, 'start', 'meus recordes').click();
  await button(page, 'records', 'limpar este nível').click();
  await button(page, 'records', 'apagar').click();
  await expect(button(page, 'records', 'limpar este nível')).toBeDisabled();
  await expect(modal(page, 'records').getByRole('tab', { name: 'médio', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'records', 'voltar')).toBeFocused();
});

test('background stays inert and external focus attempts do not escape the dialog', async ({ page }) => {
  await page.goto('/index.html');
  expect(await page.locator('.game-header, .game-container, .site-footer').evaluateAll(elements =>
    elements.every(el => el.inert))).toBe(true);
  await page.evaluate(() => {
    const control = document.createElement('button');
    control.textContent = 'controle externo';
    document.querySelector('.game-header').appendChild(control);
    control.focus();
  });
  await expect(title(page, 'start')).toBeFocused();
  await page.evaluate(() => { document.body.tabIndex = -1; document.body.focus(); });
  await expect(title(page, 'start')).toBeFocused();
  expect(await title(page, 'start').evaluate(el => Boolean(el.closest('[inert], [aria-hidden="true"]')))).toBe(false);
});

test('with no enabled controls, Tab and Shift+Tab keep focus on the title', async ({ page }) => {
  await page.goto('/index.html');
  await modal(page, 'start').locator('button').evaluateAll(elements => {
    elements.forEach(el => { el.disabled = true; });
  });
  await page.keyboard.press('Tab');
  await expect(title(page, 'start')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(title(page, 'start')).toBeFocused();
});

test('starting a round releases the background and leaves no focus on hidden content', async ({ page }) => {
  await page.goto('/index.html');
  await playEasy(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.locator('.game-header, .game-container, .site-footer').evaluateAll(elements =>
    elements.every(el => !el.inert))).toBe(true);
  expect(await page.evaluate(() => Boolean(document.activeElement.closest('[hidden]')))).toBe(false);
  expect(await page.locator('.memory-card').evaluateAll(elements => elements.every(el => el.tabIndex === -1))).toBe(true);
});

for (const action of ['Escape', 'voltar', 'mais uma vez!']) {
  test(`win isolates the board and navigates via ${action} without losing focus`, async ({ page }) => {
    await page.goto('/index.html');
    await win(page);
    await expect(page.getByRole('dialog', { name: 'muito bem!', exact: true })).toBeVisible();
    await expect(title(page, 'victory')).toBeFocused();
    expect(await page.locator('.game-container').evaluate(el => el.inert)).toBe(true);
    await page.keyboard.press('Shift+Tab');
    await expect(button(page, 'victory', 'voltar')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(button(page, 'victory', 'mais uma vez!')).toBeFocused();
    if (action === 'Escape') await page.keyboard.press('Escape');
    else await button(page, 'victory', action).click();
    if (action === 'mais uma vez!') await expect(title(page, 'level')).toBeFocused();
    else await expect(button(page, 'start', 'começar')).toBeFocused();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await expect(page.locator('.memory-card')).toHaveCount(0);
  });
}
