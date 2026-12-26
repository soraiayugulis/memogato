import { test, expect } from '@playwright/test';
import { cardIdentities } from './pairs.js';

const ATTEMPTS_KEY = 'memogato.daily-attempts.v1';
const DAILY_KEY = 'memogato.daily.v1';
const resultModal = page => page.locator('.modal-eco-result');
const fab = page => page.locator('.modal-start .challenge-fab:not(.challenge-fab--alt)');

async function startFlash(page, { locale = 'pt-BR', scale = 100, path = '/index.html?challenge=flash' } = {}) {
  const time = new Date(2026, 11, 26, 10);
  await page.clock.install({ time });
  await page.clock.pauseAt(time);
  await page.goto(path);
  await page.addStyleTag({ content: `html { font-size: ${scale}%; }` });
  await fab(page).click();
  const instructions = page.locator('.modal-challenge-instructions');
  await expect(instructions).toContainText(locale === 'en' ? 'switching apps/tabs' : 'trocar de app/aba');
  await instructions.getByRole('button', { name: locale === 'en' ? 'Start' : 'Começar', exact: true }).click();
  await expect(page.locator('.flash-target')).toHaveCount(5);
}

async function presentation(page, length) {
  if (await page.locator('.flash-phase[data-phase="countdown"]').count()) await page.clock.runFor(3000);
  const positions = [];
  for (let step = 0; step < length; step += 1) {
    positions.push(await page.locator('.flash-target.is-highlighted').getAttribute('data-position'));
    await page.clock.runFor(850);
  }
  return positions;
}

async function respond(page, positions) {
  for (const [index, position] of positions.entries()) {
    if (index > 0) await page.clock.runFor(100);
    await page.locator(`.flash-target[data-position="${position}"]`).dispatchEvent('click');
  }
}

async function failStage(page, length, correct = 0) {
  const positions = await presentation(page, length);
  await respond(page, positions.slice(0, correct));
  if (correct > 0) await page.clock.runFor(100);
  const wrong = await page.locator('.flash-target').evaluateAll((targets, expected) =>
    targets.find(target => target.dataset.position !== expected).dataset.position, positions[correct]);
  await respond(page, [wrong]);
  await expect(resultModal(page)).toBeVisible();
}

async function win(page) {
  for (const [stage, length] of [4, 6, 8].entries()) {
    if (stage > 0) await page.clock.runFor(900);
    await respond(page, await presentation(page, length));
  }
  await expect(resultModal(page)).toBeVisible();
}

async function used(page) {
  return page.evaluate(key => Object.values(JSON.parse(localStorage.getItem(key))?.attempts ?? {})
    .reduce((sum, entry) => sum + entry.used, 0), ATTEMPTS_KEY);
}

test('start shows a three-second countdown and a stronger highlight than neutral borders or keyboard focus', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await startFlash(page);
  const phase = page.locator('.flash-phase');
  const highlighted = page.locator('.flash-target.is-highlighted');
  const bounds = await page.locator('.flash-targets').boundingBox();
  await expect(phase).toHaveText('Prepare-se: 3');
  await expect(highlighted).toHaveCount(0);
  await page.locator('.flash-target').first().dispatchEvent('click');
  await expect(page.locator('.challenge-status [data-metric="moves"]')).toHaveText('movimentos: 0');
  await page.clock.runFor(999);
  await expect(highlighted).toHaveCount(0);
  await page.clock.runFor(1);
  await expect(phase).toHaveText('Prepare-se: 2');
  await page.clock.runFor(1000);
  await expect(phase).toHaveText('Prepare-se: 1');
  await page.clock.runFor(999);
  await expect(highlighted).toHaveCount(0);
  await page.clock.runFor(1);
  await expect(phase).toHaveText('observe!');
  await expect(highlighted).toHaveCount(1);
  expect(await page.locator('.flash-targets').boundingBox()).toEqual(bounds);
  const resting = page.locator('.flash-target:not(.is-highlighted)').first();
  await resting.focus();
  await page.keyboard.press('Tab');
  await resting.focus();
  await expect(resting).toHaveCSS('border-top-width', '1px');
  await expect(resting).toHaveCSS('border-top-color', 'rgb(98, 102, 106)');
  await expect(resting).toHaveCSS('outline-style', 'dashed');
  await expect(highlighted).toHaveCSS('outline-width', '5px');
  await expect(highlighted).toHaveCSS('outline-style', 'solid');
  await page.screenshot({ path: testInfo.outputPath('flash-highlight.png'), fullPage: true });
});

