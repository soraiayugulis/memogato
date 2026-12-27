import { test, expect } from '@playwright/test';
import { writeFile } from 'node:fs/promises';

const ROOT = (process.env.MEMOGATO_TEST_ENTRY || '/index.html').split('?')[0].replace(/[^/]*$/, '');
const MODULE = `${ROOT}src/ui/daily-entry-frames.js`;
const SIZES = [18920, 72937, 81485, 93571, 88650, 75223, 18920];
const ARTWORK_X = 280;
const ARTWORK_WIDTH = 744;

async function open(page) {
  await page.goto('/tests/ui/fixtures/board.html');
}

async function load(page, options = {}) {
  await page.evaluate(async ({ module, options }) => {
    const { createDailyEntryFrames } = await import(module);
    window.framesLoader = createDailyEntryFrames(options);
  }, { module: MODULE, options });
}

async function sourceMeasurements(page) {
  return page.evaluate(async root => {
    const measure = (canvas, region = {}) => {
      const { x: startX = 0, y = 0, width = canvas.width, height = canvas.height } = region;
      const data = canvas.getContext('2d').getImageData(startX, y, width, height).data;
      let left = canvas.width;
      let right = -1;
      let top = canvas.height;
      let bottom = -1;
      let pixels = 0;
      let maximumAlpha = 0;
      let alphaSum = 0;
      for (let offset = 3; offset < data.length; offset += 4) {
        const alpha = data[offset];
        if (!alpha) continue;
        const position = (offset - 3) / 4;
        const x = startX + position % width;
        const row = Math.floor(position / width);
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, row + y);
        bottom = Math.max(bottom, row + y);
        pixels += 1;
        alphaSum += alpha;
        maximumAlpha = Math.max(maximumAlpha, alpha);
      }
      return { bounds: pixels ? { left, right, top, bottom } : null, pixels, maximumAlpha, alphaSum };
    };
    window.measureFrame = measure;
    window.sourceImages = await Promise.all(Array.from({ length: 7 }, async (_, index) => {
      const image = new Image();
      image.src = `${root}img/daily/daily-yarn-ball-${index}.png`;
      await image.decode();
      return image;
    }));
    return window.sourceImages.map((image, index) => {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 1107;
      canvas.getContext('2d').drawImage(image, 0, index === 4 || index === 5 ? 83 : 0);
      return {
        index, width: image.naturalWidth, height: image.naturalHeight,
        aligned: measure(canvas), artwork: measure(canvas, { y: 416, height: 304 }),
        drawing: measure(canvas, { y: 416, height: 304, width: 1023 }),
        residues: measure(canvas, { y: 720, height: 387 })
      };
    });
  }, ROOT);
}

async function verifyPixels(page, crop) {
  return page.evaluate(crop => window.sourceImages.map((image, index) => {
    const expectedFrame = document.createElement('canvas');
    expectedFrame.width = crop.width;
    expectedFrame.height = crop.height;
    expectedFrame.getContext('2d').drawImage(image, crop.x, crop.y - (index === 4 || index === 5 ? 83 : 0),
      crop.width, crop.height, 0, 0, crop.width, crop.height);
    const expected = expectedFrame.getContext('2d').getImageData(0, 0, expectedFrame.width, expectedFrame.height).data;
    const frame = window.framesLoader.getFrame(index);
    const actual = frame.getContext('2d').getImageData(0, 0, frame.width, frame.height).data;
    let differences = 0;
    for (let offset = 0; offset < expected.length; offset += 1) {
      if (actual[offset] !== expected[offset]) differences += 1;
    }
    return { width: frame.width, height: frame.height, differences, expectedBounds: window.measureFrame(expectedFrame), ...window.measureFrame(frame) };
  }), crop);
}

test('REF-AC-01/03/04: original PNG dimensions, byte sizes and aligned alpha are reproducible', async ({ page, request }, testInfo) => {
  await open(page);
  const sources = await sourceMeasurements(page);
  const sample = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    canvas.getContext('2d').fillRect(7, 18, 1, 1);
    return window.measureFrame(canvas, { x: 3, y: 10, width: 8, height: 10 });
  });
  expect(sample.bounds).toEqual({ left: 7, right: 7, top: 18, bottom: 18 });
  for (const [index, source] of sources.entries()) {
    const response = await request.get(`${ROOT}img/daily/daily-yarn-ball-${index}.png`);
    expect(response.ok()).toBe(true);
    expect((await response.body()).length).toBe(SIZES[index]);
    expect([source.width, source.height]).toEqual([1024, 1024]);
  }
  expect(sources[0].aligned.pixels).toBe(0);
  expect(sources[6].aligned.pixels).toBe(0);
  expect(ARTWORK_X).toBeLessThanOrEqual(Math.min(...sources.slice(1, 6).map(source => source.drawing.bounds.left)));
  const tops = sources.slice(1, 6).map(source => source.drawing.bounds.top);
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(1);
  const path = testInfo.outputPath('daily-entry-source-measurements.json');
  await writeFile(path, JSON.stringify(sources.map((source, index) => ({ ...source, bytes: SIZES[index] })), null, 2));
  await testInfo.attach('daily-entry-source-measurements', { path, contentType: 'application/json' });
});

