import { test, expect } from '@playwright/test';
import { pairGroups, cardIdentities } from './pairs.js';

const status = page => page.locator('.challenge-status');
const field = (page, name) => status(page).locator(`[data-metric="${name}"]`);
const cards = page => page.locator('.memory-card');

async function clock(page) {
  const time = new Date(2026, 11, 26, 10);
  await page.clock.install({ time });
  await page.clock.pauseAt(time);
}

async function start(page, id, locale = 'pt-BR') {
  await clock(page);
  await page.goto(`/index.html?challenge=${id}`);
  await expect(status(page)).toBeHidden();
  await page.locator('.challenge-fab:not(.challenge-fab--alt)').click();
  await page.locator('.modal-challenge-instructions').getByRole('button', { name: locale === 'en' ? 'start' : 'começar', exact: true }).click();
  await expect(status(page)).toBeVisible();
}

async function fixture(page, locale = 'pt-BR') {
  await clock(page);
  await page.goto('/tests/ui/fixtures/board.html');
  await page.evaluate(async locale => {
    const { createChallengeStatusView } = await import('/src/ui/challenge-status-view.js');
    const { createI18n } = await import('/src/i18n/i18n.js');
    window.statusView = createChallengeStatusView({ t: createI18n(locale).t });
    document.body.append(window.statusView.root);
    window.model = { attempt: 2, limit: 3, moves: 10, timeMs: 45000, penaltyMs: 0 };
  }, locale);
}

for (const locale of ['pt-BR', 'en']) {
  for (const limit of [null, 3]) {
    test(`REF-AC-09/13: ${locale} ${limit ?? 'unlimited'} status has exactly three ordered fields and no live clock`, async ({ page }) => {
      await fixture(page, locale);
      await page.evaluate(limit => window.statusView.render({ ...window.model, limit }), limit);
      const labels = locale === 'en' ? ['attempts', 'moves', 'time'] : ['tentativas', 'movimentos', 'tempo'];
      await expect(status(page)).toHaveText(`${labels[0]}: 2${limit ? '/3' : ''} - ${labels[1]}: 10 - ${labels[2]}: 00:45`);
      expect(await status(page).locator('[data-metric]').evaluateAll(elements => elements.map(element => element.dataset.metric)))
        .toEqual(['attempts', 'moves', 'time']);
      await expect(status(page)).toHaveAttribute('aria-live', 'off');
      await expect(status(page).locator('[role="status"], [aria-live="polite"]')).toHaveCount(0);
      await page.evaluate(() => window.statusView.render({ ...window.model, timeMs: 3660000 }));
      await expect(field(page, 'time')).toContainText('61:00');
    });
  }

  for (const id of ['eco', 'darkness', 'sequence', 'triplet', 'flash']) {
    test.describe(`${locale} ${id} common status`, () => {
      test.use({ locale });
      test('REF-AC-09/17: one shared status precedes cards and operational phases remain separate', async ({ page }) => {
        await start(page, id, locale);
        const labels = locale === 'en' ? ['attempts', 'moves', 'time'] : ['tentativas', 'movimentos', 'tempo'];
        await expect(status(page)).toHaveCount(1);
        await expect(status(page)).toHaveText(`${labels[0]}: 1${['sequence', 'flash'].includes(id) ? '/3' : ''} - ${labels[1]}: 0 - ${labels[2]}: 00:00`);
        await expect(page.locator('.sequence-metrics, .flash-metrics, .flash-stage, .flash-progress')).toHaveCount(0);
        const title = await page.locator('.game-title').boundingBox();
        const bar = await status(page).boundingBox();
        expect(bar.y).toBeGreaterThanOrEqual(title.y + title.height);
        if (id !== 'flash') {
          const card = await cards(page).first().boundingBox();
          expect(Math.abs(card.width - card.height)).toBeLessThanOrEqual(1);
          expect(bar.y + bar.height).toBeLessThanOrEqual(card.y);
        }
        if (id === 'sequence') {
          const targets = page.locator('.sequence-targets');
          await expect(targets.locator('li')).toHaveCount(3);
          const bounds = await targets.boundingBox();
          expect(bounds.y + bounds.height).toBeLessThanOrEqual(bar.y);
          expect(await status(page).evaluate(element => element.contains(document.querySelector('.sequence-targets')))).toBe(false);
        }
        if (id === 'flash') {
          await expect(page.locator('.flash-phase')).toHaveAttribute('role', 'status');
          await page.clock.runFor(3000);
          await expect(page.locator('.flash-phase')).toHaveText(locale === 'en' ? 'watch out!' : 'observe!');
          await expect(field(page, 'time')).toContainText('00:00');
          await page.clock.runFor(3400);
          await expect(page.locator('.flash-phase')).toHaveText(locale === 'en' ? 'your turn!' : 'sua vez!');
          expect(await status(page).evaluate(element => element.contains(document.querySelector('.flash-phase')))).toBe(false);
        } else {
          await page.clock.runFor(5000);
          await expect(field(page, 'time')).toContainText('00:00');
        }
      });
    });
  }
}