test('Common HUD accumulates accepted moves across stages without counting early input', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await startFlash(page, { scale: 200 });
  await expect(page.locator('.challenge-status [data-metric="attempts"]')).toHaveText('tentativas: 1/3');
  await expect(page.locator('.flash-stage, .flash-progress')).toHaveCount(0);
  await expect(page.locator('.challenge-status [data-metric="moves"]')).toHaveText('movimentos: 0');
  const initialBounds = await page.locator('.flash-targets').boundingBox();
  await page.locator('.flash-target').first().dispatchEvent('click');
  await expect(page.locator('.challenge-status [data-metric="moves"]')).toHaveText('movimentos: 0');
  const positions = await presentation(page, 4);
  await respond(page, positions.slice(0, 1));
  await expect(page.locator('.challenge-status [data-metric="moves"]')).toHaveText('movimentos: 1');
  await page.clock.runFor(100);
  await respond(page, positions.slice(1));
  expect(await page.locator('.flash-targets').boundingBox()).toEqual(initialBounds);
  await page.clock.runFor(900);
  await expect(page.locator('.flash-phase')).toHaveText('observe!');
  await expect(page.locator('.challenge-status [data-metric="moves"]')).toHaveText('movimentos: 4');
});

test('instructions cancel without charge and keyboard play keeps focus and filters held keys', async ({ page }) => {
  const time = new Date(2026, 11, 26, 10);
  await page.clock.install({ time });
  await page.clock.pauseAt(time);
  await page.goto('/index.html?challenge=flash');
  await fab(page).click();
  await page.keyboard.press('Escape');
  await expect(fab(page)).toBeFocused();
  expect(await used(page)).toBe(0);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(page.locator('.flash-target[data-position="center"]')).toBeFocused();
  const positions = await presentation(page, 4);
  await page.locator(`.flash-target[data-position="${positions[0]}"]`).focus();
  await page.keyboard.press('Space');
  await expect(page.locator('.challenge-status [data-metric="moves"]')).toHaveText('movimentos: 1');
  await page.clock.runFor(100);
  await page.locator(`.flash-target[data-position="${positions[1]}"]`).focus();
  await page.evaluate(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {
    key: 'Enter', repeat: true, bubbles: true, cancelable: true
  })));
  await expect(page.locator('.challenge-status [data-metric="moves"]')).toHaveText('movimentos: 1');
  await page.keyboard.press('Enter');
  await expect(page.locator('.challenge-status [data-metric="moves"]')).toHaveText('movimentos: 2');
  await page.keyboard.press('Escape');
  await expect(fab(page)).toBeVisible();
  expect(await used(page)).toBe(1);
});

test('failure summary reports completed stages, current progress and duration with paid replay', async ({ page }) => {
  await startFlash(page);
  await respond(page, await presentation(page, 4));
  await page.clock.runFor(900);
  await failStage(page, 6, 3);
  const summary = resultModal(page).locator('.flash-summary');
  await expect(summary).toContainText('Etapas concluídas');
  await expect(summary).toContainText('1 de 3');
  await expect(summary).toContainText('Etapa 2: 3 de 6');
  await expect(summary).toContainText('Tempo da tentativa');
  await expect(resultModal(page).locator('.modal-title')).toContainText('Tentativa encerrada');
  expect(await page.evaluate(key => localStorage.getItem(key), DAILY_KEY)).toBeNull();
  await resultModal(page).getByRole('button', { name: 'Tentar novamente', exact: true }).click();
  expect(await used(page)).toBe(1);
  await page.locator('.modal-challenge-instructions').getByRole('button', { name: 'Começar', exact: true }).click();
  await expect(page.locator('.challenge-status [data-metric="attempts"]')).toHaveText('tentativas: 2/3');
  expect(await used(page)).toBe(2);
});

test('last-attempt notice follows refreshed daily availability without changing the admitted attempt', async ({ page }) => {
  await page.addInitScript(key => {
    localStorage.setItem(key, JSON.stringify({ version: 1, attempts: {
      '2026-12-26': { challengeId: 'flash', used: 2 }
    } }));
  }, ATTEMPTS_KEY);
  await startFlash(page);
  await expect(page.locator('.flash-last-attempt')).toBeVisible();
  await page.clock.setSystemTime(new Date(2026, 11, 27, 10));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.locator('.flash-last-attempt')).toBeHidden();
  await expect(page.locator('.challenge-status [data-metric="attempts"]')).toHaveText('tentativas: 3/3');
  await expect(page.locator('.game-controls').getByRole('button', { name: 'reiniciar', exact: true })).toBeEnabled();
  expect(await used(page)).toBe(3);
});

