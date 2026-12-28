import { test, expect } from '@playwright/test';
import { pairGroups, cardIdentities } from './pairs.js';

const startModal = page => page.locator('.modal-overlay.modal-start');
const fab = page => startModal(page).locator('.challenge-fab');
const cards = page => page.locator('.memory-card');
const controls = page => page.locator('.game-controls');
const confirmation = page => page.locator('.modal-confirm');
const confirmAction = (page, label) => confirmation(page).getByRole('button', { name: label, exact: true });
const resultModal = page => page.locator('.modal-overlay.modal-eco-result');

for (const locale of ['pt-BR', 'en']) {
  test.describe(`daily instructions in ${locale}`, () => {
    test.use({ locale });
    for (const { id, pairs, topics } of [{ id: 'eco', pairs: 9, topics: 2 }, { id: 'darkness', pairs: 6, topics: 1 }, { id: 'sequence', pairs: 9, topics: 3 }]) {
      test(`${id}: short text, effect-free cancellation and single confirmation`, async ({ page }, testInfo) => {
        await page.goto(`/index.html?challenge=${id}`);
        const button = fab(page);
        const instructions = page.locator('.modal-challenge-instructions');
        const begin = instructions.getByRole('button', { name: locale === 'en' ? 'start' : 'começar', exact: true });
        const back = instructions.getByRole('button', { name: locale === 'en' ? 'back' : 'voltar', exact: true });
        const saved = () => page.evaluate(() => ['memogato.daily.v1', 'memogato.daily-attempts.v1'].map(key => localStorage.getItem(key)));
        const before = await saved();
        await button.click();
        await expect(instructions).toBeVisible();
        await expect(cards(page)).toHaveCount(0);
        await expect(controls(page)).toBeHidden();
        await expect(instructions.getByRole('dialog')).toHaveAccessibleName(new RegExp(locale === 'en' ? 'challenge' : 'desafio', 'i'));
        const copy = {
          'pt-BR': {
            eco: 'encontre os pares, mas esteja atento, as cartas gostam de mudar de lugar...',
            darkness: 'luzes apagadas! encontre os pares nessa escuridão!',
            sequence: 'qualquer par é aceito, se a sequência for seguida corretamente. tenha cuidado, pares fora da ordem causam penalidade no tempo de jogo'
          },
          en: {
            eco: 'find the pairs, but be aware, the cards like to change their places...',
            darkness: 'lights out! find the pairs in this darkness!',
            sequence: 'any match is accepted, if the sequence is followed correctly. be careful, matches out of order cause game time penalties'
          }
        }[locale][id];
        await expect(instructions.locator('.modal-body > p')).toHaveText(copy);
        await expect(instructions.locator('ul, li')).toHaveCount(0);
        const text = await instructions.locator('.modal-body').innerText();
        expect(text.length).toBeLessThan(280);
        expect(await saved()).toEqual(before);
        await expect(begin).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(back).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(begin).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(button).toBeFocused();
        expect(await saved()).toEqual(before);
        await button.click();
        await back.click();
        await expect(button).toBeFocused();
        expect(await saved()).toEqual(before);
        await button.click();
        for (const viewport of [{ width: 360, height: 640 }, { width: 375, height: 667 }, { width: 667, height: 375 }]) {
          await page.setViewportSize(viewport);
          for (const size of ['100%', '200%']) {
            await page.evaluate(size => { document.documentElement.style.fontSize = size; }, size);
            expect(await instructions.locator('.modal-panel').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
            await back.scrollIntoViewIfNeeded();
            await expect(back).toBeInViewport();
            await begin.scrollIntoViewIfNeeded();
            await expect(begin).toBeInViewport();
          }
        }
        await page.screenshot({ path: testInfo.outputPath('instructions-landscape-200.png'), fullPage: true });
        await begin.evaluate(button => { button.click(); button.click(); });
        await expect(cards(page)).toHaveCount(pairs * 2);
        await expect(instructions).toBeHidden();
        const after = await saved();
        expect(after[0]).toBe(before[0]);
        if (id === 'sequence') {
          expect(Object.values(JSON.parse(after[1]).attempts).map(entry => entry.used)).toEqual([1]);
        } else expect(after[1]).toBe(before[1]);
      });
    }
  });
}

test('dev instructions follow the selected challenge and return focus to the origin shortcut', async ({ page }) => {
  await page.goto('/index.html?dev=1&challenge=sequence');
  const instructions = page.locator('.modal-challenge-instructions');
  const eco = startModal(page).getByRole('button', { name: 'desafio eco', exact: true });
  await eco.click();
  await expect(instructions.getByRole('dialog')).toHaveAccessibleName('desafio eco');
  await expect(instructions.locator('.modal-body')).toContainText('cartas gostam de mudar de lugar');
  await instructions.getByRole('button', { name: 'voltar', exact: true }).click();
  await expect(eco).toBeFocused();
  await startModal(page).getByRole('button', { name: 'desafio escuridão', exact: true }).click();
  await expect(instructions.getByRole('dialog')).toHaveAccessibleName('desafio escuridão');
  await expect(instructions.locator('.modal-body > p')).toHaveText('luzes apagadas! encontre os pares nessa escuridão!');
  await instructions.getByRole('button', { name: 'começar', exact: true }).click();
  await expect(cards(page)).toHaveCount(12);
});

test('instructions revalidate offer and completion before preparing the round', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 0, 1, 23, 59) });
  const fronts = [];
  page.on('request', request => {
    if (/memogato-(black|white)-[a-l]\.jpeg/.test(request.url())) fronts.push(request.url());
  });
  await page.goto('/index.html');
  await fab(page).click();
  const instructions = page.locator('.modal-challenge-instructions');
  await expect(instructions).toBeVisible();
  await page.clock.setFixedTime(new Date(2026, 0, 2, 0, 1));
  await instructions.getByRole('button', { name: 'começar', exact: true }).click();
  await expect(startModal(page)).toBeVisible();
  await expect(startModal(page).locator('.challenge-notice')).toContainText('mudou');
  expect(fronts).toEqual([]);
  await fab(page).click();
  await page.evaluate(() => {
    localStorage.setItem('memogato.daily.v1', JSON.stringify({ version: 1, completions: { '2026-01-02': { challengeId: 'darkness', ruleVersion: 1 } } }));
  });
  await instructions.getByRole('button', { name: 'começar', exact: true }).click();
  await expect(fab(page)).toBeHidden();
  await expect(cards(page)).toHaveCount(0);
  expect(fronts).toEqual([]);
});

