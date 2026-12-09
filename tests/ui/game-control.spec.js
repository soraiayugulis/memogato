import { test, expect } from '@playwright/test';
import { pairGroups } from './pairs.js';

for (const [level, label, count] of [
  ['easy', 'fácil!', 12],
  ['medium', 'médio!', 18],
  ['hard', 'difícil!', 24]
]) {
  test(`GC-18: ${level} não expõe data-framework e registra partida completa`, async ({ page }) => {
    await page.goto('/index.html');
    await page.locator('.modal-start').getByRole('button', { name: 'começar', exact: true }).click();
    await page.locator('.modal-level').getByRole('button', { name: label, exact: true }).click();
    await expect(page.locator('.modal-level')).toBeHidden();
    const cards = page.locator('.memory-card');
    await expect(cards).toHaveCount(count);
    await expect(page.locator('[data-framework]')).toHaveCount(0);

    const groups = await pairGroups(page);
    expect(groups).toHaveLength(count / 2);
    for (const group of groups) {
      expect(group).toHaveLength(2);
      await cards.nth(group[0]).click();
      await cards.nth(group[1]).click();
    }
    await expect(page.locator('.modal-victory')).toBeVisible();
    const rankings = await page.evaluate(() => JSON.parse(localStorage.getItem('memogato.rankings')));
    expect(rankings[level]).toEqual([{
      date: expect.any(String),
      attempts: count / 2,
      durationMs: expect.any(Number)
    }]);
    expect(Object.values(rankings).flat()).toHaveLength(1);
  });
}
