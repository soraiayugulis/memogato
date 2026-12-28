import { test, expect } from '@playwright/test';
import { measureGridLayout, expectResolvedGrid } from './grid-layout-metrics.js';
import { pairGroups } from './pairs.js';

const LEVEL_BUTTON = { easy: 'fácil!', medium: 'médio!', hard: 'difícil!' };
const LEVEL_CARDS = { easy: 12, medium: 18, hard: 24 };
const CHALLENGE_CARDS = { eco: 18, darkness: 12, triplet: 18, sequence: 18 };

const VIEWPORTS = [
  { width: 360, height: 640 },
  { width: 375, height: 667 },
  { width: 667, height: 375 }
];

async function startLevel(page, level) {
  await page.goto('/index.html');
  await page.locator('.modal-start').getByRole('button', { name: 'começar' }).click();
  await page.locator('.modal-level').getByRole('button', { name: LEVEL_BUTTON[level] }).click();
  await expect(page.locator('.memory-card')).toHaveCount(LEVEL_CARDS[level]);
}

async function startChallenge(page, challenge) {
  await page.goto(`/index.html?challenge=${challenge}`);
  await page.locator('.challenge-fab').click();
  await page.locator('.modal-challenge-instructions').getByRole('button', { name: 'começar', exact: true }).click();
  await expect(page.locator('.memory-card')).toHaveCount(CHALLENGE_CARDS[challenge]);
}

test.describe('dynamic card grid acceptance', () => {
  for (const viewport of VIEWPORTS) {
    for (const level of Object.keys(LEVEL_CARDS)) {
      test(`normal ${level} at ${viewport.width}x${viewport.height}: resolved complete square grid, no scroll`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await startLevel(page, level);
        expectResolvedGrid(await measureGridLayout(page));
      });
    }
    for (const challenge of Object.keys(CHALLENGE_CARDS)) {
      test(`${challenge} at ${viewport.width}x${viewport.height}: resolved complete square grid, no scroll`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await startChallenge(page, challenge);
        expectResolvedGrid(await measureGridLayout(page));
      });
    }
  }

  for (const level of Object.keys(LEVEL_CARDS)) {
    test(`normal ${level} at 1440x900 desktop: resolved complete square grid, no scroll`, async ({ page }) => {
      await startLevel(page, level);
      expectResolvedGrid(await measureGridLayout(page));
    });
  }

  // F11: same guarantees under 200% font scale and reduced motion.
  for (const challenge of ['eco', 'sequence']) {
    test(`${challenge} at 375x667 text 200% reduce: resolved complete square grid, no scroll`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width: 375, height: 667 });
      await startChallenge(page, challenge);
      await page.addStyleTag({ content: 'html { font-size: 200%; }' });
      await page.waitForTimeout(100);
      expectResolvedGrid(await measureGridLayout(page));
    });
  }

  // F6: resize preserves DOM order, identity, focus and card states.
  test('resize preserves order, identities, flip state and focus', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await startChallenge(page, 'sequence');
    // Manual state avoids game animations while still exercising state/identity preservation.
    await page.locator('.memory-card').first().evaluate(el => el.classList.add('flip'));
    await page.locator('.memory-card').nth(1).focus();
    await expect.poll(() => page.evaluate(() =>
      [...document.querySelectorAll('.memory-card')].every(el =>
        el.getAnimations().every(animation => animation.playState === 'finished'))
    )).toBe(true);
    const before = await page.locator('.memory-card').evaluateAll(elements => elements.map(el => ({
      html: el.innerHTML,
      classes: el.className
    })));
    await page.setViewportSize({ width: 667, height: 375 });
    // Relayout applies on the next frame — poll until the published layout converges.
    await expect.poll(async () => {
      const layout = await measureGridLayout(page);
      return Number(layout.published.cols) === layout.expected.columns
        && Math.abs(parseFloat(layout.published.cardSize) - layout.expected.cardSize) < 0.01;
    }).toBe(true);
    const after = await page.locator('.memory-card').evaluateAll(elements => elements.map(el => ({
      html: el.innerHTML,
      classes: el.className
    })));
    expect(after).toEqual(before);
    await expect(page.locator('.memory-card:focus')).toHaveCount(1);
    expectResolvedGrid(await measureGridLayout(page));
  });

  // F8: below the supported floor the minimum becomes a goal — best available composition, still no scroll.
  for (const [level, viewport] of [['hard', { width: 320, height: 400 }], ['medium', { width: 300, height: 280 }]]) {
    test(`normal ${level} at ${viewport.width}x${viewport.height} below floor: best available composition, no scroll`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await startLevel(page, level);
      expectResolvedGrid(await measureGridLayout(page), { belowFloor: true });
    });
  }

  // F10: the flash board is excluded from the resolver.
  test('flash board publishes no resolved layout variables', async ({ page }) => {
    await page.goto('/index.html?challenge=flash');
    await page.locator('.challenge-fab').click();
    await page.locator('.modal-challenge-instructions').getByRole('button', { name: 'começar', exact: true }).click();
    await expect(page.locator('.flash-target')).not.toHaveCount(0);
    const vars = await page.locator('.memory-game.flash-board').evaluate(el => ({
      cols: el.style.getPropertyValue('--grid-cols'),
      rows: el.style.getPropertyValue('--grid-rows'),
      cardSize: el.style.getPropertyValue('--card-size'),
      columnGap: el.style.getPropertyValue('--column-gap'),
      rowGap: el.style.getPropertyValue('--row-gap')
    }));
    expect(vars).toEqual({ cols: '', rows: '', cardSize: '', columnGap: '', rowGap: '' });
  });
});