async function startEco(page) {
  await page.goto('/index.html?challenge=eco');
  await expect(fab(page)).toBeVisible();
  await fab(page).click();
  await beginChallenge(page);
  await expect(cards(page)).toHaveCount(18);
  await expect(controls(page)).toBeVisible();
}

async function beginChallenge(page) {
  await page.locator('.modal-challenge-instructions').getByRole('button', { name: /^(começar|start)$/ }).click();
}

async function finishEco(page, groups) {
  for (const [first, second] of groups) {
    await cards(page).nth(first).dispatchEvent('click');
    await cards(page).nth(second).dispatchEvent('click');
    await page.clock.runFor(1600);
  }
  await expect(resultModal(page)).toBeVisible();
}

function todayKeySeed() {
  return `(() => {
    const d = new Date();
    const key = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
    localStorage.setItem('memogato.daily.v1', JSON.stringify({ version: 1, completions: { [key]: { challengeId: 'eco', ruleVersion: 1 } } }));
  })()`;
}

test('enabled FAB reports the available challenge and sits after the existing actions', async ({ page }) => {
  await page.goto('/index.html?challenge=eco');
  await expect(fab(page)).toBeVisible();
  await expect(fab(page)).toBeEnabled();
  await expect(fab(page)).toHaveAccessibleName('desafio eco');
  const buttons = startModal(page).getByRole('button');
  await expect(startModal(page).locator('.modal-button')).toHaveCount(3);
  const order = await buttons.evaluateAll(elements => elements.map(button => button.classList.contains('daily-entry')));
  expect(order).toEqual([false, false, false, true]);
  const box = await fab(page).boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
});

test('completed day hides the entry and removes it from sequential navigation', async ({ page }) => {
  await page.addInitScript(todayKeySeed());
  await page.goto('/index.html?challenge=eco');
  await expect(fab(page)).toBeHidden();
  await expect(fab(page)).toHaveText('');
  await expect(cards(page)).toHaveCount(0);
});

