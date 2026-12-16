import { test, expect } from '@playwright/test';

const PROGRESS_KEY = 'memogato.progress.v1';

function seedProgress(page, progress) {
  return page.addInitScript(({ key, value }) => {
    window.localStorage.setItem(key, JSON.stringify(value));
  }, { key: PROGRESS_KEY, value: progress });
}

test.describe('locale en-US', () => {
  test.use({ locale: 'en-US' });

  test('I-03/I-08: modal inicial, lang do documento e aria-label do tabuleiro em en', async ({ page }) => {
    await page.goto('/index.html');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('.memory-game')).toHaveAttribute('aria-label', 'Memory game board');

    const startModal = page.locator('.modal-overlay.modal-start');
    await expect(startModal.locator('.modal-title')).toHaveText("let's play!");
    const buttons = startModal.locator('.modal-button');
    await expect(buttons.nth(0)).toHaveText('start');
    await expect(buttons.nth(1)).toHaveText('my records');
    await expect(buttons.nth(2)).toHaveText('my achievements');
  });

  test('seleção de nível exibe dificuldades em en', async ({ page }) => {
    await page.goto('/index.html');
    await page.locator('.modal-overlay.modal-start').getByRole('button', { name: 'start' }).click();
    const levelModal = page.locator('.modal-overlay.modal-level');
    await expect(levelModal.locator('.modal-title')).toHaveText("let's play!");
    await expect(levelModal.locator('.modal-actions-row .modal-button'))
      .toHaveText(['easy!', 'medium!', 'hard!']);
    await expect(levelModal.locator('.modal-actions .modal-button')).toHaveText('back');
  });

  test('recordes vazios renderizam mensagem e abas em en', async ({ page }) => {
    await page.goto('/index.html');
    await page.locator('.modal-overlay.modal-start').getByRole('button', { name: 'my records' }).click();
    const recordsModal = page.locator('.modal-overlay.modal-records');
    await expect(recordsModal.locator('.modal-title')).toHaveText('my records');
    await expect(recordsModal.getByRole('tablist')).toHaveAttribute('aria-label', 'difficulty');
    await expect(recordsModal.getByRole('tab')).toHaveText(['easy', 'medium', 'hard']);
    await expect(recordsModal.locator('.records-empty'))
      .toHaveText("no records on level medium yet. let's play?");
    await expect(recordsModal.getByRole('button', { name: 'clear this level' })).toBeVisible();
    await expect(recordsModal.getByRole('button', { name: 'back' })).toBeVisible();
  });

  test('álbum de conquistas em en: desbloqueada mostra tradução, bloqueada mantém sigilo', async ({ page }) => {
    await seedProgress(page, {
      version: 1,
      completions: { easy: 0, medium: 0, hard: 1 },
      unlockedAt: { 'first-hard-completion': '2026-12-01T10:00:00.000Z' }
    });
    await page.goto('/index.html');
    await page.locator('.modal-overlay.modal-start').getByRole('button', { name: 'my achievements' }).click();
    const modal = page.locator('.modal-overlay.modal-achievements');
    await expect(modal.locator('.modal-title')).toHaveText('my achievements');

    const cards = modal.locator('.achievement-card');
    await expect(cards).toHaveCount(3);
    await expect(cards.nth(0).locator('.achievement-name')).toHaveText('challenge accepted!');
    await expect(cards.nth(0).locator('.achievement-description'))
      .toHaveText('you completed the hard level for the first time!');
    await expect(cards.nth(1).locator('.achievement-description'))
      .toHaveText('achievement not yet discovered');
    await expect(modal.locator('.achievement-note'))
      .toHaveText('keep playing to discover more achievements!');
  });
});

test.describe('fallback de locale', () => {
  test.use({ locale: 'fr-FR' });

  test('I-05: locale não suportado renderiza pt-BR', async ({ page }) => {
    await page.goto('/index.html');
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
    const startModal = page.locator('.modal-overlay.modal-start');
    await expect(startModal.locator('.modal-title')).toHaveText('vamos jogar!');
    await expect(startModal.locator('.modal-button').first()).toHaveText('começar');
  });
});
