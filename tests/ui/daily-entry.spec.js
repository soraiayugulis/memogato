import { test, expect } from '@playwright/test';

const entry = page => page.locator('.daily-entry');
const DAILY = 'memogato.daily.v1';
const ATTEMPTS = 'memogato.daily-attempts.v1';
const DAYS = [['eco', 'eco'], ['darkness', 'escuridão'], ['sequence', 'sequência'], ['triplet', 'trinca'], ['flash', 'flash']];

test.use({ timezoneId: 'America/Sao_Paulo' });

function dateForChallengeDay(day, hour = '10:00:00') {
  const date = String(day - 21).padStart(2, '0');
  return new Date(`2027-01-${date}T${hour}-03:00`);
}

function keyForChallengeDay(day) {
  return `2027-01-${String(day - 21).padStart(2, '0')}`;
}

async function clock(page, day = 22, hour = '10:00:00') {
  const time = dateForChallengeDay(day, hour);
  await page.clock.install({ time });
  await page.clock.pauseAt(new Date(time.getTime() + 1000));
}

async function fixture(page, interval = 450) {
  await clock(page);
  await page.goto('/tests/ui/fixtures/board.html');
  await page.evaluate(async interval => {
    const { createDailyEntryView } = await import('/src/ui/daily-entry-view.js');
    window.activations = 0;
    window.entryView = createDailyEntryView({ frameIntervalMs: interval, stretchHoldMs: 0, onActivate: () => { window.activations += 1; } });
    document.body.append(window.entryView.button);
    window.entryView.update({ visible: true, available: true, name: 'daily eco challenge', key: '2027-01-01:eco' });
  }, interval);
}

for (const interval of [450, 600]) {
  test(`REF-AC-01/02/24: ${interval} ms cycles through seven frames and preserves transparent-button focus and action`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await fixture(page, interval);
    await expect(entry(page)).toBeVisible();
    await expect(entry(page)).toHaveAttribute('data-frame', '0');
    await expect(entry(page)).toHaveAccessibleName('daily eco challenge');
    await expect(entry(page)).toHaveText('');
    await entry(page).focus();
    await page.clock.runFor(interval - 1);
    await expect(entry(page)).toHaveAttribute('data-frame', '0');
    await page.clock.runFor(1);
    await expect(entry(page)).toHaveAttribute('data-frame', '1');
    for (const index of [2, 3, 4, 5, 6, 0]) {
      await page.clock.runFor(interval);
      await expect(entry(page)).toHaveAttribute('data-frame', String(index));
      await expect(entry(page)).toBeFocused();
      if ([0, 6].includes(index)) {
        expect(await entry(page).locator('canvas').last().evaluate(canvas => {
          const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
          return data.every((value, index) => index % 4 !== 3 || value === 0);
        })).toBe(true);
      }
    }
    await entry(page).press('Enter');
    await entry(page).press('Space');
    expect(await page.evaluate(() => window.activations)).toBe(2);
    await page.evaluate(() => window.entryView.hide());
    await expect(entry(page)).toBeHidden();
    await page.clock.runFor(7 * interval);
    await expect(entry(page)).not.toHaveAttribute('data-frame', /./);
    await page.evaluate(() => window.entryView.update({ visible: true, available: true, name: 'daily eco challenge', key: '2027-01-01:eco' }));
    await expect(entry(page)).toHaveAttribute('data-frame', '0');
    await page.evaluate(() => window.entryView.dispose());
    await page.clock.runFor(interval);
    await expect(entry(page)).toHaveCount(0);
  });
}

test('REF-AC-01: normal frames keep equal intervals and frame three holds longer', async ({ page }) => {
  await clock(page);
  await page.goto('/index.html');
  const timing = await page.evaluate(async () => {
    const { DAILY_ENTRY_FRAME_INTERVAL_MS, DAILY_ENTRY_STRETCH_HOLD_MS } = await import('/src/ui/daily-entry-view.js');
    return [DAILY_ENTRY_FRAME_INTERVAL_MS, DAILY_ENTRY_STRETCH_HOLD_MS];
  });
  expect(timing).toEqual([450, 200]);
  await expect(entry(page)).toHaveAttribute('data-frame', '0');
  await page.clock.runFor(449);
  await expect(entry(page)).toHaveAttribute('data-frame', '0');
  await page.clock.runFor(1);
  await expect(entry(page)).toHaveAttribute('data-frame', '1');
  await page.clock.runFor(449);
  await expect(entry(page)).toHaveAttribute('data-frame', '1');
  await page.clock.runFor(1);
  await expect(entry(page)).toHaveAttribute('data-frame', '2');
  await page.clock.runFor(449);
  await expect(entry(page)).toHaveAttribute('data-frame', '2');
  await page.clock.runFor(1);
  await expect(entry(page)).toHaveAttribute('data-frame', '3');
  await page.clock.runFor(649);
  await expect(entry(page)).toHaveAttribute('data-frame', '3');
  await page.clock.runFor(1);
  await expect(entry(page)).toHaveAttribute('data-frame', '4');
});