test('confirming instructions starts an eco round with 18 cards on a resolved complete grid', async ({ page }) => {
  await startEco(page);
  await expect(startModal(page)).toBeHidden();
  const grid = await page.locator('.memory-game').evaluate(async el => {
    const { resolveGridLayout } = await import('/src/shared/grid-layout.js');
    const expected = resolveGridLayout({
      cardCount: el.querySelectorAll('.memory-card').length,
      width: el.clientWidth,
      height: el.clientHeight
    });
    return {
      cols: Number(el.style.getPropertyValue('--grid-cols')),
      rows: Number(el.style.getPropertyValue('--grid-rows')),
      expected
    };
  });
  expect(grid.cols).toBe(grid.expected.columns);
  expect(grid.rows).toBe(grid.expected.rows);
  const groups = await pairGroups(page);
  expect(groups).toHaveLength(9);
  for (const group of groups) expect(group).toHaveLength(2);
});

test('double-tapping the FAB starts only one session', async ({ page }) => {
  await page.goto('/index.html?challenge=eco');
  await fab(page).dispatchEvent('click');
  await fab(page).dispatchEvent('click');
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(cards(page)).toHaveCount(0);
  await beginChallenge(page);
  await expect(cards(page)).toHaveCount(18);
});

test('ECO-AC-24: mismatch observes 1000ms, moves/closes and swaps on resolution', async ({ page }) => {
  await page.clock.install();
  await startEco(page);
  const groups = await pairGroups(page);
  const [first] = groups[0];
  const other = groups[1][0];
  const before = await cardIdentities(page);

  await cards(page).nth(first).dispatchEvent('click');
  await cards(page).nth(other).dispatchEvent('click');

  const classes = () => page.locator('.memory-card').evaluateAll(els => els.map(el => el.className));

  await page.clock.runFor(900);
  expect((await classes())[first]).toContain('flip');
  expect((await classes())[other]).toContain('flip');
  expect(await cardIdentities(page)).toEqual(before);

  await page.clock.runFor(100);
  expect((await classes())[first]).not.toContain('flip');
  expect((await classes())[first]).toContain('eco-swapping');
  expect(await cardIdentities(page)).toEqual(before);

  const third = groups[2][0];
  await cards(page).nth(third).dispatchEvent('click');
  expect((await classes())[third]).not.toContain('flip');

  await page.clock.runFor(500);
  const after = await cardIdentities(page);
  expect(after[first]).toBe(before[other]);
  expect(after[other]).toBe(before[first]);
  for (let i = 0; i < before.length; i += 1) {
    if (i !== first && i !== other) expect(after[i]).toBe(before[i]);
  }
  expect((await classes()).every(c => !c.includes('flip'))).toBe(true);

  await cards(page).nth(third).dispatchEvent('click');
  expect((await classes())[third]).toContain('flip');
});

test('ECO-AC-15: reduced motion closes/swaps in 1000ms and releases only at 1500ms', async ({ page }) => {
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await startEco(page);
  const groups = await pairGroups(page);
  const [first] = groups[0];
  const other = groups[1][0];

  await cards(page).nth(first).dispatchEvent('click');
  await cards(page).nth(other).dispatchEvent('click');
  await page.clock.runFor(1100);
  expect(await page.locator('.memory-card.flip').count()).toBe(0);

  const third = groups[2][0];
  await cards(page).nth(third).dispatchEvent('click');
  expect(await cards(page).nth(third).evaluate(el => el.className)).not.toContain('flip');

  await page.clock.runFor(500);
  await cards(page).nth(third).dispatchEvent('click');
  expect(await cards(page).nth(third).evaluate(el => el.className)).toContain('flip');
});

test('eco match uses conventional feedback and keeps the pair open', async ({ page }) => {
  await startEco(page);
  const [[first, second]] = await pairGroups(page);
  await cards(page).nth(first).dispatchEvent('click');
  await cards(page).nth(second).dispatchEvent('click');
  await expect(cards(page).nth(first)).toHaveClass(/flip/);
  await expect(cards(page).nth(second)).toHaveClass(/flip/);
  await expect(page.locator('.memory-card.matched')).toHaveCount(2);
});

