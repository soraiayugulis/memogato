// Shared measurement helpers for resolved board layout acceptance (F2–F6, F8–F11).
import { expect } from '@playwright/test';

export async function measureGridLayout(page, { boardSelector = '.memory-game:not(.flash-board)', cardSelector = '.memory-card' } = {}) {
  return page.evaluate(async ({ boardSelector, cardSelector }) => {
    const rect = element => {
      const { x, y, width, height, right, bottom } = element.getBoundingClientRect();
      return { x, y, width, height, right, bottom };
    };
    const boardElement = document.querySelector(boardSelector);
    const cards = [...boardElement.querySelectorAll(cardSelector)].map(rect);
    const columns = getComputedStyle(boardElement).gridTemplateColumns.split(' ').filter(Boolean).length;
    const rows = Array.from({ length: Math.ceil(cards.length / columns) }, (_, index) =>
      cards.slice(index * columns, (index + 1) * columns));
    const { resolveGridLayout } = await import('/src/shared/grid-layout.js');
    const expected = resolveGridLayout({
      cardCount: cards.length,
      width: boardElement.clientWidth,
      height: boardElement.clientHeight
    });
    const chrome = ['.game-header', '.challenge-status', '.sequence-hud', '.game-controls', '.site-footer']
      .map(selector => document.querySelector(selector))
      .filter(element => element && element.getBoundingClientRect().height > 0)
      .map(element => ({ element: element.className, ...rect(element) }));
    return {
      board: rect(boardElement),
      cards,
      columns,
      rowLengths: rows.map(row => row.length),
      columnGaps: rows[0] ? rows[0].slice(1).map((card, index) => card.x - rows[0][index].right) : [],
      rowGaps: rows.slice(1).map((row, index) => row[0].y - rows[index][0].bottom),
      chrome,
      published: {
        cols: boardElement.style.getPropertyValue('--grid-cols'),
        rows: boardElement.style.getPropertyValue('--grid-rows'),
        cardSize: boardElement.style.getPropertyValue('--card-size'),
        columnGap: boardElement.style.getPropertyValue('--column-gap'),
        rowGap: boardElement.style.getPropertyValue('--row-gap')
      },
      expected,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      scrollHeight: document.documentElement.scrollHeight,
      clientHeight: document.documentElement.clientHeight
    };
  }, { boardSelector, cardSelector });
}

function intersects(a, b, tolerance = 1) {
  return Math.min(a.right, b.right) - Math.max(a.x, b.x) > tolerance
    && Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y) > tolerance;
}

export function expectResolvedGrid(layout, { belowFloor = false } = {}) {
  // F2: complete rows only — every row has exactly `columns` cards.
  expect(layout.rowLengths.every(length => length === layout.columns)).toBe(true);
  // The measured composition matches the published vars and the pure resolver.
  expect(layout.columns).toBe(layout.expected.columns);
  expect(layout.rowLengths.length).toBe(layout.expected.rows);
  expect(Number(layout.published.cols)).toBe(layout.expected.columns);
  expect(Number(layout.published.rows)).toBe(layout.expected.rows);
  expect(parseFloat(layout.published.cardSize)).toBeCloseTo(layout.expected.cardSize, 4);
  // F3: square cards.
  expect(layout.cards.every(card => Math.abs(card.width - card.height) <= 1)).toBe(true);
  // F4: cards contained inside the board's own box.
  const escaped = layout.cards.filter(card => !(card.x >= layout.board.x - 1
    && card.right <= layout.board.right + 1
    && card.y >= layout.board.y - 1
    && card.bottom <= layout.board.bottom + 1));
  expect(escaped, `escaped cards: ${JSON.stringify(escaped)} board: ${JSON.stringify(layout.board)}`).toEqual([]);
  // F5: uniform gaps per axis matching the resolved values.
  expect(layout.columnGaps.every(gap => Math.abs(gap - layout.expected.columnGap) <= 1)).toBe(true);
  expect(layout.rowGaps.every(gap => Math.abs(gap - layout.expected.rowGap) <= 1)).toBe(true);
  if (!belowFloor) {
    // R4 ordering: gaps come from the axis rule when the area supports them.
    expect(parseFloat(layout.published.columnGap)).toBeCloseTo(layout.expected.columnGap, 4);
    expect(parseFloat(layout.published.rowGap)).toBeCloseTo(layout.expected.rowGap, 4);
  }
  // F5/R6: no document scroll, ever.
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth);
  expect(layout.scrollHeight).toBeLessThanOrEqual(layout.clientHeight + 1);
  // No card overlaps visible chrome (header, status, HUD, controls, footer).
  for (const chrome of layout.chrome) {
    for (const card of layout.cards) expect(intersects(card, chrome)).toBe(false);
  }
}