for (const reducedMotion of ['no-preference', 'reduce']) {
  test.describe(`penalty feedback ${reducedMotion}`, () => {
    test.use({ reducedMotion });
    test('REF-AC-16: one 400 ms highlight per increase, with static bold under reduced motion', async ({ page }) => {
      await fixture(page);
      await page.evaluate(() => window.statusView.render(window.model));
      await page.evaluate(() => window.statusView.render({ ...window.model, timeMs: 65000, penaltyMs: 20000 }));
      const time = field(page, 'time');
      await expect(time).toHaveText('tempo: 01:05');
      await expect(time).toHaveClass(/challenge-status-time--penalty/);
      await expect(time).toHaveCSS('font-weight', '700');
      await expect(time).toHaveCSS('animation-name', reducedMotion === 'reduce' ? 'none' : 'challenge-penalty');
      await page.clock.runFor(200);
      await page.evaluate(() => window.statusView.render({ ...window.model, timeMs: 65000, penaltyMs: 20000 }));
      await page.setViewportSize({ width: 420, height: 700 });
      await page.clock.runFor(199);
      await expect(time).toHaveClass(/challenge-status-time--penalty/);
      await page.clock.runFor(1);
      await expect(time).not.toHaveClass(/challenge-status-time--penalty/);
      await expect(time).toHaveText('tempo: 01:05');
      await page.evaluate(() => window.statusView.render({ ...window.model, timeMs: 85000, penaltyMs: 40000 }));
      await expect(time).toHaveClass(/challenge-status-time--penalty/);
      await page.evaluate(() => window.statusView.reset());
      await expect(status(page)).toBeHidden();
      await page.clock.runFor(400);
      await page.evaluate(() => window.statusView.render(window.model));
      await expect(time).not.toHaveClass(/challenge-status-time--penalty/);
      await page.evaluate(() => window.statusView.dispose());
      await page.clock.runFor(400);
      await page.evaluate(() => window.statusView.render(window.model));
      await expect(status(page)).toHaveCount(0);
    });
  });
}

test('REF-AC-16: a second penalty restarts the visual animation rather than extending an old pulse', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await fixture(page);
  const restarted = await page.evaluate(() => {
    const time = window.statusView.root.querySelector('[data-metric="time"]');
    window.statusView.render({ ...window.model, penaltyMs: 20000 });
    const previous = time.getAnimations()[0];
    previous.pause();
    previous.currentTime = 200;
    window.statusView.render({ ...window.model, penaltyMs: 40000 });
    const next = time.getAnimations()[0];
    return next !== previous && next.playState === 'running';
  });
  expect(restarted).toBe(true);
  await page.clock.runFor(399);
  await expect(field(page, 'time')).toHaveClass(/challenge-status-time--penalty/);
  await page.clock.runFor(1);
  await expect(field(page, 'time')).not.toHaveClass(/challenge-status-time--penalty/);
});

test('REF-AC-16/24: stale feedback callbacks cannot clear the next round highlight', async ({ page }) => {
  await fixture(page);
  const result = await page.evaluate(async () => {
    window.statusView.dispose();
    const { createChallengeStatusView } = await import('/src/ui/challenge-status-view.js');
    const callbacks = [];
    const view = createChallengeStatusView({ t: key => key, setTimeout: callback => { callbacks.push(callback); return callback; }, clearTimeout() {} });
    view.render({ ...window.model, penaltyMs: 20000 });
    const old = callbacks[0];
    view.reset();
    view.render({ ...window.model, penaltyMs: 20000 });
    old();
    const preserved = view.root.querySelector('[data-metric="time"]').classList.contains('challenge-status-time--penalty');
    callbacks[1]();
    const cleared = !view.root.querySelector('[data-metric="time"]').classList.contains('challenge-status-time--penalty');
    view.dispose();
    return { preserved, cleared };
  });
  expect(result).toEqual({ preserved: true, cleared: true });
});