for (const [name, crop] of Object.entries({
  allPixels: { x: 0, y: 464, width: 1024, height: 624 },
  artwork: { x: ARTWORK_X, y: 416, width: ARTWORK_WIDTH, height: 304 }
})) {
  test(`REF-AC-03/04/05: ${name} uses one common crop and preserves every retained pixel without rescaling`, async ({ page }) => {
    await open(page);
    const sources = await sourceMeasurements(page);
    await load(page, { crop });
    expect(await page.evaluate(() => window.framesLoader.getFrame(3))).toBeNull();
    const result = await page.evaluate(() => window.framesLoader.preload());
    expect(result).toEqual({ status: 'ready', width: crop.width, height: crop.height });
    const frames = await verifyPixels(page, crop);
    for (const frame of frames) {
      expect([frame.width, frame.height, frame.differences]).toEqual([crop.width, crop.height, 0]);
    }
    expect(frames[0].pixels).toBe(0);
    expect(frames[6].pixels).toBe(0);
    for (const index of [1, 2, 3, 4, 5]) {
      expect(frames[index].pixels).toBe(frames[index].expectedBounds.pixels);
      expect(frames[index].alphaSum).toBe(frames[index].expectedBounds.alphaSum);
    }
    await page.evaluate(() => window.framesLoader.dispose());
  });
}

test('REF-AC-05: default preparation uses the compact aligned artwork crop without changing source PNGs', async ({ page }, testInfo) => {
  await open(page);
  await load(page);
  const cost = await page.evaluate(async () => {
    const start = performance.now();
    const result = await window.framesLoader.preload();
    const durationMs = performance.now() - start;
    const nominalRgbaBytes = Array.from({ length: 7 }, (_, index) => window.framesLoader.getFrame(index))
      .reduce((sum, frame) => sum + frame.width * frame.height * 4, 0);
    return { result, durationMs, nominalRgbaBytes, scope: 'Cold browser context; nominal raster allocation, not device heap profiling' };
  });
  expect(cost.result).toEqual({ status: 'ready', width: ARTWORK_WIDTH, height: 304 });
  expect(cost.nominalRgbaBytes).toBe(6332928);
  const path = testInfo.outputPath('daily-entry-preparation-cost.json');
  await writeFile(path, JSON.stringify(cost, null, 2));
  await testInfo.attach('daily-entry-preparation-cost', { path, contentType: 'application/json' });
});

test('REF-AC-02: static preparation loads only frame 3 even when every other source is unavailable', async ({ page }) => {
  await open(page);
  const requests = [];
  await page.route('**/img/daily/*.png', route => {
    const index = Number(route.request().url().match(/-(\d)\.png$/)[1]);
    requests.push(index);
    return index === 3 ? route.continue() : route.abort();
  });
  await load(page, { crop: { x: ARTWORK_X, y: 416, width: ARTWORK_WIDTH, height: 304 } });
  expect(await page.evaluate(() => window.framesLoader.preload({ staticOnly: true })))
    .toEqual({ status: 'ready', width: ARTWORK_WIDTH, height: 304 });
  expect(requests).toEqual([3]);
  expect(await page.evaluate(() => Array.from({ length: 7 }, (_, index) => Boolean(window.framesLoader.getFrame(index)))))
    .toEqual([false, false, false, true, false, false, false]);
});

test('preparation deduplicates concurrent decodes, supports static-to-animated loading and reuses derived frames', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    window.decodeCalls = 0;
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function () {
      window.decodeCalls += 1;
      return decode.call(this);
    };
  });
  await load(page);
  await page.evaluate(async () => {
    await window.framesLoader.preload({ staticOnly: true });
    window.staticFrame = window.framesLoader.getFrame(3);
    await Promise.all([window.framesLoader.preload(), window.framesLoader.preload()]);
    window.firstFrame = window.framesLoader.getFrame(0);
    await window.framesLoader.preload();
  });
  expect(await page.evaluate(() => ({
    decodes: window.decodeCalls,
    sameStatic: window.staticFrame === window.framesLoader.getFrame(3),
    sameFirst: window.firstFrame === window.framesLoader.getFrame(0)
  }))).toEqual({ decodes: 7, sameStatic: true, sameFirst: true });
});