test('eco restart restores the initial face-down board', async ({ page }) => {
  await page.clock.install();
  await startEco(page);
  const initial = await cardIdentities(page);
  await cards(page).first().dispatchEvent('click');
  await controls(page).getByRole('button', { name: 'reiniciar' }).click();
  await confirmAction(page, 'reiniciar').click();
  await expect(cards(page)).toHaveCount(18);
  await expect(page.locator('.memory-card.flip')).toHaveCount(0);
  expect(await cardIdentities(page)).toEqual(initial);
  await page.clock.runFor(3000);
  await expect(page.locator('.memory-card.flip')).toHaveCount(0);
});

test('giving up on eco returns to start without writing completion or rankings', async ({ page }) => {
  await startEco(page);
  await cards(page).first().click();
  await controls(page).getByRole('button', { name: 'desistir' }).click();
  await confirmAction(page, 'desistir').click();
  await expect(startModal(page)).toBeVisible();
  await expect(cards(page)).toHaveCount(0);
  await expect(fab(page)).toBeVisible();
  expect(await page.evaluate(() => [
    localStorage.getItem('memogato.daily.v1'),
    localStorage.getItem('memogato.rankings'),
    localStorage.getItem('memogato.progress.v1')
  ])).toEqual([null, null, null]);
});

test('win writes the day, shows summary and hides the entry; rankings and achievements intact', async ({ page }) => {
  await page.clock.install();
  await startEco(page);
  await finishEco(page, await pairGroups(page));

  await expect(resultModal(page).locator('.modal-title')).toHaveText('isso foi incrível!');
  const body = await resultModal(page).locator('.modal-body').textContent();
  expect(body).toContain('movimentos');
  expect(body).toMatch(/\d{2}:\d{2}/);

  await resultModal(page).getByRole('button', { name: 'voltar' }).click();
  await expect(startModal(page)).toBeVisible();
  await expect(fab(page)).toBeHidden();
  await expect(fab(page)).toHaveText('');
  await expect(startModal(page).getByRole('button', { name: 'começar', exact: true })).toBeFocused();

  const daily = await page.evaluate(() => {
    const d = new Date();
    const key = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
    return { key, raw: JSON.parse(localStorage.getItem('memogato.daily.v1')) };
  });
  expect(daily.raw).toEqual({ version: 1, completions: { [daily.key]: { challengeId: 'eco', ruleVersion: 1 } } });
  expect(await page.evaluate(() => [
    localStorage.getItem('memogato.rankings'),
    localStorage.getItem('memogato.progress.v1')
  ])).toEqual([null, null]);
});

test('persisted completion keeps the entry hidden on reopen; another date restores it', async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.addInitScript(todayKeySeed());
  await page.goto('/index.html?challenge=eco');
  await expect(fab(page)).toBeHidden();
  await context.close();

  const context2 = await browser.newContext();
  const page2 = await context2.newPage();
  await page2.addInitScript(`(() => {
    localStorage.setItem('memogato.daily.v1', JSON.stringify({ version: 1, completions: { '2000-01-01': { challengeId: 'eco', ruleVersion: 1 } } }));
  })()`);
  await page2.goto('/index.html?challenge=eco');
  await expect(fab(page2)).toBeVisible();
  await context2.close();
});

test('invalid payload stays unchanged and the summary warns of temporary memory', async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(`localStorage.setItem('memogato.daily.v1', 'invalid garbage')`);
  await startEco(page);
  await finishEco(page, await pairGroups(page));
  await expect(resultModal(page).locator('.modal-body')).toContainText(/não foi salv|memória/i);
  expect(await page.evaluate(() => localStorage.getItem('memogato.daily.v1'))).toBe('invalid garbage');
});

test('image failure on preload returns to start with a warning and preserved access', async ({ page }) => {
  await page.route('**/img/memogato-back.jpeg', route => route.abort());
  await page.goto('/index.html?challenge=eco');
  await fab(page).click();
  await beginChallenge(page);
  await expect(startModal(page)).toBeVisible();
  await expect(cards(page)).toHaveCount(0);
  await expect(startModal(page).locator('.challenge-notice')).toBeVisible();
  await expect(fab(page)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('memogato.daily.v1'))).toBeNull();
});

