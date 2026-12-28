import { test, expect } from '@playwright/test';
import { pairGroups, cardIdentities } from './pairs.js';

const startModal = page => page.locator('.modal-overlay.modal-start');
const fab = page => startModal(page).locator('.challenge-fab');
const cards = page => page.locator('.memory-card');
const board = page => page.locator('.memory-game');
const controls = page => page.locator('.game-controls');
const confirmation = page => page.locator('.modal-confirm');
const confirmAction = (page, label) => confirmation(page).getByRole('button', { name: label, exact: true });
const resultModal = page => page.locator('.modal-overlay.modal-eco-result');

async function startEscuridao(page) {
  await page.goto('/index.html?challenge=darkness');
  await expect(fab(page)).toBeVisible();
  await fab(page).click();
  await page.locator('.modal-challenge-instructions').getByRole('button', { name: 'começar', exact: true }).click();
  await expect(cards(page)).toHaveCount(12);
  await expect(controls(page)).toBeVisible();
}

async function finishEscuridao(page, groups) {
  for (const [first, second] of groups) {
    await cards(page).nth(first).dispatchEvent('click');
    await cards(page).nth(second).dispatchEvent('click');
    await page.clock.runFor(1600);
  }
  await expect(resultModal(page)).toBeVisible();
}

test('FAB shows the challenge of the day per agenda/override', async ({ page }) => {
  await page.goto('/index.html?challenge=darkness');
  await expect(fab(page)).toBeVisible();
  await expect(fab(page)).toHaveAccessibleName('desafio escuridão');
});

test('confirming instructions starts darkness with 12 black cards on a resolved complete grid', async ({ page }) => {
  await startEscuridao(page);
  await expect(startModal(page)).toBeHidden();
  const grid = await board(page).evaluate(async el => {
    const { resolveGridLayout } = await import('/src/shared/grid-layout.js');
    const expected = resolveGridLayout({
      cardCount: el.querySelectorAll('.memory-card').length,
      width: el.clientWidth,
      height: el.clientHeight
    });
    return {
      cols: Number(el.style.getPropertyValue('--grid-cols')),
      rows: Number(el.style.getPropertyValue('--grid-rows')),
      expected
    };
  });
  expect(grid.cols).toBe(grid.expected.columns);
  expect(grid.rows).toBe(grid.expected.rows);
  const groups = await pairGroups(page);
  expect(groups).toHaveLength(6);
  for (const group of groups) expect(group).toHaveLength(2);
  const identities = await cardIdentities(page);
  expect(identities.every(id => id.startsWith('memogato-black-'))).toBe(true);
});

test('DARK-AC-02: darkness mismatch observes 1500ms and closes without swapping positions', async ({ page }) => {
  await page.clock.install();
  await startEscuridao(page);
  const groups = await pairGroups(page);
  const [first] = groups[0];
  const other = groups[1][0];
  const before = await cardIdentities(page);
  const classes = () => page.locator('.memory-card').evaluateAll(els => els.map(el => el.className));

  await cards(page).nth(first).dispatchEvent('click');
  await cards(page).nth(other).dispatchEvent('click');

  await page.clock.runFor(1400);
  expect((await classes())[first]).toContain('flip');
  expect((await classes())[other]).toContain('flip');
  expect(await cardIdentities(page)).toEqual(before);

  const third = groups[2][0];
  await cards(page).nth(third).dispatchEvent('click');
  expect((await classes())[third]).not.toContain('flip');

  await page.clock.runFor(100);
  expect((await classes()).every(c => !c.includes('flip'))).toBe(true);
  expect(await cardIdentities(page)).toEqual(before);

  await cards(page).nth(third).dispatchEvent('click');
  expect((await classes())[third]).toContain('flip');
});

test('dark theme covers the game background and is removed on return', async ({ page }) => {
  await startEscuridao(page);
  await expect(page.locator('body')).toHaveClass(/theme-darkness/);
  const backs = await page.locator('.memory-card .back-face').evaluateAll(imgs => imgs.map(img => img.getAttribute('src')));
  expect(backs.every(src => src.endsWith('memogato-back-black.jpeg'))).toBe(true);
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundImage);
  expect(bg).toContain('memogato-snip-black.jpeg');

  await controls(page).getByRole('button', { name: 'desistir' }).click();
  await confirmAction(page, 'desistir').click();
  await expect(startModal(page)).toBeVisible();
  await expect(page.locator('body')).not.toHaveClass(/theme-darkness/);
  await expect(fab(page)).toBeVisible();
});

test('restart keeps theme and initial board and zeroes metrics', async ({ page }) => {
  await page.clock.install();
  await startEscuridao(page);
  const initial = await cardIdentities(page);
  await cards(page).first().dispatchEvent('click');
  await controls(page).getByRole('button', { name: 'reiniciar' }).click();
  await confirmAction(page, 'reiniciar').click();
  await expect(cards(page)).toHaveCount(12);
  await expect(page.locator('.memory-card.flip')).toHaveCount(0);
  expect(await cardIdentities(page)).toEqual(initial);
  await expect(page.locator('body')).toHaveClass(/theme-darkness/);
});

