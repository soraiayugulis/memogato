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
const classes = page => page.locator('.memory-card').evaluateAll(els => els.map(el => el.className));

async function openTripletInstructions(page) {
  await page.goto('/index.html?challenge=triplet');
  await expect(fab(page)).toBeVisible();
  await fab(page).click();
}

async function startTriplet(page) {
  await openTripletInstructions(page);
  await page.locator('.modal-challenge-instructions').getByRole('button', { name: 'começar', exact: true }).click();
  await expect(cards(page)).toHaveCount(18);
  await expect(controls(page)).toBeVisible();
}

async function finishTriplet(page, groups) {
  for (const [a, b, c] of groups) {
    await cards(page).nth(a).dispatchEvent('click');
    await cards(page).nth(b).dispatchEvent('click');
    await cards(page).nth(c).dispatchEvent('click');
    await page.clock.runFor(1600);
  }
  await expect(resultModal(page)).toBeVisible();
}

test('FAB shows triplet as the challenge of the day via override', async ({ page }) => {
  await page.goto('/index.html?challenge=triplet');
  await expect(fab(page)).toBeVisible();
  await expect(fab(page)).toHaveAccessibleName('desafio trinca');
});

test('triplet instructions show both topics and cancelling does not start a round', async ({ page }) => {
  await openTripletInstructions(page);
  const instructions = page.locator('.modal-challenge-instructions');
  await expect(instructions).toBeVisible();
  await expect(instructions.locator('.modal-body > p')).toHaveText('dois é bom, mas três é ainda mais!');
  await instructions.getByRole('button', { name: 'voltar', exact: true }).click();
  await expect(startModal(page)).toBeVisible();
  await expect(cards(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
});

test('confirming instructions starts triplet with 18 cards on a resolved complete grid and 6 groups', async ({ page }) => {
  await startTriplet(page);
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
  for (const group of groups) expect(group).toHaveLength(3);
});

test('second selection does not evaluate: a,b stays open until the third card', async ({ page }) => {
  await page.clock.install();
  await startTriplet(page);
  const groups = await pairGroups(page);
  const [a, b] = [groups[0][0], groups[1][0]];

  await cards(page).nth(a).dispatchEvent('click');
  await cards(page).nth(b).dispatchEvent('click');
  await page.clock.runFor(100);
  const open = await classes(page);
  expect(open[a]).toContain('flip');
  expect(open[b]).toContain('flip');

  const third = groups[2][0];
  await cards(page).nth(third).dispatchEvent('click');
  expect((await classes(page))[third]).toContain('flip');

  await page.clock.runFor(1600);
  const closed = await classes(page);
  for (const index of [a, b, third]) expect(closed[index]).not.toContain('flip');
});

test('TRI-AC: matching triplet keeps all three open; a,a,b closes all three', async ({ page }) => {
  await page.clock.install();
  await startTriplet(page);
  const groups = await pairGroups(page);

  // acerto: a,a,a permanecem abertas
  for (const index of groups[0]) await cards(page).nth(index).dispatchEvent('click');
  let snapshot = await classes(page);
  for (const index of groups[0]) expect(snapshot[index]).toContain('flip');

  // error: a,a,b closes all three after observation
  const [a, b, other] = [groups[1][0], groups[1][1], groups[2][0]];
  await cards(page).nth(a).dispatchEvent('click');
  await cards(page).nth(b).dispatchEvent('click');
  await cards(page).nth(other).dispatchEvent('click');
  await page.clock.runFor(1600);
  snapshot = await classes(page);
  for (const index of [a, b, other]) expect(snapshot[index]).not.toContain('flip');
  for (const index of groups[0]) expect(snapshot[index]).toContain('flip');
});

test('restart reshuffles positions, keeps composition and zeroes progress', async ({ page }) => {
  await page.clock.install();
  await startTriplet(page);
  const initial = await cardIdentities(page);
  await cards(page).first().dispatchEvent('click');
  await controls(page).getByRole('button', { name: 'reiniciar' }).click();
  await confirmAction(page, 'reiniciar').click();

  await expect(cards(page)).toHaveCount(18);
  await expect(page.locator('.memory-card.flip')).toHaveCount(0);
  const restarted = await cardIdentities(page);
  expect(restarted).not.toEqual(initial);
  expect([...restarted].sort()).toEqual([...initial].sort());
});

test('giving up keeps the day available', async ({ page }) => {
  await startTriplet(page);
  await controls(page).getByRole('button', { name: 'desistir' }).click();
  await confirmAction(page, 'desistir').click();
  await expect(startModal(page)).toBeVisible();
  await expect(fab(page)).toBeVisible();
  await expect(fab(page)).toHaveAccessibleName('desafio trinca');
});

test('win writes challengeId triplet, shows summary and hides the entry', async ({ page }) => {
  await page.clock.install();
  await startTriplet(page);
  await finishTriplet(page, await pairGroups(page));

  const body = await resultModal(page).locator('.modal-body').textContent();
  expect(body).toContain('movimentos');
  expect(body).toMatch(/\d{2}:\d{2}/);

  await resultModal(page).getByRole('button', { name: 'voltar' }).click();
  await expect(startModal(page)).toBeVisible();
  await expect(fab(page)).toBeHidden();
  await expect(fab(page)).toHaveText('');

  const daily = await page.evaluate(() => {
    const d = new Date();
    const key = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
    return { key, raw: JSON.parse(localStorage.getItem('memogato.daily.v1')) };
  });
  expect(daily.raw).toEqual({ version: 1, completions: { [daily.key]: { challengeId: 'triplet', ruleVersion: 1 } } });
  expect(await page.evaluate(() => [
    localStorage.getItem('memogato.rankings'),
    localStorage.getItem('memogato.progress.v1'),
    localStorage.getItem('memogato.daily-attempts.v1')
  ])).toEqual([null, null, null]);
});

test('clear-daily=1 clears the day completion for tests', async ({ page }) => {
  await page.addInitScript(`(() => {
    const d = new Date();
    const key = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
    localStorage.setItem('memogato.daily.v1', JSON.stringify({ version: 1, completions: { [key]: { challengeId: 'triplet', ruleVersion: 1 } } }));
  })()`);
  await page.goto('/index.html?challenge=triplet');
  await expect(fab(page)).toBeHidden();
  await page.goto('/index.html?challenge=triplet&clear-daily=1');
  await expect(fab(page)).toBeVisible();
});

test('dev=1 shows five challenges with four alternative buttons', async ({ page }) => {
  await page.goto('/index.html?dev=1');
  const altFab = startModal(page).locator('.challenge-fab--alt');
  await expect(altFab).toHaveCount(4);
  for (const button of await altFab.all()) await expect(button).toBeEnabled();
  await expect(startModal(page).locator('.challenge-fab')).toHaveCount(5);
  for (const name of ['desafio eco', 'desafio escuridão', 'desafio flash', 'desafio sequência', 'desafio trinca']) {
    await expect(startModal(page).getByRole('button', { name, exact: true })).toBeVisible();
  }
});

test('no sequence HUD or residual theme during triplet', async ({ page }) => {
  await startTriplet(page);
  await expect(page.locator('.sequence-hud')).toBeHidden();
  await expect(page.locator('body')).not.toHaveClass(/theme-sequence/);
  await expect(page.locator('body')).not.toHaveClass(/theme-darkness/);
});

for (const viewport of [{ width: 360, height: 640 }, { width: 375, height: 667 }, { width: 667, height: 375 }]) {
  test(`legible cards and controls without overlap at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await startTriplet(page);
    const group = await controls(page).boundingBox();
    for (const box of await cards(page).evaluateAll(els => els.map(el => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return { x, y, width, height };
    }))) {
      expect(group.x < box.x + box.width && group.x + group.width > box.x
        && group.y < box.y + box.height && group.y + group.height > box.y).toBe(false);
    }
  });
}