test('confirmation pauses metrics but not the mismatch resolution', async ({ page }) => {
  await page.clock.install();
  await startEco(page);
  const groups = await pairGroups(page);
  await cards(page).nth(groups[0][0]).dispatchEvent('click');
  await cards(page).nth(groups[1][0]).dispatchEvent('click');
  await controls(page).getByRole('button', { name: 'desistir' }).click();
  await page.clock.runFor(2000);
  await expect(page.locator('.memory-card.flip')).toHaveCount(0);
  await confirmAction(page, 'cancelar').click();
  await expect(controls(page).getByRole('button', { name: 'desistir' })).toBeFocused();
});

for (const viewport of [{ width: 360, height: 640 }, { width: 375, height: 667 }, { width: 667, height: 375 }]) {
  test(`ECO-AC-29: FAB and controls do not cover actions or cards at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/index.html?challenge=eco');
    await expect(fab(page)).toBeVisible();
    const fabBox = await fab(page).boundingBox();
    expect(fabBox.width).toBeGreaterThanOrEqual(44);
    expect(fabBox.height).toBeGreaterThanOrEqual(44);
    for (const button of await startModal(page).locator('.modal-button').all()) {
      const box = await button.boundingBox();
      expect(fabBox.x < box.x + box.width && fabBox.x + fabBox.width > box.x
        && fabBox.y < box.y + box.height && fabBox.y + fabBox.height > box.y).toBe(false);
    }

    await fab(page).click();
    await beginChallenge(page);
    await expect(cards(page)).toHaveCount(18);
    const group = await controls(page).boundingBox();
    for (const box of await cards(page).evaluateAll(els => els.map(el => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return { x, y, width, height };
    }))) {
      expect(group.x < box.x + box.width && group.x + group.width > box.x
        && group.y < box.y + box.height && group.y + group.height > box.y).toBe(false);
    }
  });
}

test('ECO-AC-30: eco face-down card does not expose identity in the accessible tree', async ({ page }) => {
  await startEco(page);
  const alts = await page.locator('.memory-card .front-face').evaluateAll(imgs => imgs.map(img => img.getAttribute('alt')));
  expect(alts.every(alt => alt === '')).toBe(true);
  expect(await page.locator('.memory-card [tabindex]').count()).toBe(0);
  expect(await page.evaluate(() => document.querySelector('.memory-card').tabIndex)).toBe(-1);
});

test('build includes the challenge modules in the web package', async ({ request }) => {
  for (const file of ['src/challenges/challenge-session.js', 'src/daily/daily-progress.js']) {
    const response = await request.get(`/${file}`);
    expect(response.ok()).toBe(true);
  }
});

test('resize during the eco swap defers relayout until the swap completes', async ({ page }) => {
  await page.clock.install();
  await startEco(page);
  const groups = await pairGroups(page);
  const [first] = groups[0];
  const other = groups[1][0];
  const before = await cardIdentities(page);
  const vars = () => page.locator(".memory-game").evaluate(el => ({
    cols: el.style.getPropertyValue('--grid-cols'),
    cardSize: el.style.getPropertyValue('--card-size')
  }));
  const initial = await vars();

  await cards(page).nth(first).dispatchEvent('click');
  await cards(page).nth(other).dispatchEvent('click');
  await page.clock.runFor(1000);
  const classes = await cards(page).evaluateAll(els => els.map(el => el.className));
  expect(classes[first]).toContain('eco-swapping');

  await page.setViewportSize({ width: 400, height: 700 });
  await page.clock.runFor(50);
  await page.waitForTimeout(60);
  expect(await vars()).toEqual(initial);

  await page.clock.runFor(500);
  const expected = await page.locator(".memory-game").evaluate(async el => {
    const { resolveGridLayout } = await import('/src/shared/grid-layout.js');
    return resolveGridLayout({
      cardCount: el.querySelectorAll('.memory-card').length,
      width: el.clientWidth,
      height: el.clientHeight
    });
  });
  const updated = await vars();
  expect(Number(updated.cols)).toBe(expected.columns);
  expect(parseFloat(updated.cardSize)).toBeCloseTo(expected.cardSize, 4);
  const after = await cardIdentities(page);
  expect(after[first]).toBe(before[other]);
  expect(after[other]).toBe(before[first]);
});
