import { test, expect } from '@playwright/test';

async function openView(page) {
  await page.goto('/tests/ui/fixtures/board.html');
  await page.evaluate(async () => {
    const base = document.createElement('base');
    base.href = '/';
    document.head.append(base);
    const { createFlashTargetsView } = await import('/src/ui/flash-targets-view.js');
    const { createFlashSession } = await import('/src/challenges/flash-session.js');
    const { CHALLENGES } = await import('/src/challenges/definitions.js');
    const element = document.createElement('section');
    document.body.replaceChildren(element);
    window.selections = [];
    window.state = createFlashSession({ config: CHALLENGES.flash, random: () => 0 }).snapshot();
    window.view = createFlashTargetsView({ element, t: key => key, onSelect: key => window.selections.push(key) });
    window.prepared = window.view.prepare(window.state.targets);
  });
}

async function mount(page, phase = 'awaiting-input') {
  await page.evaluate(phase => {
    window.view.mount(window.prepared);
    window.view.render({ ...window.state, phase });
  }, phase);
}

test('prepare preloads only five front images and publishes fixed star positions on mount', async ({ page }) => {
  await openView(page);
  await expect(page.locator('.flash-target')).toHaveCount(0);
  await page.evaluate(() => window.prepared.preload());
  await mount(page);
  await expect(page.locator('.flash-target')).toHaveCount(5);
  await expect(page.locator('.flash-target img')).toHaveCount(5);
  await expect(page.locator('.back-face')).toHaveCount(0);
  expect(await page.locator('.flash-target').evaluateAll(elements => elements.map(element => element.dataset.position)))
    .toEqual(['center', 'top-left', 'top-right', 'bottom-left', 'bottom-right']);
  await page.evaluate(() => window.view.render({ ...window.state, phase: 'presenting', highlightedKey: 'target-0' }));
  await expect(page.locator('.flash-target.is-highlighted')).toHaveCount(1);
  await expect(page.getByRole('status')).toHaveText('flash.phase.presenting');
  await page.evaluate(() => window.view.render({ ...window.state, phase: 'awaiting-input', highlightedKey: null }));
  await expect(page.locator('.flash-target.is-highlighted')).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveText('flash.phase.awaiting-input');
});

test('native keyboard activation counts once, ignores key repeat and accepts rapid clicks', async ({ page }) => {
  await openView(page);
  await mount(page);
  const target = page.locator('.flash-target').first();
  await target.focus();
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await target.press(' ');
  await target.dblclick();
  expect(await page.evaluate(() => window.selections)).toEqual(Array(4).fill('target-0'));
  await page.evaluate(() => window.view.render({ ...window.state, phase: 'presenting' }));
  await target.dispatchEvent('click');
  expect(await page.evaluate(() => window.selections.length)).toBe(4);
});

test('clear and dispose remove highlights and detach delegated input', async ({ page }) => {
  await openView(page);
  await mount(page);
  await page.evaluate(() => {
    window.retained = document.querySelector('.flash-target');
    window.view.clear();
  });
  await expect(page.locator('.flash-target')).toHaveCount(0);
  await mount(page);
  await page.evaluate(() => {
    window.view.dispose();
    document.querySelector('section').append(window.retained);
    window.retained.click();
  });
  expect(await page.evaluate(() => window.selections)).toEqual([]);
});

test('failed front preload rejects before any targets are mounted', async ({ page }) => {
  await page.route('**/img/*.jpeg', route => route.abort());
  await openView(page);
  const failed = await page.evaluate(() => window.prepared.preload().then(() => false, () => true));
  expect(failed).toBe(true);
  await expect(page.locator('.flash-target')).toHaveCount(0);
});
