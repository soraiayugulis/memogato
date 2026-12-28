export const GRID_LAYOUT_BASELINE = Object.freeze({
  minCardSize: 44,
  maxCardSize: 144,
  gapRatio: 0.02,
  gapMin: 4,
  gapMax: 16
});

const finitePositive = value => Number.isFinite(value) && value > 0;

export function resolveGaps({ width, height } = {}) {
  if (![width, height].every(finitePositive)) {
    throw new RangeError('width and height must be positive finite numbers');
  }
  const clampGap = value => Math.min(
    GRID_LAYOUT_BASELINE.gapMax,
    Math.max(GRID_LAYOUT_BASELINE.gapMin, Math.round(value * GRID_LAYOUT_BASELINE.gapRatio))
  );
  return { columnGap: clampGap(width), rowGap: clampGap(height) };
}

export function getGridCandidates({
  cardCount,
  width,
  height,
  columnGap,
  rowGap,
  maxCardSize = GRID_LAYOUT_BASELINE.maxCardSize
} = {}) {
  if (!Number.isInteger(cardCount) || cardCount < 1) {
    throw new RangeError('cardCount must be a positive integer');
  }
  if (![width, height].every(finitePositive)) {
    throw new RangeError('width and height must be positive finite numbers');
  }
  if (!Number.isFinite(columnGap) || columnGap < 0) {
    throw new RangeError('columnGap must be a non-negative finite number');
  }
  if (!Number.isFinite(rowGap) || rowGap < 0) {
    throw new RangeError('rowGap must be a non-negative finite number');
  }
  if (!finitePositive(maxCardSize) && maxCardSize !== Infinity) {
    throw new RangeError('maxCardSize must be a positive finite number or Infinity');
  }

  const candidates = [];
  for (let columns = 1; columns <= cardCount; columns += 1) {
    if (cardCount % columns !== 0) continue;
    const rows = cardCount / columns;
    const widthPerCard = (width - columnGap * (columns - 1)) / columns;
    const heightPerCard = (height - rowGap * (rows - 1)) / rows;
    const cardSize = Math.min(widthPerCard, heightPerCard, maxCardSize);
    if (cardSize <= 0) continue;
    candidates.push({
      columns,
      rows,
      cardSize,
      boardWidth: columns * cardSize + (columns - 1) * columnGap,
      boardHeight: rows * cardSize + (rows - 1) * rowGap
    });
  }
  return candidates;
}

function aspectDistance(candidate, areaRatio) {
  const boardRatio = candidate.boardWidth / candidate.boardHeight;
  return Math.abs(Math.log(boardRatio / areaRatio));
}

export function chooseBestFit(candidates, areaRatio) {
  if (!candidates?.length) return null;
  const largestCardSize = Math.max(...candidates.map(candidate => candidate.cardSize));
  const nearLargest = candidates.filter(candidate => largestCardSize - candidate.cardSize <= 2);
  return nearLargest.reduce((best, candidate) =>
    aspectDistance(candidate, areaRatio) < aspectDistance(best, areaRatio) ? candidate : best
  );
}

export function resolveGridLayout({ cardCount, width, height, maxCardSize } = {}) {
  const gaps = resolveGaps({ width, height });
  let applied = gaps;
  let candidates = getGridCandidates({ cardCount, width, height, ...applied, maxCardSize });
  if (!candidates.length) {
    applied = { columnGap: GRID_LAYOUT_BASELINE.gapMin, rowGap: GRID_LAYOUT_BASELINE.gapMin };
    candidates = getGridCandidates({ cardCount, width, height, ...applied, maxCardSize });
  }
  if (!candidates.length) {
    applied = { columnGap: 0, rowGap: 0 };
    candidates = getGridCandidates({ cardCount, width, height, ...applied, maxCardSize });
  }
  const best = chooseBestFit(candidates, width / height) ?? {
    columns: 1,
    rows: cardCount,
    cardSize: Math.max(1, Math.min(width, height / cardCount, maxCardSize ?? Infinity))
  };
  return {
    ...best,
    boardWidth: best.boardWidth ?? best.cardSize,
    boardHeight: best.boardHeight ?? best.cardSize * best.rows,
    ...applied
  };
}
