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
  await page.locator('.modal-challenge-instructions').getByRole('button', { name: /^(começar|start)$/ }).click();
}

async function startOrdem(page) {
  await page.goto('/index.html?challenge=sequence');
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
  const targets = await page.locator('.sequence-target').evaluateAll(items => items.map(item => item.dataset.pairId));
  const sequence = fail ? [targets[1], targets[0], targets[2]] : targets;
  const free = [...new Set(await cardIdentities(page))].filter(id => !targets.includes(id));
  for (const id of [...sequence, ...free]) await matchIdentity(page, id);
  await expect(result(page)).toBeVisible();
}

test('SEQ-AC-08/18: instructions and Escape do not consume; keyboard starts with a named HUD', async ({ page }) => {
  await page.goto('/index.html?challenge=sequence');
  await fab(page).click();
  const instructions = page.locator('.modal-challenge-instructions');
  await expect(instructions).toBeVisible();
  expect(await used(page)).toBe(0);
  await page.keyboard.press('Escape');
  await expect(instructions).toBeHidden();
  await expect(fab(page)).toBeFocused();
  await fab(page).press('Enter');
  await instructions.getByRole('button', { name: 'começar', exact: true }).press('Enter');
  await expect(page.locator('.challenge-status [data-metric="attempts"]')).toHaveText('tentativas: 1/3');
  await expect(page.locator('.sequence-target')).toHaveCount(3);
  await expect(page.locator('.sequence-target[aria-current="step"]')).toHaveCount(1);
  await expect(cards(page).first()).toHaveAttribute('aria-label', 'Carta fechada');
  await cards(page).first().press('Enter');
  await expect(cards(page).first()).toHaveClass(/flip/);
});

test('SEQ-AC-02/07/19: success has a detailed summary, blocks input and preserves rankings and achievements', async ({ page }) => {
  await startOrdem(page);
  await finishOrdem(page);
  await expect(result(page).locator('.modal-title')).toHaveText('isso foi incrível!');
  for (const label of ['tempo de jogo', 'movimentos']) {
    await expect(result(page).getByText(label, { exact: true })).toBeVisible();
  }
  await expect(result(page).getByRole('button', { name: 'tentar novamente', exact: true })).toBeHidden();
  expect(await page.evaluate(() => [localStorage.getItem('memogato.rankings'), localStorage.getItem('memogato.progress.v1')])).toEqual([null, null]);
  await result(page).getByRole('button', { name: /voltar/i, exact: true }).click();
  await expect(fab(page)).toBeHidden();
  expect(await used(page)).toBe(0);
});

test('SEQ-AC-04/07/12: violation status remains visible and failure allows replay with a new charge', async ({ page }) => {
  await startOrdem(page);
  const targets = await page.locator('.sequence-target').evaluateAll(items => items.map(item => item.dataset.pairId));
  await matchIdentity(page, targets[1]);
  await expect(page.locator('.sequence-notice')).toHaveCount(0);
  await expect(page.locator('.challenge-status [data-metric="time"]')).toContainText('00:20');
  await expect(page.locator('.sequence-target').nth(1)).toHaveAttribute('aria-label', /violado/i);
  const remaining = [...new Set(await cardIdentities(page))].filter(id => id !== targets[1]);
  for (const id of [targets[0], targets[2], ...remaining.filter(id => !targets.includes(id))]) await matchIdentity(page, id);
  await expect(result(page).locator('.modal-title')).toHaveText('não foi dessa vez...');
  await expect(result(page).locator('.sequence-summary dd')).toHaveText(['9', '00:20']);
  expect(await page.evaluate(key => localStorage.getItem(key), DAILY_KEY)).toBeNull();
  await result(page).getByRole('button', { name: 'tentar novamente', exact: true }).click();
  await expect(page.locator('.modal-challenge-instructions')).toBeVisible();
  expect(await used(page)).toBe(1);
  await beginOrdem(page);
  await expect(page.locator('.challenge-status [data-metric="attempts"]')).toHaveText('tentativas: 2/3');
  await expect(page.locator('.sequence-target[aria-current="step"]')).toHaveCount(1);
});

