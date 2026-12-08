import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/index.html');
});

test('LV-38 smoke: modal inicial as-is com título e botões exatos', async ({ page }) => {
  const startModal = page.locator('.modal-overlay.modal-start');
  await expect(startModal).toBeVisible();
  await expect(startModal.locator('.modal-title')).toHaveText('vamos jogar!');

  const buttons = startModal.locator('.modal-button');
  await expect(buttons).toHaveCount(3);
  await expect(buttons.nth(0)).toHaveText('começar');
  await expect(buttons.nth(1)).toHaveText('meus recordes');
  await expect(buttons.nth(2)).toHaveText('minhas conquistas');
});

test('smoke: tabuleiro inicia vazio até a escolha de nível', async ({ page }) => {
  await expect(page.locator('.memory-card')).toHaveCount(0);
});

test('smoke: meus recordes abre modal de recordes e voltar retorna', async ({ page }) => {
  const startModal = page.locator('.modal-overlay.modal-start');
  const recordsModal = page.locator('.modal-overlay.modal-records');

  await startModal.getByRole('button', { name: 'meus recordes' }).click();
  await expect(startModal).toBeHidden();
  await expect(recordsModal).toBeVisible();
  await expect(recordsModal.locator('.modal-title')).toHaveText('meus recordes');
  await expect(recordsModal.locator('.records-empty')).toHaveText('nenhum recorde no médio ainda. vamos jogar?');

  await recordsModal.getByRole('button', { name: 'voltar' }).click();
  await expect(recordsModal).toBeHidden();
  await expect(startModal).toBeVisible();
});

test('smoke: começar abre seleção de nível; escolha inicia partida', async ({ page }) => {
  const startModal = page.locator('.modal-overlay.modal-start');
  await startModal.getByRole('button', { name: 'começar' }).click();
  await expect(startModal).toBeHidden();

  const levelModal = page.locator('.modal-overlay.modal-level');
  await levelModal.getByRole('button', { name: 'fácil!' }).click();
  await expect(levelModal).toBeHidden();
  await expect(page.locator('.memory-card')).toHaveCount(12);

  const card = page.locator('.memory-card').first();
  await card.click();
  await expect(card).toHaveClass(/flip/);
});

const SEEDED_RANDOM_INIT = `
  Math.random = (() => {
    let seed = 42;
    return () => {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  })();
`;

async function cardIdentities(page) {
  return page.locator('.memory-card').evaluateAll(
    cards => cards.map(card => card.dataset.framework)
  );
}

test('smoke: aleatoriedade injetada é reproduzível entre carregamentos', async ({ browser }) => {
  const readOrders = async () => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.addInitScript(SEEDED_RANDOM_INIT);
    await page.goto('/index.html');
    await page.locator('.modal-overlay.modal-start')
      .getByRole('button', { name: 'começar' }).click();
    await page.locator('.modal-overlay.modal-level')
      .getByRole('button', { name: 'médio!' }).click();
    await expect(page.locator('.memory-card')).toHaveCount(18);
    const orders = await cardIdentities(page);
    await context.close();
    return orders;
  };

  const [first, second] = await Promise.all([readOrders(), readOrders()]);
  expect(first).toHaveLength(18);
  expect(first).toEqual(second);
});

test('smoke: storage isolado entre testes', async ({ page }) => {
  const rankings = await page.evaluate(() => localStorage.getItem('memogato.rankings'));
  expect(rankings).toBeNull();
});
