import { test, expect } from '@playwright/test';

const LEVEL_BUTTON = { easy: 'fácil!', medium: 'médio!', hard: 'difícil!' };
const GRID = { easy: { rows: 3, columns: 4 }, medium: { rows: 6, columns: 3 }, hard: { rows: 6, columns: 4 } };
const VIEWPORTS = [
  [1440, 900], [1024, 768], [768, 1024], [375, 667], [667, 375]
];

const startModal = page => page.locator('.modal-overlay.modal-start');
const levelModal = page => page.locator('.modal-overlay.modal-level');
const recordsModal = page => page.locator('.modal-overlay.modal-records');
const cards = page => page.locator('.memory-card');

async function openLevelModal(page) {
  await page.goto('/index.html');
  await startModal(page).getByRole('button', { name: 'começar' }).click();
  await expect(levelModal(page)).toBeVisible();
}

async function chooseLevel(page, level) {
  await levelModal(page).getByRole('button', { name: LEVEL_BUTTON[level] }).click();
  await expect(cards(page)).toHaveCount(GRID[level].rows * GRID[level].columns);
}

async function boardGeometry(page) {
  return cards(page).evaluateAll(elements => {
    const boxes = elements.map(el => el.getBoundingClientRect());
    const unique = (values, tolerance = 2) => {
      const sorted = [...values].sort((a, b) => a - b);
      return sorted.reduce((acc, v) => {
        if (!acc.length || v - acc[acc.length - 1] > tolerance) acc.push(v);
        return acc;
      }, []);
    };
    return {
      columns: unique(boxes.map(b => b.x)).length,
      rows: unique(boxes.map(b => b.y)).length,
      widths: boxes.map(b => b.width),
      heights: boxes.map(b => b.height)
    };
  });
}

test.describe('LV-39: estilos computados dos botões de nível', () => {
  test('fundos em cinzas claros progressivos, texto e contorno pretos', async ({ page }) => {
    await openLevelModal(page);

    const levels = ['easy', 'medium', 'hard'];
    const expectedLuminance = [];
    for (const level of levels) {
      const button = levelModal(page).getByRole('button', { name: LEVEL_BUTTON[level] });
      const styles = await button.evaluate(el => {
        const cs = getComputedStyle(el);
        return { bg: cs.backgroundColor, color: cs.color, border: cs.borderColor };
      });
      expect(styles.color).toBe('rgb(0, 0, 0)');
      expect(styles.border).toBe('rgb(0, 0, 0)');
      const [r] = styles.bg.match(/\d+/).map(Number);
      expectedLuminance.push(r);
      expect(r).toBeGreaterThan(180);
    }
    expect(expectedLuminance[0]).toBeGreaterThan(expectedLuminance[1]);
    expect(expectedLuminance[1]).toBeGreaterThan(expectedLuminance[2]);
  });

  test('hover e foco mantêm texto e contorno pretos', async ({ page }) => {
    await openLevelModal(page);
    const hard = levelModal(page).getByRole('button', { name: 'difícil!' });

    await hard.hover();
    let styles = await hard.evaluate(el => {
      const cs = getComputedStyle(el);
      return { color: cs.color, border: cs.borderColor };
    });
    expect(styles.color).toBe('rgb(0, 0, 0)');
    expect(styles.border).toBe('rgb(0, 0, 0)');

    for (let i = 0; i < 6; i += 1) {
      const focused = await page.evaluate(() => document.activeElement?.textContent);
      if (focused === 'difícil!') break;
      await page.keyboard.press('Tab');
    }
    styles = await hard.evaluate(el => {
      const cs = getComputedStyle(el);
      return { color: cs.color, border: cs.borderColor, outline: cs.outlineStyle };
    });
    expect(styles.color).toBe('rgb(0, 0, 0)');
    expect(styles.border).toBe('rgb(0, 0, 0)');
    expect(styles.outline).not.toBe('none');
  });

  test('botões são retangulares compactos (altura menor que largura)', async ({ page }) => {
    await openLevelModal(page);
    for (const name of ['fácil!', 'médio!', 'difícil!']) {
      const box = await levelModal(page).getByRole('button', { name }).boundingBox();
      expect(box.height).toBeLessThan(box.width - 10);
    }
  });
});

test.describe('LV-05: título da modal de nível', () => {
  test('painel dimensionado pelo conteúdo, sem espaço vertical morto', async ({ page }) => {
    await openLevelModal(page);
    const panelBox = await levelModal(page).locator('.modal-panel').boundingBox();
    const titleBox = await levelModal(page).locator('.modal-title').boundingBox();
    const rowBox = await levelModal(page).locator('.modal-actions-row').boundingBox();

    expect(panelBox.height).toBeLessThan(280);
    expect(rowBox.y - (titleBox.y + titleBox.height)).toBeLessThanOrEqual(40);
  });
});