test('REF-AC-01: normal frame changes replace the previous canvas without overlap', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await fixture(page, 600);
  await expect(entry(page)).toHaveAttribute('data-frame', '0');
  await page.clock.runFor(599);
  await page.clock.runFor(1);

  const canvases = entry(page).locator('canvas');
  await expect(entry(page)).toHaveAttribute('data-frame', '1');
  await expect(canvases).toHaveCount(1);
  const transition = await canvases.first().evaluate(canvas => getComputedStyle(canvas).transitionDuration);
  expect(transition).toBe('0s');
});

test('REF-AC-03/04: reduced motion requires only frame three and changes dynamically without persistent preferences', async ({ page }) => {
  const requested = [];
  page.on('request', request => { if (request.url().includes('/img/daily/')) requested.push(Number(request.url().match(/-(\d)\.png/)[1])); });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await fixture(page);
  await expect(entry(page)).toHaveAttribute('data-frame', '3');
  expect(requested).toEqual([3]);
  await page.clock.runFor(9000);
  await expect(entry(page)).toHaveAttribute('data-frame', '3');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(entry(page)).toHaveAttribute('data-frame', '0');
  expect([...new Set(requested)].sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
  await page.clock.runFor(450);
  await expect(entry(page)).toHaveAttribute('data-frame', '1');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(entry(page)).toHaveAttribute('data-frame', '3');
  await page.clock.runFor(9000);
  await expect(entry(page)).toHaveAttribute('data-frame', '3');
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});

test('REF-AC-04/24: late decode and interval callbacks cannot publish a hidden, replaced or disposed entry', async ({ page }) => {
  await clock(page);
  await page.goto('/tests/ui/fixtures/board.html');
  await page.evaluate(async () => {
    const { createDailyEntryView } = await import('/src/ui/daily-entry-view.js');
    window.loads = [];
    window.ticks = [];
    window.disposals = 0;
    window.cleared = [];
    window.mediaRemoved = 0;
    window.entryView = createDailyEntryView({
      motionQuery: { matches: false, addEventListener() {}, removeEventListener() { window.mediaRemoved += 1; } },
      createFrames: () => ({
        preload: () => new Promise(resolve => window.loads.push(resolve)),
        getFrame() { const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 624; return canvas; },
        dispose() { window.disposals += 1; }
      }),
      setTimeout(callback, delay) { window.ticks.push({ callback, delay }); return callback; },
      clearTimeout(callback) { window.cleared.push(callback); }
    });
    document.body.append(window.entryView.button);
    window.showEntry = key => window.entryView.update({ visible: true, available: true, name: key, key });
    window.showEntry('old');
    window.entryView.hide();
    window.showEntry('new');
    window.loads[0]({ status: 'ready' });
  });
  await expect(entry(page)).toBeHidden();
  await page.evaluate(() => window.loads[1]({ status: 'ready' }));
  await expect(entry(page)).toHaveAttribute('data-frame', '0');
  await page.evaluate(() => { window.entryView.hide(); window.showEntry('new'); window.ticks[0].callback(); });
  await expect(entry(page)).toHaveAttribute('data-frame', '0');
  await page.evaluate(() => { window.entryView.dispose(); window.ticks.forEach(({ callback }) => callback()); window.showEntry('obsolete'); });
  await expect(entry(page)).toHaveCount(0);
  expect(await page.evaluate(() => window.disposals)).toBe(2);
  expect(await page.evaluate(() => window.cleared.length)).toBeGreaterThanOrEqual(1);
  expect(await page.evaluate(() => window.mediaRemoved)).toBe(1);
});

for (const reducedMotion of ['reduce', 'no-preference']) {
  test.describe(`required image failure ${reducedMotion}`, () => {
    test.use({ reducedMotion });
    test('REF-AC-05: no fallback text, frame or residual hit area is published', async ({ page }) => {
      await clock(page);
      await page.route('**/img/daily/daily-yarn-ball-3.png', route => route.abort());
      const failed = page.waitForEvent('requestfailed', request => request.url().includes('daily-yarn-ball-3.png'));
      await page.goto('/index.html');
      await failed;
      await expect(entry(page)).toBeHidden();
      await expect(entry(page).locator('canvas')).toHaveCount(0);
      await expect(entry(page)).toHaveText('');
      await entry(page).dispatchEvent('click');
      await expect(page.locator('.modal-challenge-instructions')).toBeHidden();
      expect(await page.evaluate(keys => keys.map(key => localStorage.getItem(key)), [DAILY, ATTEMPTS])).toEqual([null, null]);
    });
  });
}

for (const [index, [id, name]] of DAYS.entries()) {
  test(`REF-AC-06/08: ${id} production entry is in the modal focus scope and opens instructions without consumption`, async ({ page }) => {
    await clock(page, 22 + index);
    await page.goto('/index.html');
    await expect(entry(page)).toBeVisible();
    await expect(entry(page)).toHaveAccessibleName(`desafio ${name}`);
    expect(await entry(page).evaluate(button => button.closest('[role="dialog"]')?.getAttribute('aria-modal') === 'true'
      && Boolean(button.closest('.modal-start')) && !button.closest('[inert]'))).toBe(true);
    await page.locator('.modal-start .modal-title').focus();
    for (let index = 0; index < 4; index += 1) await page.keyboard.press('Tab');
    await expect(entry(page)).toBeFocused();
    expect(await entry(page).evaluate(button => getComputedStyle(button).outlineStyle)).not.toBe('none');
    await page.keyboard.press(index % 2 ? 'Space' : 'Enter');
    await expect(entry(page)).toBeHidden();
    await expect(page.locator('.modal-challenge-instructions')).toBeVisible();
    expect(await page.evaluate(keys => keys.map(key => localStorage.getItem(key)), [DAILY, ATTEMPTS])).toEqual([null, null]);
    await page.keyboard.press('Escape');
    await expect(entry(page)).toBeFocused();
    await expect(entry(page)).toBeVisible();
    await page.locator('.modal-start').getByRole('button', { name: 'meus recordes', exact: true }).click();
    await expect(entry(page)).toBeHidden();
  });

  test(`REF-AC-06/14: completed ${id} hides its production entry without a disabled or textual replacement`, async ({ page }) => {
    await clock(page, 22 + index);
    const dateKey = keyForChallengeDay(22 + index);
    await page.addInitScript(({ key, id, dateKey }) => localStorage.setItem(key, JSON.stringify({ version: 1, completions: {
      [dateKey]: { challengeId: id, ruleVersion: 1 }
    } })), { key: DAILY, id, dateKey });
    await page.goto('/index.html');
    await expect(entry(page)).toBeHidden();
    await expect(page.locator('.modal-start').getByRole('button')).toHaveCount(3);
    await expect(page.locator('.modal-start')).not.toContainText('concluído hoje');
  });
}

for (const [id, day] of [['sequence', 24], ['flash', 26]]) {
  test(`REF-AC-06/14: exhausted ${id} hides the entry and Back falls back to a visible action`, async ({ page }) => {
    await clock(page, day);
    await page.goto('/index.html');
    await entry(page).click();
    const dateKey = keyForChallengeDay(day);
    await page.evaluate(({ key, id, dateKey }) => localStorage.setItem(key, JSON.stringify({ version: 1, attempts: {
      [dateKey]: { challengeId: id, used: 3 }
    } })), { key: ATTEMPTS, id, dateKey });
    await page.keyboard.press('Escape');
    await expect(entry(page)).toBeHidden();
    await expect(page.locator('.modal-start').getByRole('button', { name: 'começar', exact: true })).toBeFocused();
    await expect(page.locator('.modal-start')).not.toContainText('Sem tentativas');
  });
}

test('REF-AC-04/06: hidden-page return revalidates the current offer and consecutive midnights stay scheduled', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await clock(page, 22, '23:59:58');
  await page.addInitScript(() => Object.defineProperty(document, 'hidden', { configurable: true, get: () => Boolean(window.pageHidden) }));
  await page.goto('/index.html');
  await expect(entry(page)).toHaveAccessibleName('desafio eco');
  await page.evaluate(() => { window.pageHidden = true; document.dispatchEvent(new Event('visibilitychange')); });
  await page.clock.runFor(1000);
  await expect(entry(page)).toBeHidden();
  await page.clock.runFor(86400000);
  await page.evaluate(() => { window.pageHidden = false; document.dispatchEvent(new Event('visibilitychange')); });
  await expect(entry(page)).toBeVisible();
  await expect(entry(page)).toHaveAccessibleName('desafio sequência');
  await expect(entry(page)).toHaveAttribute('data-frame', '3');
  expect(await page.evaluate(keys => keys.map(key => localStorage.getItem(key)), [DAILY, ATTEMPTS])).toEqual([null, null]);
});

