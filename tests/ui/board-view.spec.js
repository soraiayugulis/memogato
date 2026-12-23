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
  await page.evaluate(() => window.__board.mount(window.__prepared, { rows: 3, columns: 4 }));
  await expect(board.locator('.memory-card')).toHaveCount(4);
  const cols = await board.evaluate(el => el.style.getPropertyValue('--grid-cols'));
  expect(cols).toBe('4');
});

test('click and keyboard dispatch the selected key through onSelect', async ({ page }) => {
  const board = await openFixture(page);
  await page.evaluate(cards => {
    window.mountBoard(cards);
    window.__board.mount(window.__prepared, { rows: 3, columns: 4 });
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
    window.__board.mount(window.__prepared, { rows: 3, columns: 4 });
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
    window.__board.mount(window.__prepared, { rows: 3, columns: 4 });
  }, deck());
  await page.evaluate(() => window.__board.clear());
  await expect(board.locator('.memory-card')).toHaveCount(0);

  await page.evaluate(cards => {
    const prepared = window.__board.prepare(cards);
    window.__board.mount(prepared, { rows: 3, columns: 4 });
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
    window.__board.mount(window.__prepared, { rows: 3, columns: 4 });
  }, deck());
  await expect.poll(() => page.evaluate(() => window.__preloadFailed)).toBe(true);
  const errors = await page.evaluate(() => window.__errors.length);
  expect(errors).toBeGreaterThan(0);
});