test('win writes challengeId darkness, shows summary and restores the light theme', async ({ page }) => {
  await page.clock.install();
  await startEscuridao(page);
  await finishEscuridao(page, await pairGroups(page));

  const body = await resultModal(page).locator('.modal-body').textContent();
  expect(body).toContain('movimentos');
  expect(body).toMatch(/\d{2}:\d{2}/);

  await resultModal(page).getByRole('button', { name: 'voltar' }).click();
  await expect(startModal(page)).toBeVisible();
  await expect(fab(page)).toBeHidden();
  await expect(fab(page)).toHaveText('');
  await expect(page.locator('body')).not.toHaveClass(/theme-darkness/);
  await expect(startModal(page).getByRole('button', { name: 'começar', exact: true })).toBeFocused();

  const daily = await page.evaluate(() => {
    const d = new Date();
    const key = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
    return { key, raw: JSON.parse(localStorage.getItem('memogato.daily.v1')) };
  });
  expect(daily.raw).toEqual({ version: 1, completions: { [daily.key]: { challengeId: 'darkness', ruleVersion: 1 } } });
  expect(await page.evaluate(() => [
    localStorage.getItem('memogato.rankings'),
    localStorage.getItem('memogato.progress.v1')
  ])).toEqual([null, null]);
});

test('clear-daily=1 clears the day completion for tests', async ({ page }) => {
  await page.addInitScript(`(() => {
    const d = new Date();
    const key = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
    localStorage.setItem('memogato.daily.v1', JSON.stringify({ version: 1, completions: { [key]: { challengeId: 'eco', ruleVersion: 1 } } }));
  })()`);
  await page.goto('/index.html?challenge=darkness');
  await expect(fab(page)).toBeHidden();
  await page.goto('/index.html?challenge=darkness&clear-daily=1');
  await expect(fab(page)).toBeVisible();
});

test('image failure on preload returns to start without theme and without blocking the day', async ({ page }) => {
  await page.route('**/img/memogato-back-black.jpeg', route => route.abort());
  await page.goto('/index.html?challenge=darkness');
  await fab(page).click();
    await page.locator('.modal-challenge-instructions').getByRole('button', { name: 'começar', exact: true }).click();
  await expect(startModal(page)).toBeVisible();
  await expect(cards(page)).toHaveCount(0);
  await expect(page.locator('body')).not.toHaveClass(/theme-darkness/);
  await expect(startModal(page).locator('.challenge-notice')).toBeVisible();
  await expect(fab(page)).toBeVisible();
});

test('dev=1 shows five challenges and allows playing without waiting 24h', async ({ page }) => {
  await page.clock.install();
  await page.goto('/index.html?dev=1');
  const mainFab = startModal(page).locator('.challenge-fab:not(.challenge-fab--alt)');
  const altFab = startModal(page).locator('.challenge-fab--alt');
  await expect(mainFab).toBeEnabled();
  await expect(altFab).toHaveCount(4);
  for (const button of await altFab.all()) await expect(button).toBeEnabled();
  await expect(startModal(page).locator('.challenge-fab')).toHaveCount(5);
  for (const name of ['desafio eco', 'desafio escuridão', 'desafio flash', 'desafio sequência', 'desafio trinca']) {
    await expect(startModal(page).getByRole('button', { name, exact: true })).toBeVisible();
  }

  await startModal(page).getByRole('button', { name: 'desafio escuridão' }).click();
  await page.locator('.modal-challenge-instructions').getByRole('button', { name: 'começar', exact: true }).click();
  await expect(cards(page)).toHaveCount(12);
  await finishEscuridao(page, await pairGroups(page));
  await resultModal(page).getByRole('button', { name: 'voltar' }).click();
  await expect(mainFab).toBeEnabled();
  for (const button of await altFab.all()) await expect(button).toBeEnabled();
});

test('DARK-AC-10: face-down card is localizable with no exposed identity', async ({ page }) => {
  await startEscuridao(page);
  const alts = await page.locator('.memory-card .front-face').evaluateAll(imgs => imgs.map(img => img.getAttribute('alt')));
  expect(alts.every(alt => alt === '')).toBe(true);
  const box = await cards(page).first().boundingBox();
  expect(box.width).toBeGreaterThan(20);
  const shadow = await cards(page).first().evaluate(el => getComputedStyle(el).boxShadow);
  expect(shadow).not.toBe('none');
});

for (const viewport of [{ width: 360, height: 640 }, { width: 375, height: 667 }, { width: 667, height: 375 }]) {
  test(`DARK-AC-18: legible cards and controls without overlap at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await startEscuridao(page);
    const group = await controls(page).boundingBox();
    for (const box of await cards(page).evaluateAll(els => els.map(el => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return { x, y, width, height };
    }))) {
      expect(box.width).toBeGreaterThan(20);
      expect(group.x < box.x + box.width && group.x + group.width > box.x
        && group.y < box.y + box.height && group.y + group.height > box.y).toBe(false);
    }
  });
}
