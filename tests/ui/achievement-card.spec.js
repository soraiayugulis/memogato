import { test, expect } from '@playwright/test';

async function renderCards(page, models) {
  await page.goto('/index.html');
  await page.evaluate(async values => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('storage not allowed'); } });
    const { createAchievementCard } = await import('/achievement-card.js');
    const list = document.createElement('ul');
    list.className = 'achievement-list';
    values.forEach(model => list.appendChild(createAchievementCard(model)));
    document.querySelector('.modal-start .modal-body').appendChild(list);
  }, models);
}

test('bloqueado ignora metadados secretos e expõe somente conteúdo genérico', async ({ page }) => {
  await renderCards(page, [{ unlocked: false, name: 'desafio aceito!', description: 'difícil pela primeira vez', id: 'first-hard-completion' }]);
  const card = page.getByRole('listitem');
  await expect(card).toContainText('continue jogando pra descobrir...');
  await expect(card).toContainText('conquista ainda não descoberta');
  const html = await card.evaluate(el => el.outerHTML);
  expect(html).not.toMatch(/desafio aceito|difícil|first-hard-completion/);
  expect(await card.locator('.achievement-crown--locked').evaluate(el => ({
    opacity: getComputedStyle(el).opacity, mask: getComputedStyle(el).maskImage
  }))).toEqual({ opacity: '1', mask: expect.stringContaining('memogato-crown.png') });
});

test('revelado usa PNG original decorativo e texto literal, sem ações, datas ou IDs', async ({ page }) => {
  await renderCards(page, [{ unlocked: true, name: '<img id="unsafe">', description: 'descrição revelada' }]);
  const card = page.getByRole('listitem');
  await expect(card).toContainText('<img id="unsafe">');
  await expect(card).toContainText('descrição revelada');
  await expect(card).toContainText('conquista desbloqueada');
  await expect(card.locator('img')).toHaveAttribute('src', 'img/memogato-crown.png');
  await expect(card.locator('img')).toHaveAttribute('alt', '');
  await expect(card.locator('#unsafe, button, a, [tabindex], [id], time')).toHaveCount(0);
});

test('múltiplos cartões não geram IDs nem controles ou ordem de tabulação', async ({ page }) => {
  await renderCards(page, [{ unlocked: false }, { unlocked: true, name: 'nome', description: 'descrição' }, { unlocked: false }]);
  await expect(page.getByRole('listitem')).toHaveCount(3);
  await expect(page.locator('.achievement-list [id], .achievement-list [tabindex], .achievement-list button')).toHaveCount(0);
});
