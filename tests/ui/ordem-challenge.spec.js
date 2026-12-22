import { test, expect } from '@playwright/test';
import { pairGroups, cardIdentities } from './pairs.js';

const ATTEMPTS_KEY = 'memogato.daily-attempts.v1';
const DAILY_KEY = 'memogato.daily.v1';
const cards = page => page.locator('.memory-card');
const fab = page => page.locator('.modal-start .challenge-fab:not(.challenge-fab--alt)');
const confirmation = page => page.locator('.modal-confirm');
const controls = page => page.locator('.game-controls');
const result = page => page.locator('.modal-eco-result');

async function beginOrdem(page) {
  await page.locator('.modal-ordem-instructions').getByRole('button', { name: /^(Começar|Start)$/ }).click();
}

async function startOrdem(page) {
  await page.goto('/index.html?desafio=ordem');
  await fab(page).click();
  await beginOrdem(page);
  await expect(cards(page)).toHaveCount(18);
  await expect(controls(page)).toBeVisible();
}

async function matchIdentity(page, id) {
  const identities = await cardIdentities(page);
  for (let index = 0; index < identities.length; index += 1) {
    if (identities[index] === id) await cards(page).nth(index).dispatchEvent('click');
  }
}

async function finishOrdem(page, fail = false) {
  const targets = await page.locator('.ordem-target').evaluateAll(items => items.map(item => item.dataset.pairId));
  const sequence = fail ? [targets[1], targets[0], targets[2]] : targets;
  const free = [...new Set(await cardIdentities(page))].filter(id => !targets.includes(id));
  for (const id of [...sequence, ...free]) await matchIdentity(page, id);
  await expect(result(page)).toBeVisible();
}

test('ORD-AC-08/18: instruções e Escape não consomem; teclado inicia com HUD nomeado', async ({ page }) => {
  await page.goto('/index.html?desafio=ordem');
  await fab(page).click();
  const instructions = page.locator('.modal-ordem-instructions');
  await expect(instructions).toBeVisible();
  expect(await used(page)).toBe(0);
  await page.keyboard.press('Escape');
  await expect(instructions).toBeHidden();
  await expect(fab(page)).toBeFocused();
  await fab(page).press('Enter');
  await instructions.getByRole('button', { name: 'Começar', exact: true }).press('Enter');
  await expect(page.locator('.ordem-attempt')).toHaveText('Tentativa 1 de 3');
  await expect(page.locator('.ordem-target')).toHaveCount(3);
  await expect(page.locator('.ordem-target[aria-current="step"]')).toHaveCount(1);
  await expect(cards(page).first()).toHaveAttribute('aria-label', 'Carta fechada');
  await cards(page).first().press('Enter');
  await expect(cards(page).first()).toHaveClass(/flip/);
});

test('ORD-AC-02/07/19: sucesso tem resumo detalhado, bloqueia entrada e preserva rankings e conquistas', async ({ page }) => {
  await startOrdem(page);
  await finishOrdem(page);
  await expect(result(page).locator('.modal-title')).toHaveText('Desafio cumprido!');
  for (const label of ['Tempo jogado', 'Penalidades', 'Tempo total', 'Jogadas']) {
    await expect(result(page).getByText(label, { exact: true })).toBeVisible();
  }
  await expect(result(page).getByRole('button', { name: 'Tentar novamente', exact: true })).toBeHidden();
  expect(await page.evaluate(() => [localStorage.getItem('memogato.rankings'), localStorage.getItem('memogato.progress.v1')])).toEqual([null, null]);
  await result(page).getByRole('button', { name: /voltar/i, exact: true }).click();
  await expect(fab(page)).toBeDisabled();
  expect(await used(page)).toBe(1);
});

test('ORD-AC-04/07/12: violação avisa +20 s e falha permite replay com nova cobrança', async ({ page }) => {
  await startOrdem(page);
  const targets = await page.locator('.ordem-target').evaluateAll(items => items.map(item => item.dataset.pairId));
  await matchIdentity(page, targets[1]);
  await expect(page.locator('.ordem-notice')).toContainText('+20 s');
  await expect(page.locator('.ordem-target').nth(1)).toHaveAttribute('aria-label', /violado/i);
  const remaining = [...new Set(await cardIdentities(page))].filter(id => id !== targets[1]);
  for (const id of [targets[0], targets[2], ...remaining.filter(id => !targets.includes(id))]) await matchIdentity(page, id);
  await expect(result(page).locator('.modal-title')).toHaveText('Sequência não cumprida');
  await expect(result(page).locator('.ordem-summary')).toContainText('+00:20');
  expect(await page.evaluate(key => localStorage.getItem(key), DAILY_KEY)).toBeNull();
  await result(page).getByRole('button', { name: 'Tentar novamente', exact: true }).click();
  await expect(page.locator('.ordem-attempt')).toHaveText('Tentativa 2 de 3');
  await expect(page.locator('.ordem-target[aria-current="step"]')).toHaveCount(1);
});

test('ORD-AC-16/20: vitória não salva tem retry real sem custo e mantém data original', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 21, 23, 59) });
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (window.failCompletion && key === 'memogato.daily.v1') throw new Error('quota');
      return set.call(this, key, value);
    };
  });
  await startOrdem(page);
  await page.evaluate(() => { window.failCompletion = true; });
  await finishOrdem(page);
  await expect(result(page)).toContainText('Se fechar o app antes de salvar');
  const retry = result(page).getByRole('button', { name: 'Salvar novamente', exact: true });
  await retry.click();
  await expect(retry).toBeVisible();
  await page.clock.setFixedTime(new Date(2026, 11, 22, 0, 1));
  await page.evaluate(() => { window.failCompletion = false; });
  await retry.click();
  await expect(retry).toBeHidden();
  expect(await used(page)).toBe(1);
  expect(await page.evaluate(key => Object.keys(JSON.parse(localStorage.getItem(key)).completions), DAILY_KEY)).toEqual(['2026-12-21']);
});

test('ORD-AC-16: voltar da vitória não salva mantém ação de salvar acessível na inicial', async ({ page }) => {
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (window.failCompletion && key === 'memogato.daily.v1') throw new Error('quota');
      return set.call(this, key, value);
    };
  });
  await startOrdem(page);
  await page.evaluate(() => { window.failCompletion = true; });
  await finishOrdem(page);
  await result(page).getByRole('button', { name: 'Voltar', exact: true }).click();
  await expect(fab(page)).toBeDisabled();
  await page.locator('.modal-start').getByRole('button', { name: 'Salvar novamente', exact: true }).click();
  await expect(result(page)).toBeVisible();
  await page.evaluate(() => { window.failCompletion = false; });
  await result(page).getByRole('button', { name: 'Salvar novamente', exact: true }).click();
  expect(await used(page)).toBe(1);
});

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
  const begin = page.locator('.modal-ordem-instructions').getByRole('button', { name: 'Começar', exact: true });
  await begin.evaluate(button => { button.click(); button.click(); });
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
  await beginOrdem(page);
  await expect(page.locator('.challenge-notice')).toBeVisible();
  await expect(cards(page)).toHaveCount(0);
  expect(await used(page)).toBe(0);
  await page.unroute('**/img/*.jpeg');
  await fab(page).click();
  await beginOrdem(page);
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