test.describe('matriz visual: grid por nível e viewport', () => {
  for (const [width, height] of VIEWPORTS) {
    for (const level of ['easy', 'medium', 'hard']) {
      test(`${level} em ${width}x${height}: ${GRID[level].columns} colunas, ${GRID[level].rows} linhas, cartas quadradas, sem overflow`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await openLevelModal(page);
        await chooseLevel(page, level);

        const { columns, rows, widths, heights } = await boardGeometry(page);
        expect(columns).toBe(GRID[level].columns);
        expect(rows).toBe(GRID[level].rows);
        widths.forEach((w, i) => expect(Math.abs(w - heights[i])).toBeLessThanOrEqual(1));

        const metrics = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          scrollHeight: document.documentElement.scrollHeight,
          innerWidth: window.innerWidth,
          innerHeight: window.innerHeight,
          headerVisible: !!document.querySelector('.game-header')?.getBoundingClientRect().height,
          footerTop: document.querySelector('.site-footer').getBoundingClientRect().top
        }));
        expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
        expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.innerHeight + 1);
        expect(metrics.footerTop).toBeLessThanOrEqual(metrics.innerHeight);
      });
    }
  }
});

test.describe('LV-24/LV-25/LV-40: modal de recordes por dificuldade', () => {
  async function seedRankings(page, entries) {
    await page.addInitScript(records => {
      localStorage.setItem('memogato.rankings', JSON.stringify(records));
    }, entries);
  }

  test('exibe abas em português e tabela somente do nível selecionado, sem coluna nível', async ({ page }) => {
    await seedRankings(page, {
      easy: [{ date: '2026-12-01T10:00:00Z', attempts: 6, durationMs: 6000 }],
      medium: [{ date: '2026-12-03T10:00:00Z', attempts: 50, durationMs: 120000 }],
      hard: [{ date: '2026-12-02T10:00:00Z', attempts: 100, durationMs: 300000 }]
    });
    await page.goto('/index.html');
    await startModal(page).getByRole('button', { name: 'meus recordes' }).click();
    await expect(recordsModal(page)).toBeVisible();

    await expect(recordsModal(page).getByRole('tab')).toHaveText(['fácil', 'médio', 'difícil']);
    await expect(recordsModal(page).getByRole('tab', { name: 'médio', exact: true }))
      .toHaveAttribute('aria-selected', 'true');
    await expect(recordsModal(page).locator('th')).toHaveText(['', 'data', 'tentativas', 'tempo']);

    const rows = recordsModal(page).locator('.records-list tbody tr');
    for (const [label, attempts, duration] of [
      ['médio', '50', '02:00'], ['fácil', '6', '00:06'], ['difícil', '100', '05:00']
    ]) {
      await recordsModal(page).getByRole('tab', { name: label, exact: true }).click();
      await expect(rows).toHaveCount(1);
      await expect(rows.first().locator('td').nth(2)).toHaveText(attempts);
      await expect(rows.first().locator('td').nth(3)).toHaveText(duration);
    }
  });

  test('primeira linha inteira em Fredoka 700', async ({ page }) => {
    await seedRankings(page, {
      easy: [],
      medium: [
        { date: '2026-12-01T10:00:00Z', attempts: 9, durationMs: 6000 },
        { date: '2026-12-02T10:00:00Z', attempts: 40, durationMs: 90000 }
      ],
      hard: []
    });
    await page.goto('/index.html');
    await startModal(page).getByRole('button', { name: 'meus recordes' }).click();

    const firstRow = recordsModal(page).locator('.records-list tbody tr').first();
    const weights = await firstRow.evaluate(el =>
      [el, ...el.querySelectorAll('*')].map(node => getComputedStyle(node).fontWeight)
    );
    weights.forEach(w => expect(Number(w)).toBeGreaterThanOrEqual(700));

    const lastRow = recordsModal(page).locator('.records-list tbody tr').last();
    expect(Number(await lastRow.evaluate(el => getComputedStyle(el).fontWeight))).toBeLessThan(700);
  });

  test('top 1 de cada nível exibe coroa em vez do numeral', async ({ page }) => {
    const entries = [
      { date: '2026-12-01T10:00:00Z', attempts: 12, durationMs: 6000 },
      { date: '2026-12-02T10:00:00Z', attempts: 40, durationMs: 90000 }
    ];
    await seedRankings(page, { easy: entries, medium: entries, hard: entries });
    await page.goto('/index.html');
    await startModal(page).getByRole('button', { name: 'meus recordes' }).click();

    for (const label of ['fácil', 'médio', 'difícil']) {
      await recordsModal(page).getByRole('tab', { name: label, exact: true }).click();
      const rows = recordsModal(page).locator('.records-list tbody tr');
      await expect(rows).toHaveCount(2);
      await expect(rows.first().locator('img.records-crown')).toBeVisible();
      expect(await rows.first().locator('td').first().textContent()).not.toContain('#1');
      await expect(rows.nth(1).locator('td').first()).toHaveText('#2');
    }
  });

  test('legado em array é descartado sem migrar registros para as abas', async ({ page }) => {
    await seedRankings(page, [
      { date: '2026-11-30T10:00:00Z', attempts: 6, durationMs: 30000 },
      { date: '2026-12-02T10:00:00Z', attempts: 40, durationMs: 90000, level: 'medium' }
    ]);
    await page.goto('/index.html');
    await startModal(page).getByRole('button', { name: 'meus recordes' }).click();

    for (const label of ['médio', 'fácil', 'difícil']) {
      await recordsModal(page).getByRole('tab', { name: label, exact: true }).click();
      await expect(recordsModal(page).locator('.records-list tbody tr')).toHaveCount(0);
      await expect(recordsModal(page).locator('.records-empty'))
        .toHaveText(`nenhum recorde no nível ${label} ainda. vamos jogar?`);
    }
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('memogato.rankings'))))
      .toEqual({ easy: [], medium: [], hard: [] });
  });
});