test('SEQ-AC-16/20: failed completion write keeps the win blocked without a retry', async ({ page }) => {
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
  await expect(result(page)).toContainText('a conclusão vale só nesta sessão');
  await expect(result(page).getByRole('button', { name: 'Salvar novamente', exact: true })).toHaveCount(0);
  await page.clock.setFixedTime(new Date(2026, 11, 22, 0, 1));
  await page.evaluate(() => { window.failCompletion = false; });
  await page.locator('.modal-eco-result').getByRole('button', { name: 'voltar', exact: true }).click();
  await expect(fab(page)).toBeHidden();
  await page.locator('.modal-start').getByRole('button', { name: 'meus recordes', exact: true }).click();
  await page.keyboard.press('Escape');
  expect(await used(page)).toBe(1);
  expect(await page.evaluate(key => localStorage.getItem(key), DAILY_KEY)).toBeNull();
});

test('SEQ-AC-16: back from a non-durable win does not expose a recovery action on start', async ({ page }) => {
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
  await result(page).getByRole('button', { name: 'voltar', exact: true }).click();
  await expect(fab(page)).toBeHidden();
  await expect(page.locator('.sequence-pending-saves')).toHaveCount(0);
  await expect(page.locator('.modal-start').getByRole('button', { name: 'Salvar novamente', exact: true })).toHaveCount(0);
  await page.evaluate(() => { window.failCompletion = false; });
  expect(await used(page)).toBe(1);
  expect(await page.evaluate(key => localStorage.getItem(key), DAILY_KEY)).toBeNull();
});

test('SEQ-AC-03/17: mismatch does not move cards and a stale callback does not close cards after restart', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 21, 12) });
  await page.clock.pauseAt(new Date(2026, 11, 21, 12, 0, 1));
  await startOrdem(page);
  const groups = await pairGroups(page);
  const before = await cardIdentities(page);
  await cards(page).nth(groups[0][0]).dispatchEvent('click');
  await cards(page).nth(groups[1][0]).dispatchEvent('click');
  await page.clock.runFor(1499);
  await expect(page.locator('.memory-card.flip')).toHaveCount(2);
  expect(await cardIdentities(page)).toEqual(before);
  await page.clock.runFor(1);
  await expect(page.locator('.memory-card.flip')).toHaveCount(0);
  await cards(page).nth(groups[0][0]).dispatchEvent('click');
  await cards(page).nth(groups[1][0]).dispatchEvent('click');
  await restart(page);
  await cards(page).first().dispatchEvent('click');
  await page.clock.runFor(1600);
  await expect(page.locator('.memory-card.flip')).toHaveCount(1);
  await expect(page.locator('.challenge-status [data-metric="moves"]')).toHaveText('movimentos: 0');
});

test('SEQ-AC-09/17: invalidated preparation neither charges nor replaces a conventional round', async ({ page }) => {
  const held = [];
  let holding = true;
  await page.route('**/img/*.jpeg', route => {
    if (holding) held.push(route);
    else return route.continue();
  });
  await page.goto('/index.html?challenge=sequence');
  await fab(page).click();
  await beginOrdem(page);
  await expect.poll(() => held.length).toBeGreaterThan(0);
  await page.locator('.modal-start').getByRole('button', { name: 'começar', exact: true, includeHidden: true }).dispatchEvent('click');
  await page.locator('.modal-level').getByRole('button', { name: 'fácil!', exact: true }).click();
  holding = false;
  for (const route of held) await route.continue();
  await expect(cards(page)).toHaveCount(12);
  expect(await used(page)).toBe(0);
  await expect(page.locator('.sequence-hud')).toBeHidden();
});

test('SEQ-AC-20: offer change during preload does not charge the old challenge', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 0, 3, 23, 59) });
  const held = [];
  await page.route('**/img/*.jpeg', route => { held.push(route); });
  await page.goto('/index.html');
  await expect(fab(page)).toHaveAccessibleName('desafio sequência');
  await fab(page).click();
  await beginOrdem(page);
  await expect.poll(() => held.length).toBeGreaterThan(0);
  await page.clock.setFixedTime(new Date(2026, 0, 4, 0, 1));
  for (const route of held) await route.continue();
  await page.unroute('**/img/*.jpeg');
  await expect(fab(page)).toHaveAccessibleName('desafio trinca');
  await expect(page.locator('.challenge-notice')).toContainText('mudou');
  expect(await used(page)).toBe(0);
});