for (const id of ['eco', 'darkness', 'triplet']) {
  test(`REF-AC-09/12/15: ${id} moves, pause, restart and reentry update the common status`, async ({ page }) => {
    await start(page, id);
    const [group] = await pairGroups(page);
    await cards(page).nth(group[0]).dispatchEvent('click');
    await page.clock.runFor(1000);
    await expect(field(page, 'time')).toHaveText('tempo: 00:01');
    await expect(field(page, 'moves')).toHaveText('movimentos: 0');
    for (const index of group.slice(1)) await cards(page).nth(index).dispatchEvent('click');
    await expect(field(page, 'moves')).toHaveText('movimentos: 1');
    await page.locator('.game-controls').getByRole('button', { name: 'reiniciar', exact: true }).click();
    await page.clock.runFor(5000);
    await page.locator('.modal-confirm').getByRole('button', { name: 'cancelar', exact: true }).click();
    await expect(field(page, 'time')).toHaveText('tempo: 00:01');
    await page.locator('.game-controls').getByRole('button', { name: 'reiniciar', exact: true }).click();
    await page.locator('.modal-confirm').getByRole('button', { name: 'reiniciar', exact: true }).click();
    await expect(status(page)).toHaveText('tentativas: 2 - movimentos: 0 - tempo: 00:00');
    await page.locator('.game-controls').getByRole('button', { name: 'desistir', exact: true }).click();
    await page.locator('.modal-confirm').getByRole('button', { name: 'desistir', exact: true }).click();
    await expect(status(page)).toBeHidden();
    for (const attempt of [3, 1]) {
      if (attempt === 1) await page.reload();
      await page.locator('.challenge-fab:not(.challenge-fab--alt)').click();
      await page.locator('.modal-challenge-instructions').getByRole('button', { name: 'começar', exact: true }).click();
      await expect(status(page)).toHaveText(`tentativas: ${attempt} - movimentos: 0 - tempo: 00:00`);
    }
  });
}

test('REF-AC-15/24: victory between ticks renders final time immediately and never revives the status', async ({ page }) => {
  await start(page, 'eco');
  const groups = await pairGroups(page);
  await page.clock.runFor(127);
  await cards(page).nth(groups[0][0]).dispatchEvent('click');
  for (const group of groups.slice(0, -1)) for (const index of group) await cards(page).nth(index).dispatchEvent('click');
  await page.clock.runFor(1000);
  await expect(field(page, 'time')).toHaveText('tempo: 00:00');
  for (const index of groups.at(-1)) await cards(page).nth(index).dispatchEvent('click');
  await expect(page.locator('.modal-eco-result')).toBeVisible();
  await expect(status(page)).toBeHidden();
  await expect(field(page, 'time')).toHaveText('tempo: 00:01');
  await expect(field(page, 'moves')).toHaveText('movimentos: 9');
  await page.clock.runFor(60000);
  await expect(field(page, 'time')).toHaveText('tempo: 00:01');
  await expect(status(page)).toBeHidden();
});

test('REF-AC-16: sequence penalty updates time immediately while keeping the ordered targets separate', async ({ page }) => {
  await start(page, 'sequence');
  const target = await page.locator('.sequence-target').nth(1).getAttribute('data-pair-id');
  const identities = await cardIdentities(page);
  for (const [index, identity] of identities.entries()) if (identity === target) await cards(page).nth(index).dispatchEvent('click');
  await expect(field(page, 'moves')).toHaveText('movimentos: 1');
  await expect(field(page, 'time')).toHaveText('tempo: 00:20');
  await expect(field(page, 'time')).toHaveClass(/challenge-status-time--penalty/);
  await expect(page.locator('.sequence-target').nth(1)).toHaveAttribute('data-status', 'violated');
  await expect(page.locator('.sequence-target[aria-current="step"]')).toHaveCount(1);
  await page.clock.runFor(400);
  await expect(field(page, 'time')).not.toHaveClass(/challenge-status-time--penalty/);
});

for (const win of [true, false]) {
  test(`REF-AC-10/15/24: flash final status has ${win ? 18 : 5} cumulative moves and stops at ${win ? 'victory' : 'failure'}`, async ({ page }) => {
    await start(page, 'flash');
    await page.clock.runFor(3000);
    for (const [stage, length] of (win ? [4, 6, 8] : [4, 6]).entries()) {
      if (stage > 0) await page.clock.runFor(900);
      const positions = [];
      for (let index = 0; index < length; index += 1) {
        positions.push(await page.locator('.flash-target.is-highlighted').getAttribute('data-position'));
        await page.clock.runFor(850);
      }
      if (!win && stage === 1) {
        const wrong = await page.locator('.flash-target').evaluateAll((targets, expected) =>
          targets.find(target => target.dataset.position !== expected).dataset.position, positions[0]);
        await page.locator(`.flash-target[data-position="${wrong}"]`).dispatchEvent('click');
      } else {
        for (const [index, position] of positions.entries()) {
          if (index > 0) await page.clock.runFor(100);
          await page.locator(`.flash-target[data-position="${position}"]`).dispatchEvent('click');
        }
      }
    }
    await expect(page.locator('.modal-eco-result')).toBeVisible();
    await expect(field(page, 'moves')).toHaveText(`movimentos: ${win ? 18 : 5}`);
    await expect(status(page)).toBeHidden();
    const time = await field(page, 'time').textContent();
    await page.clock.runFor(60000);
    await expect(field(page, 'time')).toHaveText(time);
    await expect(status(page)).toBeHidden();
  });
}
