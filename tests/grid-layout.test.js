import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GRID_LAYOUT_BASELINE,
  resolveGaps,
  getGridCandidates,
  chooseBestFit,
  resolveGridLayout
} from '../src/shared/grid-layout.js';

const { minCardSize, maxCardSize, gapRatio, gapMin, gapMax } = GRID_LAYOUT_BASELINE;

// R1 — resolveGaps
test('resolveGaps clamps each axis to floor, ~2% and cap independently', () => {
  assert.deepEqual(resolveGaps({ width: 150, height: 150 }), { columnGap: gapMin, rowGap: gapMin });
  assert.deepEqual(resolveGaps({ width: 600, height: 300 }), {
    columnGap: Math.round(600 * gapRatio),
    rowGap: Math.round(300 * gapRatio)
  });
  assert.deepEqual(resolveGaps({ width: 3000, height: 2000 }), { columnGap: gapMax, rowGap: gapMax });
  const mixed = resolveGaps({ width: 3000, height: 150 });
  assert.equal(mixed.columnGap, gapMax);
  assert.equal(mixed.rowGap, gapMin);
});

test('resolveGaps rejects non-positive dimensions', () => {
  for (const input of [
    { width: 0, height: 100 }, { width: 100, height: -5 },
    { width: NaN, height: 10 }, { width: 10, height: Infinity }, {}
  ]) {
    assert.throws(() => resolveGaps(input), RangeError);
  }
});

// R2 — getGridCandidates
test('getGridCandidates enumerates only divisors in ascending column order', () => {
  const candidates = getGridCandidates({
    cardCount: 18, width: 540, height: 300, columnGap: 12, rowGap: 8
  });
  assert.deepEqual(candidates.map(c => c.columns), [1, 2, 3, 6, 9, 18]);
  for (const c of candidates) {
    assert.equal(c.rows * c.columns, 18);
    assert.ok(c.cardSize > 0);
    assert.ok(Math.abs(c.boardWidth - (c.columns * c.cardSize + (c.columns - 1) * 12)) < 0.001);
    assert.ok(Math.abs(c.boardHeight - (c.rows * c.cardSize + (c.rows - 1) * 8)) < 0.001);
    assert.ok(c.boardWidth <= 540 && c.boardHeight <= 300);
  }
});

test('getGridCandidates bounds cardSize by maxCardSize and drops non-fitting compositions', () => {
  const capped = getGridCandidates({
    cardCount: 12, width: 2000, height: 2000, columnGap: 8, rowGap: 8, maxCardSize: 144
  });
  assert.ok(capped.every(c => c.cardSize <= 144));
  // height 4 leaves (rows-1)*gap <= 0 for every rows > 1, and 24 columns
  // needs 23*4 = 92px of gaps alone — no composition fits
  const none = getGridCandidates({
    cardCount: 24, width: 80, height: 4, columnGap: 4, rowGap: 4
  });
  assert.deepEqual(none, []);
});

test('getGridCandidates rejects invalid inputs', () => {
  for (const input of [
    { cardCount: 0, width: 100, height: 100, columnGap: 0, rowGap: 0 },
    { cardCount: 7.5, width: 100, height: 100, columnGap: 0, rowGap: 0 },
    { cardCount: 12, width: -1, height: 100, columnGap: 0, rowGap: 0 },
    { cardCount: 12, width: 100, height: 100, columnGap: -1, rowGap: 0 },
    { cardCount: 12, width: 100, height: 100, columnGap: 0, rowGap: NaN },
    { cardCount: 12, width: 100, height: 100, columnGap: 0, rowGap: 0, maxCardSize: 0 }
  ]) {
    assert.throws(() => getGridCandidates(input), RangeError);
  }
});

// R3 — chooseBestFit
test('chooseBestFit picks the largest card, near-ties prefer area-matching aspect', () => {
  const candidates = getGridCandidates({
    cardCount: 18, width: 540, height: 300, columnGap: 12, rowGap: 8
  });
  const best = chooseBestFit(candidates, 540 / 300);
  const max = Math.max(...candidates.map(c => c.cardSize));
  assert.equal(best.cardSize, max);
  assert.equal(best.columns, 6);
});

test('chooseBestFit tie within 2px prefers aspect closest to the area', () => {
  // two candidates with cardSize within 2px: pick the one whose boardRatio is closer
  const candidates = [
    { columns: 4, rows: 3, cardSize: 50, boardWidth: 215, boardHeight: 158 },
    { columns: 6, rows: 2, cardSize: 49, boardWidth: 310, boardHeight: 104 }
  ];
  // areaRatio ~2.5 -> 310/104 ≈ 2.98 is closer than 215/158 ≈ 1.36
  const best = chooseBestFit(candidates, 2.5);
  assert.equal(best.columns, 6);
});

test('chooseBestFit full tie picks the first candidate (fewest columns); empty returns null', () => {
  // R2 emits candidates in ascending column order; on a full tie the first wins
  const candidates = [
    { columns: 3, rows: 2, cardSize: 50, boardWidth: 300, boardHeight: 50 },
    { columns: 6, rows: 1, cardSize: 50, boardWidth: 300, boardHeight: 50 }
  ];
  assert.equal(chooseBestFit(candidates, 6).columns, 3);
  assert.equal(chooseBestFit([], 1), null);
});

// R4 + R6 — resolveGridLayout
test('resolveGridLayout applies the baseline gap rule and maxCardSize by default', () => {
  const layout = resolveGridLayout({ cardCount: 18, width: 420, height: 245 });
  assert.equal(layout.columns * layout.rows, 18);
  assert.ok(layout.cardSize <= maxCardSize);
  assert.ok(layout.columnGap >= gapMin && layout.columnGap <= gapMax);
  assert.ok(layout.rowGap >= gapMin && layout.rowGap <= gapMax);
  assert.ok(layout.boardWidth <= 420 && layout.boardHeight <= 245);
});

test('resolveGridLayout retries with gapMin when resolved gaps do not fit', () => {
  // width 300 -> columnGap 6: 60 columns needs 59*6 = 354px of gaps (empty).
  // With gapMin = 4, 60x1 fits at ~1.07px cards.
  const layout = resolveGridLayout({ cardCount: 60, width: 300, height: 4 });
  assert.deepEqual([layout.columnGap, layout.rowGap], [gapMin, gapMin]);
  assert.equal(layout.columns * layout.rows, 60);
  assert.ok(layout.cardSize > 0);
  assert.ok(layout.boardWidth <= 300 && layout.boardHeight <= 4);
});

test('resolveGridLayout retries with zero gaps when even gapMin starves every composition', () => {
  // gaps 4/4 make every composition fail on 80x4 (see candidates test);
  // with zero gaps, 24x1 fits at ~3.3px — degraded regime, still no scroll
  const layout = resolveGridLayout({ cardCount: 24, width: 80, height: 4 });
  assert.deepEqual([layout.columnGap, layout.rowGap], [0, 0]);
  assert.equal(layout.columns * layout.rows, 24);
  assert.ok(layout.cardSize > 0);
  assert.ok(layout.boardWidth <= 80 + 0.001 && layout.boardHeight <= 4 + 0.001);
});

test('resolveGridLayout does not enforce minCardSize — it is a goal, not a filter', () => {
  const layout = resolveGridLayout({ cardCount: 24, width: 80, height: 4 });
  assert.ok(layout.cardSize < minCardSize); // still returns a composition
});

test('resolveGridLayout is deterministic', () => {
  const input = { cardCount: 18, width: 667, height: 245 };
  assert.deepEqual(resolveGridLayout(input), resolveGridLayout(input));
});