test('SEQ-AC-20: override revalidates the date after instructions and writes the completion on the admitted day', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 21, 23, 59) });
  await page.goto('/index.html?challenge=sequence');
  await fab(page).click();
  await page.clock.setFixedTime(new Date(2026, 11, 22, 0, 1));
  await beginOrdem(page);
  await expect(cards(page)).toHaveCount(18);
  await page.clock.setFixedTime(new Date(2026, 11, 23, 0, 1));
  await finishOrdem(page);
  expect(await page.evaluate(key => Object.keys(JSON.parse(localStorage.getItem(key)).completions), DAILY_KEY)).toEqual(['2026-12-22']);
  expect(await page.evaluate(key => Object.keys(JSON.parse(localStorage.getItem(key)).attempts), ATTEMPTS_KEY)).toEqual(['2026-12-22']);
});

test('SEQ-AC-13/14: third attempt ends in failure without replay or completion', async ({ page }) => {
  await startOrdem(page);
  await restart(page);
  await restart(page);
  await expect(page.locator('.sequence-last-attempt')).toHaveCount(0);
  await finishOrdem(page, true);
  await expect(result(page).locator('.modal-title')).toHaveText('não foi dessa vez...');
  await expect(result(page)).not.toContainText('Tentativas esgotadas por hoje.');
  await expect(result(page).getByRole('button', { name: 'tentar novamente', exact: true })).toBeHidden();
  await result(page).getByRole('button', { name: 'voltar', exact: true }).click();
  await expect(fab(page)).toBeHidden();
  expect(await used(page)).toBe(3);
  expect(await page.evaluate(key => localStorage.getItem(key), DAILY_KEY)).toBeNull();
});

test('SEQ-AC-13/20: third attempt allows restart again on the new day and blocks if the new day is already exhausted', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 21, 23, 59) });
  await startOrdem(page);
  await restart(page);
  await restart(page);
  const restartButton = controls(page).getByRole('button', { name: 'reiniciar', exact: true });
  await expect(restartButton).toBeDisabled();
  await page.clock.setFixedTime(new Date(2026, 11, 22, 0, 1));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(restartButton).toBeEnabled();
  await expect(page.locator('.sequence-last-attempt')).toHaveCount(0);
  await restart(page);
  await expect(page.locator('.challenge-status [data-metric="attempts"]')).toHaveText('tentativas: 1/3');
  await page.evaluate(key => {
    const payload = JSON.parse(localStorage.getItem(key));
    payload.attempts['2026-12-23'] = { challengeId: 'sequence', used: 3 };
    localStorage.setItem(key, JSON.stringify(payload));
  }, ATTEMPTS_KEY);
  await page.clock.setFixedTime(new Date(2026, 11, 23, 0, 1));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(restartButton).toBeDisabled();
});

test('SEQ-AC-20: dev ignores balance and completion without writing a counter above three; clearing preserves other days', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 21, 12) });
  await page.goto('/index.html');
  await page.evaluate(({ attemptsKey, dailyKey }) => {
    localStorage.setItem(attemptsKey, JSON.stringify({ version: 1, attempts: {
      '2026-12-21': { challengeId: 'sequence', used: 3 }, '2026-12-20': { challengeId: 'sequence', used: 2 }
    } }));
    localStorage.setItem(dailyKey, JSON.stringify({ version: 1, completions: { '2026-12-21': { challengeId: 'sequence', ruleVersion: 1 } } }));
  }, { attemptsKey: ATTEMPTS_KEY, dailyKey: DAILY_KEY });
  await page.goto('/index.html?dev=1&challenge=sequence');
  await fab(page).click();
  await beginOrdem(page);
  await expect(cards(page)).toHaveCount(18);
  await restart(page);
  expect(await used(page)).toBe(5);
  await page.goto('/index.html?challenge=sequence&clear-daily=1');
  expect(await used(page)).toBe(2);
  await expect(fab(page)).toBeVisible();
});

