export const DAILY_ENTRY_CROPS = Object.freeze({
  allPixels: Object.freeze({ y: 464, height: 624 }),
  artwork: Object.freeze({ y: 416, height: 304 })
});

const SOURCES = Array.from({ length: 7 }, (_, index) =>
  new URL(`../../img/daily/daily-yarn-ball-${index}.png`, import.meta.url).href);

export function createDailyEntryFrames({ crop = DAILY_ENTRY_CROPS.allPixels } = {}) {
  const { y, height } = crop;
  if (!Number.isInteger(y) || !Number.isInteger(height) || y < 0 || height <= 0 || y + height > 1107) {
    throw new Error('Invalid daily entry crop');
  }
  const frames = new Map();
  const pending = new Map();
  const published = new Set();
  let disposed = false;

  function load(index) {
    if (frames.has(index)) return Promise.resolve(frames.get(index));
    if (pending.has(index)) return pending.get(index).promise;
    const image = new Image();
    let cancel;
    const cancelled = new Promise(resolve => {
      cancel = () => {
        image.removeAttribute('src');
        resolve(null);
      };
    });
    const decoded = (async () => {
      image.src = SOURCES[index];
      await image.decode();
      if (disposed) return null;
      if (image.naturalWidth !== 1024 || image.naturalHeight !== 1024) {
        throw new Error('Invalid daily entry frame dimensions');
      }
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = height;
      canvas.getContext('2d').drawImage(image, 0, (index === 4 || index === 5 ? 83 : 0) - y);
      return canvas;
    })();
    const promise = Promise.race([decoded, cancelled]).then(canvas => {
      if (disposed || !canvas) return null;
      frames.set(index, canvas);
      return canvas;
    }).finally(() => {
      image.removeAttribute('src');
      pending.delete(index);
    });
    pending.set(index, { promise, cancel });
    return promise;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const { cancel } of pending.values()) cancel();
    pending.clear();
    for (const frame of frames.values()) frame.width = frame.height = 0;
    frames.clear();
    published.clear();
  }

  async function preload({ staticOnly = false } = {}) {
    if (disposed) return { status: 'cancelled' };
    const indices = staticOnly ? [3] : [0, 1, 2, 3, 4, 5, 6];
    try {
      await Promise.all(indices.map(load));
      if (disposed) return { status: 'cancelled' };
      indices.forEach(index => published.add(index));
      return { status: 'ready', width: 1024, height };
    } catch (error) {
      if (disposed) return { status: 'cancelled' };
      dispose();
      throw error;
    }
  }

  return { preload, getFrame: index => published.has(index) ? frames.get(index) : null, dispose };
}