test('victory reports three stages and duration, blocks replay and preserves normal progress', async ({ page }) => {
  await startFlash(page);
  await win(page);
  await expect(resultModal(page).locator('.modal-title')).toHaveText('Desafio cumprido!');
  await expect(resultModal(page).locator('.flash-summary')).toContainText('3 de 3');
  await expect(resultModal(page).locator('.flash-summary')).toContainText('Tempo da tentativa');
  await expect(resultModal(page).getByRole('button', { name: 'Tentar novamente', exact: true })).toBeHidden();
  await expect(resultModal(page)).not.toContainText('undefined');
  expect(await page.evaluate(() => [localStorage.getItem('memogato.rankings'), localStorage.getItem('memogato.progress.v1')]))
    .toEqual([null, null]);
  await resultModal(page).getByRole('button', { name: 'voltar', exact: true }).click();
  await expect(fab(page)).toBeDisabled();
  expect(await used(page)).toBe(1);
});

test('unsaved victory remains accessible on start and retries for the original day without another attempt', async ({ page }) => {
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    window.failCompletion = true;
    Storage.prototype.setItem = function(key, value) {
      if (window.failCompletion && key === 'memogato.daily.v1') throw new Error('storage unavailable');
      return set.call(this, key, value);
    };
  });
  await startFlash(page);
  await win(page);
  await expect(resultModal(page).locator('.eco-result-warning')).toContainText('esta vitória poderá ser perdida');
  await resultModal(page).getByRole('button', { name: 'voltar', exact: true }).click();
  await expect(fab(page)).toBeDisabled();
  await page.clock.setSystemTime(new Date(2026, 11, 27, 10));
  await page.locator('.sequence-pending-saves').getByRole('button', { name: 'Salvar novamente', exact: true }).click();
  await page.evaluate(() => { window.failCompletion = false; });
  await resultModal(page).getByRole('button', { name: 'Salvar novamente', exact: true }).click();
  const completions = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).completions, DAILY_KEY);
  expect(completions['2026-12-26']).toEqual({ challengeId: 'flash', ruleVersion: 1 });
  expect(completions['2026-12-27']).toBeUndefined();
  expect(await used(page)).toBe(1);
  await expect(resultModal(page).locator('.eco-result-warning')).toHaveCount(0);
});

test('FLA-AC-17: reload restores attempts and victory without resuming a board', async ({ page }) => {
  await startFlash(page);
  expect(await used(page)).toBe(1);
  await page.reload();
  await expect(fab(page)).toBeEnabled();
  await expect(page.locator('.flash-target')).toHaveCount(0);
  expect(await used(page)).toBe(1);
  await fab(page).click();
  await page.locator('.modal-challenge-instructions').getByRole('button', { name: 'Começar', exact: true }).click();
  await expect(page.locator('.challenge-status [data-metric="attempts"]')).toHaveText('tentativas: 2/3');
  await win(page);
  await page.reload();
  await expect(fab(page)).toBeDisabled();
  await expect(page.locator('.flash-target')).toHaveCount(0);
  expect(await used(page)).toBe(2);
});

test('waiting for an hour in the response phase has no timeout or extra consumption', async ({ page }) => {
  await startFlash(page);
  const positions = await presentation(page, 4);
  await page.clock.fastForward(3600000);
  await expect(page.locator('.flash-phase')).toHaveText('sua vez!');
  await expect(resultModal(page)).toBeHidden();
  expect(await used(page)).toBe(1);
  await respond(page, positions);
  await expect(page.locator('.flash-phase')).toHaveText('Etapa concluída. Prepare-se para a próxima.');
});

