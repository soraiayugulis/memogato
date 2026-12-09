import { test, expect } from '@playwright/test';

const ENTRY = process.env.MEMOGATO_TEST_ENTRY || '/index.html';
const DATE = '2026-12-07T10:00:00.000Z';
const COMPLETE = {
  version: 1,
  completions: { easy: 5, medium: 1, hard: 1 },
  unlockedAt: { 'first-hard-completion': DATE, 'five-games-one-level': DATE, 'all-levels-played': DATE }
};

for (const viewport of [{ width: 320, height: 568 }, { width: 320, height: 480 }, { width: 568, height: 320 }, { width: 1024, height: 768 }]) {
  for (const unlocked of [false, true]) {
    test(`AB-21/22: ${viewport.width}x${viewport.height}, álbum ${unlocked ? 'completo' : 'bloqueado'}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      if (unlocked) await page.addInitScript(progress => {
        localStorage.setItem('memogato.progress.v1', JSON.stringify(progress));
      }, COMPLETE);
      await page.goto(ENTRY);
      const start = page.locator('.modal-start');
      const entry = start.getByRole('button', { name: 'minhas conquistas', exact: true });
      await entry.focus();
      await expect(entry).toBeInViewport();
      await entry.press('Enter');
      const album = page.getByRole('dialog', { name: 'minhas conquistas', exact: true });
      await expect(album).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const titleMetrics = await album.locator('.modal-title').evaluate(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return { lines: range.getClientRects().length, width: range.getBoundingClientRect().width, available: el.clientWidth };
      });
      expect(titleMetrics.lines).toBe(1);
      expect(titleMetrics.width).toBeLessThanOrEqual(titleMetrics.available + 1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      expect(await album.evaluate(panel => panel.scrollWidth <= panel.clientWidth + 1)).toBe(true);
      const boxes = await album.locator('.achievement-card').evaluateAll(elements => elements.map(el => {
        const rect = el.getBoundingClientRect();
        return { y: rect.y, bottom: rect.bottom, height: rect.height };
      }));
      expect(boxes.every((box, index) => box.height > 0 && (!index || box.y >= boxes[index - 1].bottom))).toBe(true);
      await expect(album.locator('.modal-title')).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      const back = album.getByRole('button', { name: 'voltar', exact: true });
      await expect(back).toBeFocused();
      expect(await back.evaluate(el => {
        const button = el.getBoundingClientRect();
        const panel = el.closest('.modal-panel').getBoundingClientRect();
        return button.top >= panel.top && button.bottom <= panel.bottom;
      })).toBe(true);
      await back.press('Enter');
      await expect(entry).toBeFocused();
    });
  }
}

for (const viewport of [{ width: 320, height: 480 }, { width: 568, height: 320 }]) {
  test(`AB-21/22: múltiplas novidades e aviso de escrita em ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.addInitScript(() => {
      localStorage.setItem('memogato.progress.v1', JSON.stringify({
        version: 1, completions: { easy: 1, medium: 1, hard: 0 }, unlockedAt: {}
      }));
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'memogato.progress.v1') throw new Error('quota exceeded');
        return set.call(this, key, value);
      };
    });
    await page.goto(ENTRY);
    await page.getByRole('button', { name: 'começar', exact: true }).click();
    await page.getByRole('button', { name: 'difícil!', exact: true }).click();
    const cards = page.locator('.memory-card');
    await expect(cards).toHaveCount(24);
    const pairs = await cards.evaluateAll(elements => {
      const groups = new Map();
      elements.forEach((el, index) => {
        const id = el.dataset.framework;
        if (!groups.has(id)) groups.set(id, []);
        groups.get(id).push(index);
      });
      return [...groups.values()];
    });
    for (const [first, second] of pairs) {
      await cards.nth(first).click();
      await cards.nth(second).click();
    }
    const victory = page.getByRole('dialog', { name: 'muito bem!', exact: true });
    await expect(victory.locator('.achievement-announcement li')).toHaveText(['desafio aceito!', 'de tudo um pouco!']);
    await expect(victory.locator('.achievement-warning')).toBeVisible();
    expect(await victory.evaluate(panel => panel.scrollWidth <= panel.clientWidth + 1)).toBe(true);
    await page.keyboard.press('Shift+Tab');
    const back = victory.getByRole('button', { name: 'voltar', exact: true });
    await expect(back).toBeFocused();
    expect(await back.evaluate(el => {
      const rect = el.getBoundingClientRect();
      const panel = el.closest('.modal-panel').getBoundingClientRect();
      return rect.top >= panel.top && rect.bottom <= panel.bottom;
    })).toBe(true);
    await back.press('Enter');
    await expect(page.getByRole('button', { name: 'começar', exact: true })).toBeFocused();
  });
}

test('AB-21: textos do álbum têm contraste mínimo de 4,5:1', async ({ page }) => {
  await page.addInitScript(progress => localStorage.setItem('memogato.progress.v1', JSON.stringify(progress)), COMPLETE);
  await page.goto(ENTRY);
  await page.getByRole('button', { name: 'minhas conquistas', exact: true }).click();
  const ratios = await page.locator('.modal-achievements .modal-title, .modal-achievements .modal-button, .achievement-name, .achievement-description, .achievement-note').evaluateAll(elements => {
    function luminance(color) {
      const components = color.match(/[\d.]+/g).slice(0, 3).map(Number).map(value => {
        const channel = value / 255;
        return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
      });
      return components[0] * .2126 + components[1] * .7152 + components[2] * .0722;
    }
    return elements.map(element => {
      let ancestor = element;
      let background = getComputedStyle(ancestor).backgroundColor;
      while (background === 'rgba(0, 0, 0, 0)' && ancestor.parentElement) {
        ancestor = ancestor.parentElement;
        background = getComputedStyle(ancestor).backgroundColor;
      }
      const light = [luminance(getComputedStyle(element).color), luminance(background)].sort((a, b) => a - b);
      return (light[1] + .05) / (light[0] + .05);
    });
  });
  expect(ratios).toHaveLength(9);
  expect(Math.min(...ratios)).toBeGreaterThanOrEqual(4.5);
});

test('AB-26: imports e assets usam o diretório da entrada, sem rede externa', async ({ page, request }) => {
  const urls = [];
  page.on('request', req => urls.push(req.url()));
  await page.goto(ENTRY);
  await page.getByRole('button', { name: 'minhas conquistas', exact: true }).click();
  await page.evaluate(() => document.fonts.ready);
  const base = new URL('.', page.url());
  for (const name of ['achievements.js', 'achievement-progress.js', 'achievement-card.js']) {
    expect(urls).toContain(new URL(name, base).href);
  }
  for (const asset of ['styles.css', 'img/memogato-crown.png', 'fonts/fredoka-400.woff2', 'fonts/fredoka-700.woff2']) {
    const response = await request.get(new URL(asset, base).href);
    expect(response.ok()).toBe(true);
    expect((await response.body()).length).toBeGreaterThan(0);
  }
  expect(urls.every(url => new URL(url).origin === base.origin)).toBe(true);
});
