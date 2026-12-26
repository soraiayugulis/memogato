import { test, expect } from '@playwright/test';

const ATTEMPTS_KEY = 'memogato.daily-attempts.v1';
const DAILY_KEY = 'memogato.daily.v1';
const resultModal = page => page.locator('.modal-eco-result');
const fab = page => page.locator('.modal-start .challenge-fab:not(.challenge-fab--alt)');

async function startFlash(page, { locale = 'pt-BR', scale = 100 } = {}) {
  const time = new Date(2026, 11, 26, 10);
  await page.clock.install({ time });
  await page.clock.pauseAt(time);
  await page.goto('/index.html?challenge=flash');
  await page.addStyleTag({ content: `html { font-size: ${scale}%; }` });
  await fab(page).click();
  const instructions = page.locator('.modal-challenge-instructions');
  await expect(instructions).toContainText(locale === 'en' ? 'switching apps/tabs' : 'trocar de app/aba');
  await instructions.getByRole('button', { name: locale === 'en' ? 'Start' : 'Começar', exact: true }).click();
  await expect(page.locator('.flash-target')).toHaveCount(5);
}

async function presentation(page, length) {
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

test('HUD separates daily attempt, stage and accepted steps without counting early input', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await startFlash(page, { scale: 200 });
  await expect(page.locator('.flash-attempt')).toHaveText('Tentativa 1 de 3');
  await expect(page.locator('.flash-stage')).toHaveText('Etapa 1 de 3');
  await expect(page.locator('.flash-progress')).toHaveText('Passos: 0 de 4');
  const initialBounds = await page.locator('.flash-targets').boundingBox();
  await page.locator('.flash-target').first().dispatchEvent('click');
  await expect(page.locator('.flash-progress')).toHaveText('Passos: 0 de 4');
  const positions = await presentation(page, 4);
  await respond(page, positions.slice(0, 1));
  await expect(page.locator('.flash-progress')).toHaveText('Passos: 1 de 4');
  await page.clock.runFor(100);
  await respond(page, positions.slice(1));
  expect(await page.locator('.flash-targets').boundingBox()).toEqual(initialBounds);
  await page.clock.runFor(900);
  await expect(page.locator('.flash-stage')).toHaveText('Etapa 2 de 3');
  await expect(page.locator('.flash-progress')).toHaveText('Passos: 0 de 6');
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
  await expect(page.locator('.flash-progress')).toHaveText('Passos: 1 de 4');
  await page.clock.runFor(100);
  await page.locator(`.flash-target[data-position="${positions[1]}"]`).focus();
  await page.evaluate(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {
    key: 'Enter', repeat: true, bubbles: true, cancelable: true
  })));
  await expect(page.locator('.flash-progress')).toHaveText('Passos: 1 de 4');
  await page.keyboard.press('Enter');
  await expect(page.locator('.flash-progress')).toHaveText('Passos: 2 de 4');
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
  await expect(page.locator('.flash-attempt')).toHaveText('Tentativa 2 de 3');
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
  await expect(page.locator('.flash-attempt')).toHaveText('Tentativa 3 de 3');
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
          expect(await page.locator('.flash-attempt').evaluate(element => parseFloat(getComputedStyle(element).fontSize)))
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
          expect(await page.locator('.flash-metrics').evaluate(element => getComputedStyle(element).backgroundColor))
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