for (const { id, name, count } of [
  { id: 'eco', name: 'eco', count: 18 },
  { id: 'darkness', name: 'escuridão', count: 12 },
  { id: 'sequence', name: 'ordem', count: 18 },
  { id: 'triplet', name: 'trinca', count: 18 }
]) {
  test(`FLA-AC-21: flash followed by ${id} preserves gameplay, completion and normal progress`, async ({ page }) => {
    await startFlash(page, { path: '/index.html?dev=1&challenge=flash' });
    const progress = () => page.evaluate(() => ['memogato.rankings', 'memogato.progress.v1'].map(key => localStorage.getItem(key)));
    const before = await progress();
    await page.locator('.game-controls').getByRole('button', { name: 'desistir', exact: true }).click();
    await expect(page.locator('body')).not.toHaveClass(/theme-flash/);
    await page.locator('.modal-start').getByRole('button', { name: `desafio ${name}`, exact: true }).click();
    await page.locator('.modal-challenge-instructions').getByRole('button', { name: 'Começar', exact: true }).click();
    const cards = page.locator('.memory-card');
    await expect(cards).toHaveCount(count);
    await expect(page.locator('.flash-target')).toHaveCount(0);
    await expect(page.locator('.flash-metrics')).toHaveCount(0);
    const identities = await cardIdentities(page);
    await page.clock.runFor(10000);
    expect(await cardIdentities(page)).toEqual(identities);
    const targets = id === 'sequence'
      ? await page.locator('.sequence-target').evaluateAll(items => items.map(item => item.dataset.pairId)) : [];
    const order = [...targets, ...new Set(identities.filter(identity => !targets.includes(identity)))];
    for (const identity of order) {
      for (const [index, value] of identities.entries()) {
        if (value === identity) await cards.nth(index).dispatchEvent('click');
      }
      await page.clock.runFor(1600);
    }
    await expect(resultModal(page)).toBeVisible();
    const completions = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).completions, DAILY_KEY);
    expect(completions['2026-12-26']).toEqual({ challengeId: id, ruleVersion: 1 });
    expect(await progress()).toEqual(before);
    await expect(page.locator('body')).not.toHaveClass(/theme-flash/);
  });
}

test('the built web distribution plays flash without script or asset errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400 && ['script', 'stylesheet', 'image', 'font'].includes(response.request().resourceType())) {
      errors.push(`${response.status()} ${response.url()}`);
    }
  });
  await startFlash(page, { path: '/www/index.html?challenge=flash' });
  await win(page);
  await page.evaluate(() => document.fonts.ready);
  await expect(resultModal(page).locator('.flash-summary')).toContainText('3 de 3');
  expect(errors).toEqual([]);
});

for (const locale of ['pt-BR', 'en']) {
  for (const viewport of [{ width: 360, height: 640 }, { width: 375, height: 667 }, { width: 667, height: 375 }]) {
    for (const scale of [100, 200]) {
      test.describe(`flash ${locale} ${viewport.width}x${viewport.height} text ${scale}%`, () => {
        test.use({ locale, viewport, reducedMotion: 'reduce' });
        test('third-attempt HUD, targets, controls and result remain legible without overlap', async ({ page }, testInfo) => {
          await page.addInitScript(({ key }) => {
            localStorage.setItem(key, JSON.stringify({ version: 1, attempts: {
              '2026-12-26': { challengeId: 'flash', used: 2 }
            } }));
          }, { key: ATTEMPTS_KEY });
          await startFlash(page, { locale, scale });
          await expect(page.locator('.flash-last-attempt')).toBeVisible();
          expect(await page.locator('.challenge-status [data-metric="attempts"]').evaluate(element => parseFloat(getComputedStyle(element).fontSize)))
            .toBeGreaterThanOrEqual(16 * scale / 100);
          const boxes = await page.locator('.flash-target').evaluateAll(elements => elements.map(element => {
            const { x, y, width, height } = element.getBoundingClientRect();
            return { x, y, width, height };
          }));
          for (const [index, box] of boxes.entries()) {
            expect(box.width).toBeGreaterThanOrEqual(44);
            expect(box.height).toBeGreaterThanOrEqual(44);
            for (const other of boxes.slice(index + 1)) {
              expect(box.x + box.width <= other.x || other.x + other.width <= box.x
                || box.y + box.height <= other.y || other.y + other.height <= box.y).toBe(true);
            }
          }
          const board = await page.locator('.flash-targets').boundingBox();
          const controls = await page.locator('.game-controls').boundingBox();
          expect(board.y + board.height).toBeLessThanOrEqual(controls.y + 1);
          expect(board.y).toBeGreaterThanOrEqual(0);
          expect(board.y + board.height).toBeLessThanOrEqual(viewport.height);
          expect(await page.locator('.challenge-status').evaluate(element => getComputedStyle(element).backgroundColor))
            .toBe('rgb(255, 255, 255)');
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
          await page.screenshot({ path: testInfo.outputPath('flash-playing.png'), fullPage: true });
          await failStage(page, 4);
          const result = resultModal(page);
          await expect(result.locator('.flash-summary')).toBeVisible();
          await expect(result.locator('.modal-title')).toBeInViewport({ ratio: 1 });
          await expect(result.getByRole('button', { name: locale === 'en' ? 'Try again' : 'Tentar novamente', exact: true })).toBeHidden();
          expect(await result.locator('.modal-panel').evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
          await page.screenshot({ path: testInfo.outputPath('flash-result.png'), fullPage: true });
        });
      });
    }
  }
}
