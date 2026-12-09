import { test, expect } from '@playwright/test';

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
  const groups = await cards.evaluateAll(elements => {
    const pairs = new Map();
    elements.forEach((card, index) => {
      const id = card.dataset.framework;
      if (!pairs.has(id)) pairs.set(id, []);
      pairs.get(id).push(index);
    });
    return [...pairs.values()];
  });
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

test('diálogo inicial nomeado, título focado e IDs únicos em todas as modais', async ({ page }) => {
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
  expect(dialogs).toHaveLength(5);
  expect(new Set(dialogs.map(dialog => dialog.id)).size).toBe(5);
  expect(dialogs.every(dialog => dialog.named && dialog.modal === 'true' && dialog.titleTabindex === '-1')).toBe(true);
  expect(await title(page, 'start').evaluate(el => parseFloat(getComputedStyle(el).outlineWidth))).toBeGreaterThan(0);
});

test('Tab e Shift+Tab contêm foco na inicial; Escape e clique no fundo não fecham', async ({ page }) => {
  await page.goto('/index.html');
  await expect(title(page, 'start')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'start', 'começar')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'start', 'meus recordes')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'start', 'minhas conquistas')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'start', 'começar')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(button(page, 'start', 'minhas conquistas')).toBeFocused();
  await page.keyboard.press('Escape');
  await modal(page, 'start').click({ position: { x: 2, y: 2 } });
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(modal(page, 'start')).toBeVisible();
});

for (const method of ['Escape', 'voltar']) {
  test(`seleção retorna à origem com ${method}, sem iniciar partida`, async ({ page }) => {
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

test('recordes respeitam tab roving, botão desabilitado e retorno à ação de origem', async ({ page }) => {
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

test('confirmação recalcula controles e Escape cancela sem sair de recordes', async ({ page }) => {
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

test('confirmação usa o nível da aba inicial quando não é médio', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('memogato.rankings', JSON.stringify({
      easy: [{ date: '2026-12-07T10:00:00.000Z', attempts: 10, durationMs: 5000 }], medium: [], hard: []
    }));
  });
  await page.goto('/index.html');
  await button(page, 'start', 'meus recordes').click();
  await expect(modal(page, 'records').getByRole('tab', { name: 'fácil', exact: true })).toHaveAttribute('aria-selected', 'true');
  await button(page, 'records', 'limpar este nível').click();
  await expect(modal(page, 'records').locator('.records-confirm')).toHaveText('apagar os recordes do fácil?');
  await button(page, 'records', 'apagar').click();
  await expect(modal(page, 'records').locator('.records-empty')).toHaveText('nenhum recorde no fácil ainda. vamos jogar?');
  await expect(button(page, 'records', 'limpar este nível')).toBeDisabled();
});

test('confirmação aceita devolve foco à aba quando limpar fica desabilitado', async ({ page }) => {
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

test('fundo fica inerte e tentativas de foco externo não escapam do diálogo', async ({ page }) => {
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

test('sem controles habilitados, Tab e Shift+Tab mantêm foco no título', async ({ page }) => {
  await page.goto('/index.html');
  await modal(page, 'start').locator('button').evaluateAll(elements => {
    elements.forEach(el => { el.disabled = true; });
  });
  await page.keyboard.press('Tab');
  await expect(title(page, 'start')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(title(page, 'start')).toBeFocused();
});

test('iniciar partida libera o fundo e não deixa foco em conteúdo oculto', async ({ page }) => {
  await page.goto('/index.html');
  await playEasy(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.locator('.game-header, .game-container, .site-footer').evaluateAll(elements =>
    elements.every(el => !el.inert))).toBe(true);
  expect(await page.evaluate(() => Boolean(document.activeElement.closest('[hidden]')))).toBe(false);
  expect(await page.locator('.memory-card').evaluateAll(elements => elements.every(el => el.tabIndex === -1))).toBe(true);
});

for (const action of ['Escape', 'voltar', 'mais uma vez!']) {
  test(`vitória isola tabuleiro e navega por ${action} sem perder o foco`, async ({ page }) => {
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