test('REF-AC-06: dev keeps four textual alternate buttons and the main animated bypass', async ({ page }) => {
  await clock(page);
  await page.goto('/index.html?dev=1');
  await expect(entry(page)).toBeVisible();
  await expect(page.locator('.challenge-fab--alt')).toHaveCount(4);
  await expect(page.locator('.challenge-fab--alt')).toHaveText(['desafio escuridão', 'desafio sequência', 'desafio trinca', 'desafio flash']);
  await expect(entry(page)).toHaveText('');
});

for (const viewport of [{ width: 360, height: 640 }, { width: 375, height: 667 }, { width: 667, height: 375 }]) {
  test(`REF-AC-07/08: proportional lower-right entry clears actions and credits at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await clock(page);
    await page.goto('/index.html');
    await expect(entry(page)).toBeVisible();
    const box = await entry(page).boundingBox();
    const footer = await page.locator('.site-footer').boundingBox();
    expect(box.x + box.width).toBeCloseTo(viewport.width, 0);
    if (viewport.width < 600) expect(box.width).toBe(242);
    expect(box.y + box.height).toBeLessThanOrEqual(footer.y - 8);
    expect(box.width / box.height).toBeCloseTo(744 / 304, 2);
    for (const action of await page.locator('.modal-start .modal-actions button').all()) {
      const target = await action.boundingBox();
      expect(box.x < target.x + target.width && box.x + box.width > target.x
        && box.y < target.y + target.height && box.y + box.height > target.y).toBe(false);
    }
  });
}

for (const viewport of [
  { width: 320, height: 480 },
  { width: 360, height: 640 },
  { width: 375, height: 667 },
  { width: 667, height: 375 }
]) {
  for (const scale of [100, 200]) {
    test(`REF-AC-23: centered start dialog and larger unobscured MemoGato title at ${viewport.width}x${viewport.height}, ${scale}%`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await clock(page);
      await page.goto('/index.html');
      await expect(entry(page)).toBeVisible();
      if (scale !== 100) await page.addStyleTag({ content: `html { font-size: ${scale}%; }` });
      const bounds = await page.evaluate(() => {
        const box = selector => {
          const { x, y, width, height } = document.querySelector(selector).getBoundingClientRect();
          return { x, y, width, height, right: x + width, bottom: y + height };
        };
        const titleStyle = getComputedStyle(document.querySelector('.game-title'));
        return {
          panel: box('.modal-start .modal-panel'),
          title: box('.game-title'),
          entry: box('.daily-entry'),
          viewport: { width: innerWidth, height: innerHeight },
          documentWidth: document.documentElement.scrollWidth,
          fontSize: parseFloat(titleStyle.fontSize),
          titleOpacity: parseFloat(titleStyle.opacity),
          titleColor: titleStyle.color,
          titleZIndex: Number(titleStyle.zIndex),
          overlayZIndex: Number(getComputedStyle(document.querySelector('.modal-start')).zIndex)
        };
      });
      expect(Math.abs(bounds.panel.y + bounds.panel.height / 2 - bounds.viewport.height / 2)).toBeLessThanOrEqual(1);
      const minTitleFontSize = viewport.width <= 500
        ? Math.min(72, viewport.width * 0.2)
        : scale === 100 ? 60 : 68;
      expect(bounds.fontSize).toBeGreaterThanOrEqual(minTitleFontSize);
      expect(bounds.titleOpacity).toBe(1);
      expect(bounds.titleColor).toBe('rgb(0, 0, 0)');
      expect(bounds.titleZIndex).toBeGreaterThan(bounds.overlayZIndex);
      const minTitleTop = viewport.height <= 500
        ? viewport.width <= 500 ? 14 : 6
        : viewport.width <= 500 && viewport.height <= 650 ? 60 : 70;
      expect(bounds.title.y).toBeGreaterThanOrEqual(minTitleTop);
      expect(bounds.title.bottom, JSON.stringify(bounds)).toBeLessThanOrEqual(bounds.panel.y);
      expect(bounds.title.right).toBeLessThanOrEqual(bounds.viewport.width);
      expect(bounds.title.bottom).toBeLessThan(bounds.entry.y);
      expect(bounds.documentWidth).toBeLessThanOrEqual(bounds.viewport.width + 1);
    });
  }
}

test.describe('English accessible entry', () => {
  test.use({ locale: 'en' });
  test('REF-AC-08: localized name replaces visual text without live canvas announcements', async ({ page }) => {
    await clock(page);
    await page.goto('/index.html');
    await expect(entry(page)).toBeVisible();
    await expect(entry(page)).toHaveAccessibleName('eco challenge');
    await expect(entry(page)).toHaveText('');
    await expect(entry(page).locator('canvas')).toHaveAttribute('aria-hidden', 'true');
    await expect(entry(page).locator('[aria-live], [role="status"]')).toHaveCount(0);
  });
});

test('REF-AC-05/06: storage failure retains the entry and admission error without charging', async ({ page }) => {
  await clock(page, 26);
  await page.addInitScript(key => {
    const get = Storage.prototype.getItem;
    const set = Storage.prototype.setItem;
    window.attemptWrites = 0;
    Storage.prototype.getItem = function (name) {
      if (name === key) throw new Error('read unavailable');
      return get.call(this, name);
    };
    Storage.prototype.setItem = function (name, value) {
      if (name === key) window.attemptWrites += 1;
      return set.call(this, name, value);
    };
  }, ATTEMPTS);
  await page.goto('/index.html');
  await expect(entry(page)).toBeVisible();
  await entry(page).click();
  await expect(page.locator('.challenge-notice')).toBeVisible();
  await expect(page.locator('.modal-challenge-instructions')).toBeHidden();
  expect(await page.evaluate(() => window.attemptWrites)).toBe(0);
});

test('REF-AC-01/05: normal animation is not published until the seventh required frame decodes', async ({ page }) => {
  let release;
  let held = false;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/img/daily/daily-yarn-ball-6.png', async route => {
    held = true;
    await gate;
    await route.continue();
  });
  await fixture(page);
  await expect.poll(() => held).toBe(true);
  await page.clock.runFor(900);
  await expect(entry(page)).toBeHidden();
  await expect(entry(page).locator('canvas')).toHaveCount(0);
  release();
  await expect(entry(page)).toBeVisible();
  await expect(entry(page)).toHaveAttribute('data-frame', '0');
});

test('REF-AC-04/24: pagehide stops animation and pageshow revalidates and restarts at zero', async ({ page }) => {
  await clock(page);
  await page.goto('/index.html');
  await expect(entry(page)).toHaveAttribute('data-frame', '0');
  await page.clock.runFor(600);
  await expect(entry(page)).toHaveAttribute('data-frame', '1');
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await expect(entry(page)).toBeHidden();
  await page.clock.runFor(900);
  await expect(entry(page)).not.toHaveAttribute('data-frame', /./);
  await page.evaluate(() => window.dispatchEvent(new Event('pageshow')));
  await expect(entry(page)).toHaveAttribute('data-frame', '0');
  await page.clock.runFor(600);
  await expect(entry(page)).toHaveAttribute('data-frame', '1');
});

test('REF-AC-06/24: an already queued midnight callback cannot rearm the disposed app', async ({ page }) => {
  await clock(page);
  await page.goto('/tests/ui/fixtures/board.html');
  const timers = await page.evaluate(async () => {
    const { createApp } = await import('/src/app/app.js');
    const callbacks = [];
    window.setTimeout = callback => { callbacks.push(callback); return callbacks.length; };
    window.clearTimeout = () => {};
    const app = createApp();
    app.dispose();
    callbacks[0]();
    return callbacks.length;
  });
  expect(timers).toBe(1);
  await expect(entry(page)).toHaveCount(0);
});
