import { test, expect } from '@playwright/test';

const FIXTURE = '/tests/ui/fixtures/board.html';

function deck(count = 4) {
  return Array.from({ length: count }, (_, index) => ({
    key: `card-${index}`,
    pairId: `memogato-black-${index % 2 ? 'a' : 'b'}`,
    imageId: `memogato-black-${index % 2 ? 'a' : 'b'}`
  }));
}

async function openFixture(page) {
  await page.goto(FIXTURE);
  return page.locator('.memory-game');
}

test('prepare keeps elements off-DOM until mount publishes them', async ({ page }) => {
  const board = await openFixture(page);
  await page.evaluate(cards => window.mountBoard(cards), deck());
  await expect(board.locator('.memory-card')).toHaveCount(0);
  await page.evaluate(() => window.__board.mount(window.__prepared));
  await expect(board.locator('.memory-card')).toHaveCount(4);
  const layout = await board.evaluate(el => ({
    cols: el.style.getPropertyValue('--grid-cols'),
    rows: el.style.getPropertyValue('--grid-rows'),
    cardSize: el.style.getPropertyValue('--card-size'),
    columnGap: el.style.getPropertyValue('--column-gap'),
    rowGap: el.style.getPropertyValue('--row-gap')
  }));
  expect(Number(layout.cols) * Number(layout.rows)).toBe(4);
  expect(4 % Number(layout.cols)).toBe(0);
  expect(parseFloat(layout.cardSize)).toBeGreaterThan(0);
  expect(parseFloat(layout.columnGap)).toBeGreaterThanOrEqual(4);
  expect(parseFloat(layout.rowGap)).toBeGreaterThanOrEqual(4);
});

test('click and keyboard dispatch the selected key through onSelect', async ({ page }) => {
  const board = await openFixture(page);
  await page.evaluate(cards => {
    window.mountBoard(cards);
    window.__board.mount(window.__prepared);
    window.__board.setKeyboardSelectable('card-1', true);
    window.__board.setKeyboardSelectable('card-2', true);
  }, deck());

  await board.locator('.memory-card').first().click();
  await board.locator('.memory-card').nth(1).press('Enter');
  await board.locator('.memory-card').nth(2).press(' ');

  const selected = await page.evaluate(() => window.__selected);
  expect(selected).toEqual(['card-0', 'card-1', 'card-2']);
});

test('reorder preserves element identity and flip/matched presentation', async ({ page }) => {
  const board = await openFixture(page);
  await page.evaluate(cards => {
    window.mountBoard(cards);
    window.__board.mount(window.__prepared);
    window.__board.setFlipped('card-0');
    window.__board.markMatched(['card-2']);
    window.__matchedDuring = window.__board.getElement('card-2').classList.contains('matched');
  }, deck());

  const before = await page.evaluate(() =>
    [...document.querySelectorAll('.memory-card')]
  );
  await page.evaluate(() => window.__board.reorder(['card-3', 'card-2', 'card-1', 'card-0']));
  const after = await page.evaluate(() => [...document.querySelectorAll('.memory-card')]);
  expect(after[3]).toBe(before[0]);

  expect(await page.evaluate(() => window.__matchedDuring)).toBe(true);
  await expect(board.locator('.memory-card').nth(2)).not.toHaveClass(/matched/);
  await expect(board.locator('.memory-card').nth(3)).toHaveClass(/flip/);
});

test('clear and dispose remove nodes, listeners and callbacks', async ({ page }) => {
  const board = await openFixture(page);
  await page.evaluate(cards => {
    window.mountBoard(cards);
    window.__board.mount(window.__prepared);
  }, deck());
  await page.evaluate(() => window.__board.clear());
  await expect(board.locator('.memory-card')).toHaveCount(0);

  await page.evaluate(cards => {
    const prepared = window.__board.prepare(cards);
    window.__board.mount(prepared);
    window.__board.dispose();
    document.querySelector('.memory-game').dispatchEvent(
      new MouseEvent('click', { bubbles: true })
    );
  }, deck());
  await expect(board.locator('.memory-card')).toHaveCount(0);
  const selected = await page.evaluate(() => window.__selected);
  expect(selected).toHaveLength(0);
});

test('image error and preload failure reach their owners', async ({ page }) => {
  await page.route('**/img/memogato-black-*.jpeg', route => route.abort());
  const board = await openFixture(page);
  await page.evaluate(cards => {
    window.mountBoard(cards);
    window.__prepared.preload().catch(() => { window.__preloadFailed = true; });
    window.__board.mount(window.__prepared);
  }, deck());
  await expect.poll(() => page.evaluate(() => window.__preloadFailed)).toBe(true);
  const errors = await page.evaluate(() => window.__errors.length);
  expect(errors).toBeGreaterThan(0);
});

test('suspended layout defers relayout; resume applies the latest measurement', async ({ page }) => {
  const board = await openFixture(page);
  await page.evaluate(cards => {
    window.mountBoard(cards);
    window.__board.mount(window.__prepared);
  }, deck(24));
  const vars = () => board.evaluate(el => ({
    cols: el.style.getPropertyValue('--grid-cols'),
    cardSize: el.style.getPropertyValue('--card-size')
  }));
  const initial = await vars();

  await page.evaluate(() => window.__board.setLayoutSuspended(true));
  await page.setViewportSize({ width: 800, height: 500 });
  await page.waitForTimeout(80);
  expect(await vars()).toEqual(initial);

  await page.evaluate(() => window.__board.setLayoutSuspended(false));
  const expected = await board.evaluate(async el => {
    const { resolveGridLayout } = await import('/src/shared/grid-layout.js');
    return resolveGridLayout({ cardCount: 24, width: el.clientWidth, height: el.clientHeight });
  });
  const updated = await vars();
  expect(Number(updated.cols)).toBe(expected.columns);
  expect(parseFloat(updated.cardSize)).toBeCloseTo(expected.cardSize, 4);
});

test('resume without pending change keeps the published layout', async ({ page }) => {
  const board = await openFixture(page);
  await page.evaluate(cards => {
    window.mountBoard(cards);
    window.__board.mount(window.__prepared);
  }, deck(24));
  const vars = () => board.evaluate(el => ({
    cols: el.style.getPropertyValue('--grid-cols'),
    cardSize: el.style.getPropertyValue('--card-size')
  }));
  const initial = await vars();
  await page.evaluate(() => window.__board.setLayoutSuspended(true));
  await page.evaluate(() => window.__board.setLayoutSuspended(false));
  expect(await vars()).toEqual(initial);
});