test('SEQ-AC-06: time excludes initial wait and confirmation, adding exactly 20 s per X', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 21, 12) });
  await page.clock.pauseAt(new Date(2026, 11, 21, 12, 0, 1));
  await startOrdem(page);
  const targets = await page.locator('.sequence-target').evaluateAll(items => items.map(item => item.dataset.pairId));
  await page.clock.runFor(10000);
  const identities = await cardIdentities(page);
  const indices = identities.flatMap((id, index) => id === targets[1] ? [index] : []);
  await cards(page).nth(indices[0]).dispatchEvent('click');
  await page.clock.runFor(2000);
  await cards(page).nth(indices[1]).dispatchEvent('click');
  await controls(page).getByRole('button', { name: 'reiniciar', exact: true }).click();
  await page.clock.runFor(5000);
  await confirmation(page).getByRole('button', { name: 'cancelar', exact: true }).click();
  await page.clock.runFor(1000);
  const free = [...new Set(identities)].filter(id => !targets.includes(id));
  for (const id of [targets[0], targets[2], ...free]) await matchIdentity(page, id);
  await expect(result(page)).toBeVisible();
  const values = await result(page).locator('.sequence-summary dd').allTextContents();
  expect(values).toEqual(['9', '00:23']);
});

test('SEQ-AC-10: unavailable read and write failure block admission; recovery allows a new request', async ({ page }) => {
  await page.addInitScript(() => {
    const get = Storage.prototype.getItem;
    const set = Storage.prototype.setItem;
    window.failRead = true;
    Storage.prototype.getItem = function(key) {
      if (window.failRead && key === 'memogato.daily-attempts.v1') throw new Error('read');
      return get.call(this, key);
    };
    Storage.prototype.setItem = function(key, value) {
      if (window.failWrite && key === 'memogato.daily-attempts.v1') throw new Error('write');
      return set.call(this, key, value);
    };
  });
  await page.goto('/index.html?challenge=sequence');
  await fab(page).click();
  await expect(page.locator('.challenge-notice')).toContainText('Nenhuma nova partida');
  await expect(cards(page)).toHaveCount(0);
  await page.evaluate(() => { window.failRead = false; window.failWrite = true; });
  await fab(page).click();
  await beginOrdem(page);
  await expect(page.locator('.challenge-notice')).toBeVisible();
  expect(await used(page)).toBe(0);
  await page.evaluate(() => { window.failWrite = false; });
  await fab(page).click();
  await beginOrdem(page);
  await expect(cards(page)).toHaveCount(18);
  expect(await used(page)).toBe(1);
});