for (let index = 0; index < 7; index += 1) {
  test(`REF-AC-01/06: failure loading frame ${index} rejects the batch and releases all derived frames`, async ({ page }) => {
    await open(page);
    await page.route(`**/daily-yarn-ball-${index}.png`, route => route.abort());
    await load(page);
    expect(await page.evaluate(() => window.framesLoader.preload().then(() => false, () => true))).toBe(true);
    expect(await page.evaluate(() => Array.from({ length: 7 }, (_, index) => window.framesLoader.getFrame(index))))
      .toEqual(Array(7).fill(null));
    expect(await page.evaluate(() => window.framesLoader.preload())).toEqual({ status: 'cancelled' });
  });
}

test('animated preparation publishes no partial batch while one decoded frame is pending', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    window.decoded = 0;
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = async function () {
      await decode.call(this);
      window.decoded += 1;
      if (this.src.endsWith('-5.png')) await new Promise(resolve => { window.finishDecode = resolve; });
    };
  });
  await load(page);
  await page.evaluate(() => { window.preparation = window.framesLoader.preload(); });
  await page.waitForFunction(() => window.decoded === 7);
  expect(await page.evaluate(() => Array.from({ length: 7 }, (_, index) => window.framesLoader.getFrame(index))))
    .toEqual(Array(7).fill(null));
  expect(await page.evaluate(async () => {
    window.finishDecode();
    return window.preparation;
  })).toMatchObject({ status: 'ready' });
});

test('invalid crop geometry is rejected before any image request', async ({ page }) => {
  await open(page);
  const errors = await page.evaluate(async module => {
    const { createDailyEntryFrames } = await import(module);
    return [{ y: -1, height: 304 }, { y: 416, height: 0 }, { y: 1000, height: 304 }].map(crop => {
      try {
        createDailyEntryFrames({ crop });
        return null;
      } catch (error) {
        return error.message;
      }
    });
  }, MODULE);
  expect(errors).toEqual(Array(3).fill('Invalid daily entry crop'));
});

test('unexpected source dimensions reject preparation instead of stretching or publishing a broken frame', async ({ page }) => {
  await open(page);
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.route('**/daily-yarn-ball-3.png', route => route.fulfill({ contentType: 'image/png', body: Buffer.from(data, 'base64') }));
  await load(page);
  const error = await page.evaluate(() => window.framesLoader.preload({ staticOnly: true }).then(() => null, error => error.message));
  expect(error).toMatch(/dimensions/);
  expect(await page.evaluate(() => window.framesLoader.getFrame(3))).toBeNull();
});

test('source URLs follow the module directory when the application is served under a package prefix', async ({ page }) => {
  await open(page);
  await page.route('**/packaged/src/ui/daily-entry-frames.js', async route => {
    const response = await route.fetch({ url: new URL(MODULE, page.url()).href });
    await route.fulfill({ response });
  });
  const requests = [];
  await page.route('**/packaged/img/daily/*.png', async route => {
    requests.push(new URL(route.request().url()).pathname);
    const filename = new URL(route.request().url()).pathname.split('/').pop();
    const response = await route.fetch({ url: new URL(`${ROOT}img/daily/${filename}`, page.url()).href });
    await route.fulfill({ response });
  });
  await page.evaluate(async () => {
    const { createDailyEntryFrames } = await import('/packaged/src/ui/daily-entry-frames.js');
    window.framesLoader = createDailyEntryFrames();
    await window.framesLoader.preload({ staticOnly: true });
  });
  expect(requests).toEqual(['/packaged/img/daily/daily-yarn-ball-3.png']);
  expect(await page.evaluate(() => window.framesLoader.getFrame(3).width)).toBe(ARTWORK_WIDTH);
});

test('disposal during decoding settles immediately and a late decode cannot publish a frame', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = async function () {
      await decode.call(this);
      window.sourceDecoded = true;
      await new Promise(resolve => { window.finishDecode = resolve; });
    };
  });
  await load(page);
  await page.evaluate(() => { window.preparation = window.framesLoader.preload({ staticOnly: true }); });
  await page.waitForFunction(() => window.sourceDecoded);
  expect(await page.evaluate(async () => {
    window.framesLoader.dispose();
    return window.preparation;
  })).toEqual({ status: 'cancelled' });
  await page.evaluate(async () => {
    window.finishDecode();
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(await page.evaluate(() => window.framesLoader.getFrame(3))).toBeNull();
});

test('disposal releases retained canvas buffers, is idempotent and prevents further requests', async ({ page }) => {
  await open(page);
  await load(page);
  await page.evaluate(async () => {
    await window.framesLoader.preload();
    window.retainedFrames = Array.from({ length: 7 }, (_, index) => window.framesLoader.getFrame(index));
    window.framesLoader.dispose();
    window.framesLoader.dispose();
  });
  expect(await page.evaluate(() => window.retainedFrames.map(frame => [frame.width, frame.height])))
    .toEqual(Array.from({ length: 7 }, () => [0, 0]));
  const requests = [];
  page.on('request', request => requests.push(request.url()));
  expect(await page.evaluate(() => window.framesLoader.preload())).toEqual({ status: 'cancelled' });
  expect(requests).toEqual([]);
});
