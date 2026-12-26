import { test, expect } from '@playwright/test';

async function renderCards(page, models) {
  await page.goto('/index.html');
  await page.evaluate(async values => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('storage not allowed'); } });
    const { createAchievementCard } = await import('/src/achievements/achievement-card.js');
    const list = document.createElement('ul');
    list.className = 'achievement-list';
    values.forEach(model => list.appendChild(createAchievementCard(model)));
    document.querySelector('.modal-start .modal-body').appendChild(list);
  }, models);
}

test('locked ignores secret metadata and exposes only generic content', async ({ page }) => {
  await renderCards(page, [{ unlocked: false, name: 'desafio aceito!', description: 'difícil pela primeira vez', id: 'first-hard-completion' }]);
  const card = page.getByRole('listitem');
  await expect(card).toHaveText('conquista ainda não descoberta');
  const html = await card.evaluate(el => el.outerHTML);
  expect(html).not.toMatch(/desafio aceito|difícil|first-hard-completion/);
  expect(await card.locator('.achievement-crown--locked').evaluate(el => ({
    opacity: getComputedStyle(el).opacity, mask: getComputedStyle(el).maskImage
  }))).toEqual({ opacity: '1', mask: expect.stringContaining('memogato-crown.png') });
});

test('revealed uses the original decorative PNG and literal text, no actions, dates or IDs', async ({ page }) => {
  await renderCards(page, [{ unlocked: true, name: '<img id="unsafe">', description: 'descrição revelada' }]);
  const card = page.getByRole('listitem');
  await expect(card).toContainText('<img id="unsafe">');
  await expect(card).toContainText('descrição revelada');
  const sizes = await card.evaluate(el => ({
    name: parseFloat(getComputedStyle(el.querySelector('.achievement-name')).fontSize),
    description: parseFloat(getComputedStyle(el.querySelector('.achievement-description')).fontSize),
    nameAlign: getComputedStyle(el.querySelector('.achievement-name')).textAlign,
    nameEndPadding: parseFloat(getComputedStyle(el.querySelector('.achievement-name')).paddingInlineEnd),
    descriptionAlign: getComputedStyle(el.querySelector('.achievement-description')).textAlign
  }));
  expect(sizes.name).toBeGreaterThan(sizes.description);
  expect(sizes.nameAlign).toBe('center');
  expect(sizes.nameEndPadding).toBe(8);
  expect(sizes.descriptionAlign).toBe('center');
  await expect(card).not.toContainText('conquista desbloqueada');
  await expect(card.locator('img')).toHaveAttribute('src', 'img/memogato-crown.png');
  await expect(card.locator('img')).toHaveAttribute('alt', '');
  await expect(card.locator('#unsafe, button, a, [tabindex], [id], time')).toHaveCount(0);
});

test('multiple cards generate no IDs nor controls or tab order', async ({ page }) => {
  await renderCards(page, [{ unlocked: false }, { unlocked: true, name: 'nome', description: 'descrição' }, { unlocked: false }]);
  await expect(page.getByRole('listitem')).toHaveCount(3);
  await expect(page.locator('.achievement-list [id], .achievement-list [tabindex], .achievement-list button')).toHaveCount(0);
});