for (const locale of ['pt-BR', 'en']) {
  for (const viewport of [{ width: 360, height: 640 }, { width: 375, height: 667 }, { width: 667, height: 375 }]) {
    for (const scale of [100, 200]) {
      test.describe(`SEQ-AC-18 ${locale} ${viewport.width}x${viewport.height} text ${scale}%`, () => {
        test.use({ locale, viewport, reducedMotion: 'reduce' });
        test('instructions, third attempt, violation and result do not overlap content', async ({ page }, testInfo) => {
          await page.goto('/index.html?challenge=sequence');
          await page.addStyleTag({ content: `html { font-size: ${scale}%; }` });
          await fab(page).click();
          const instructions = page.locator('.modal-challenge-instructions');
          await expect(instructions).toBeVisible();
          expect(await instructions.locator('.modal-panel').evaluate(panel => panel.scrollWidth <= panel.clientWidth + 1)).toBe(true);
          await beginOrdem(page);
          await expect(cards(page)).toHaveCount(18);
          const restartLabel = locale === 'en' ? 'restart' : 'reiniciar';
          for (let count = 0; count < 2; count += 1) {
            await controls(page).getByRole('button', { name: restartLabel, exact: true }).click();
            await confirmation(page).getByRole('button', { name: restartLabel, exact: true }).click();
          }
          await page.evaluate(() => window.scrollTo(0, 0));
          await expect(page.locator('.sequence-last-attempt')).toHaveCount(0);
          const hudBox = await page.locator('.sequence-hud').boundingBox();
          const boardBox = await page.locator('.memory-game').boundingBox();
          const controlsBox = await controls(page).boundingBox();
          expect(hudBox.height).toBeLessThan(viewport.height * 0.65);
          const overlapsBoard = Math.min(hudBox.x + hudBox.width, boardBox.x + boardBox.width)
              - Math.max(hudBox.x, boardBox.x) > 1
            && Math.min(hudBox.y + hudBox.height, boardBox.y + boardBox.height)
              - Math.max(hudBox.y, boardBox.y) > 1;
          expect(overlapsBoard, JSON.stringify({ hudBox, boardBox })).toBe(false);
          expect(boardBox.y + boardBox.height).toBeLessThanOrEqual(controlsBox.y + 1);
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
          expect(await page.locator('.challenge-status [data-metric="attempts"]').evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16 * scale / 100);
          const snapshot = await page.locator('.memory-game').ariaSnapshot();
          expect(snapshot).not.toContain('Memogato');
          await page.screenshot({ path: testInfo.outputPath('sequence-playing.png'), fullPage: true });
          await finishOrdem(page, true);
          const panel = result(page).locator('.modal-panel');
          expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await expect(result(page).getByRole('button', { name: locale === 'en' ? 'back' : 'voltar', exact: true })).toBeFocused();
          await page.screenshot({ path: testInfo.outputPath('sequence-result.png'), fullPage: true });
        });
      });
    }
  }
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

test('SEQ-AC-08/09/15: given balance, duplicate start charges once and reload does not resume the board', async ({ page }) => {
  await page.goto('/index.html?challenge=sequence');
  await fab(page).dispatchEvent('click');
  await fab(page).dispatchEvent('click');
  const begin = page.locator('.modal-challenge-instructions').getByRole('button', { name: 'começar', exact: true });
  await begin.evaluate(button => { button.click(); button.click(); });
  await expect(cards(page)).toHaveCount(18);
  expect(await used(page)).toBe(1);
  await page.reload();
  await expect(cards(page)).toHaveCount(0);
  expect(await used(page)).toBe(1);
});

test('SEQ-AC-11/12/13: restart changes layout, cancellation does not charge and third attempt does not restart', async ({ page }) => {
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
  await expect(fab(page)).toBeHidden();
  expect(await page.evaluate(key => localStorage.getItem(key), DAILY_KEY)).toBeNull();
});

test('SEQ-AC-10/11/17: failure saving the restart preserves the round and the mismatch resolution', async ({ page }) => {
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

test('SEQ-AC-08/10: preload failure does not charge and allows trying again', async ({ page }) => {
  await page.route('**/img/*.jpeg', route => route.abort());
  await page.goto('/index.html?challenge=sequence');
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

test('SEQ-AC-10/14: corrupted counter blocks sequence without repairing or blocking the conventional game', async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, '{invalid'), ATTEMPTS_KEY);
  await page.goto('/index.html?challenge=sequence');
  await fab(page).click();
  await expect(cards(page)).toHaveCount(0);
  await expect(page.locator('.challenge-notice')).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key), ATTEMPTS_KEY)).toBe('{invalid');
  await page.locator('.modal-start').getByRole('button', { name: 'começar', exact: true }).click();
  await page.getByRole('button', { name: 'fácil!', exact: true }).click();
  await expect(cards(page)).toHaveCount(12);
});

test('SEQ-AC-20: restart after midnight consumes the new day without returning the previous one', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 21, 23, 59, 0) });
  await startOrdem(page);
  await page.clock.setFixedTime(new Date(2026, 11, 22, 0, 1, 0));
  await restart(page);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).attempts, ATTEMPTS_KEY)).toEqual({
    '2026-12-21': { challengeId: 'sequence', used: 1 },
    '2026-12-22': { challengeId: 'sequence', used: 1 }
  });
});
