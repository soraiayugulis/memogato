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

test.describe('LV-39: computed styles of the level buttons', () => {
  test('progressive light-gray backgrounds, black text and outline', async ({ page }) => {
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

  test('hover and focus keep black text and outline', async ({ page }) => {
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

  test('buttons are compact rectangles (shorter than wide)', async ({ page }) => {
    await openLevelModal(page);
    for (const name of ['fácil!', 'médio!', 'difícil!']) {
      const box = await levelModal(page).getByRole('button', { name }).boundingBox();
      expect(box.height).toBeLessThan(box.width - 10);
    }
  });
});

test.describe('LV-05: level modal title', () => {
  test('panel sized by content, no dead vertical space', async ({ page }) => {
    await openLevelModal(page);
    const panelBox = await levelModal(page).locator('.modal-panel').boundingBox();
    const titleBox = await levelModal(page).locator('.modal-title').boundingBox();
    const rowBox = await levelModal(page).locator('.modal-actions-row').boundingBox();

    expect(panelBox.height).toBeLessThan(280);
    expect(rowBox.y - (titleBox.y + titleBox.height)).toBeLessThanOrEqual(40);
  });
});

test.describe('visual matrix: grid per level and viewport', () => {
  for (const [width, height] of VIEWPORTS) {
    for (const level of ['easy', 'medium', 'hard']) {
      test(`${level} at ${width}x${height}: resolved complete grid, square cards, no overflow`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await openLevelModal(page);
        await chooseLevel(page, level);

        const { columns, rows, widths, heights } = await boardGeometry(page);
        const expected = await page.locator('.memory-game').evaluate(async el => {
          const { resolveGridLayout } = await import('/src/shared/grid-layout.js');
          return resolveGridLayout({
            cardCount: el.querySelectorAll('.memory-card').length,
            width: el.clientWidth,
            height: el.clientHeight
          });
        });
        expect(columns).toBe(expected.columns);
        expect(rows).toBe(expected.rows);
        expect(columns * rows).toBe(GRID[level].rows * GRID[level].columns);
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

test.describe('start modal actions in landscape', () => {
  test('primary action spans the full row, secondary actions share the row below', async ({ page }) => {
    await page.setViewportSize({ width: 667, height: 375 });
    await page.goto('/index.html');

    const { boxes, fabX, reservedRight } = await startModal(page).locator('.modal-actions').evaluate(actions => {
      const buttons = [...actions.querySelectorAll('.modal-button')];
      const fab = actions.closest('.modal-start').querySelector('.daily-entry:not([hidden])');
      return {
        boxes: buttons.map(el => {
          const { x, y, width } = el.getBoundingClientRect();
          return { x, y, width };
        }),
        fabX: fab ? fab.getBoundingClientRect().x : null,
        reservedRight: parseFloat(getComputedStyle(buttons[buttons.length - 1]).marginRight)
      };
    });
    const [primary, records, achievements] = boxes;
    const expectedRight = primary.x + primary.width - reservedRight;
    expect(records.y).toBeGreaterThan(primary.y);
    expect(Math.abs(records.y - achievements.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(records.x - primary.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(records.width - achievements.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(achievements.x + achievements.width - expectedRight)).toBeLessThanOrEqual(4);
    if (fabX !== null) expect(achievements.x + achievements.width).toBeLessThanOrEqual(fabX);
  });
});

test.describe('LV-24/LV-25/LV-40: records modal per difficulty', () => {
  async function seedRankings(page, entries) {
    await page.addInitScript(records => {
      localStorage.setItem('memogato.rankings', JSON.stringify(records));
    }, entries);
  }

  test('shows tabs in Portuguese and a table only for the selected level, no level column', async ({ page }) => {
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

  test('REF-AC-23: compact records pages preserve all five rows at 200% without scrolling', async ({ page }) => {
    const entries = Array.from({ length: 5 }, (_, index) => ({
      date: `2026-12-0${index + 1}T10:00:00Z`,
      attempts: index + 5,
      durationMs: (index + 1) * 10000
    }));
    await seedRankings(page, { easy: entries, medium: entries, hard: entries });
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/index.html');
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });
    await startModal(page).getByRole('button', { name: 'meus recordes' }).click();

    const modal = recordsModal(page);
    const rows = modal.locator('.records-list tbody tr');
    const visibleRows = modal.locator('.records-list tbody tr:visible');
    const pagination = modal.locator('.records-pagination');
    await expect(rows).toHaveCount(5);
    await expect(visibleRows).toHaveCount(1);
    await expect(pagination).toBeVisible();
    await expect(pagination.locator('.content-pagination-status')).toHaveText('1 de 5');
    await expect(visibleRows.first().locator('td').nth(2)).toHaveText('5');

    for (let pageNumber = 2; pageNumber <= 5; pageNumber += 1) {
      await pagination.getByRole('button', { name: 'próxima', exact: true }).click();
      await expect(pagination.locator('.content-pagination-status')).toHaveText(`${pageNumber} de 5`);
      await expect(visibleRows).toHaveCount(1);
      await expect(visibleRows.first().locator('td').nth(2)).toHaveText(String(pageNumber + 4));
    }
    await expect(pagination.getByRole('button', { name: 'próxima', exact: true })).toBeDisabled();
    await pagination.getByRole('button', { name: 'anterior', exact: true }).click();
    await expect(visibleRows.first().locator('td').nth(2)).toHaveText('8');

    const layout = await modal.locator('.modal-panel').evaluate(panel => ({
      panelWidth: panel.clientWidth,
      panelScrollWidth: panel.scrollWidth,
      panelHeight: panel.clientHeight,
      panelScrollHeight: panel.scrollHeight,
      viewportHeight: innerHeight,
      rootFontSize: getComputedStyle(document.documentElement).fontSize,
      row: panel.querySelector('.records-list tbody tr:not([hidden])').getBoundingClientRect().toJSON()
    }));
    expect(layout.rootFontSize).toBe('32px');
    expect(layout.panelScrollWidth).toBeLessThanOrEqual(layout.panelWidth + 1);
    expect(layout.panelScrollHeight).toBeLessThanOrEqual(layout.panelHeight + 1);
    expect(layout.row.top).toBeGreaterThanOrEqual(0);
    expect(layout.row.bottom).toBeLessThanOrEqual(layout.viewportHeight);
  });

  test('entire first row in Fredoka 700', async ({ page }) => {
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

  test('top 1 of each level shows a crown instead of the numeral', async ({ page }) => {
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

  test('legacy array is discarded without migrating records to the tabs', async ({ page }) => {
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
