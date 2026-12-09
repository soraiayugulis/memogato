import { test, expect } from '@playwright/test';
import { pairGroups } from './pairs.js';

const controls = page => page.locator('.game-controls');
const confirmation = page => page.locator('.modal-confirm');
const action = (page, label) => controls(page).getByRole('button', { name: label, exact: true });
const confirmAction = (page, label) => confirmation(page).getByRole('button', { name: label, exact: true });

async function play(page, label = 'fácil!') {
  await page.goto('/index.html');
  await page.locator('.modal-start').getByRole('button', { name: 'começar', exact: true }).click();
  await page.locator('.modal-level').getByRole('button', { name: label, exact: true }).click();
  await expect(page.locator('.modal-level')).toBeHidden();
  await expect(controls(page)).toBeVisible();
}

async function finish(page) {
  for (const [first, second] of await pairGroups(page)) {
    await page.locator('.memory-card').nth(first).click();
    await page.locator('.memory-card').nth(second).click();
  }
  await expect(page.locator('.modal-victory')).toBeVisible();
}

test('GC-20: metadados identificam MemoGato e habilitam viewport edge-to-edge', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page).toHaveTitle('MemoGato');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#F1F1F1');
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /viewport-fit=cover/);
});

test('SystemBars: configuração fixa para ícones escuros e insets nativos', async ({ request }) => {
  const response = await request.get('/capacitor.config.json');
  expect(response.ok()).toBe(true);
  const config = await response.json();
  expect(config.plugins?.SystemBars).toEqual({
    insetsHandling: 'native',
    style: 'LIGHT',
    initialViewportFitValueHint: 'cover'
  });
});

test('GC-21: match anima somente o par, preserva flip e limpa após animationend', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await play(page);
  const cards = page.locator('.memory-card');
  const groups = await pairGroups(page);
  const [first, second] = groups[0];
  await cards.nth(first).click();
  await expect(page.locator('.memory-card.matched')).toHaveCount(0);
  await cards.nth(second).click();
  await expect(page.locator('.memory-card.matched')).toHaveCount(2);
  for (const index of [first, second]) {
    await expect(cards.nth(index)).toHaveClass(/matched/);
    const animation = await cards.nth(index).evaluate(el => {
      const style = getComputedStyle(el);
      return { name: style.animationName, duration: style.animationDuration, delay: style.animationDelay };
    });
    expect(animation).toEqual({ name: 'card-shake', duration: '1s', delay: '0.5s' });
  }
  await expect(page.locator('.memory-card.matched')).toHaveCount(0);
  for (const index of [first, second]) {
    const transform = await cards.nth(index).evaluate(el => {
      const matrix = new DOMMatrixReadOnly(getComputedStyle(el).transform);
      return [matrix.m11, matrix.m33];
    });
    expect(transform[0]).toBeCloseTo(-1);
    expect(transform[1]).toBeCloseTo(-1);
  }
  for (const [a, b] of groups.slice(1, -1)) {
    await cards.nth(a).click();
    await cards.nth(b).click();
  }
  const [lastA, lastB] = groups.at(-1);
  await cards.nth(lastA).click();
  await cards.nth(lastB).click();
  await expect(page.locator('.modal-victory')).toBeVisible();
  await expect(cards.nth(lastA)).toHaveClass(/matched/);
  await expect(cards.nth(lastB)).toHaveClass(/matched/);
  await expect(page.locator('.memory-card.matched')).toHaveCount(0);
});

test('GC-19: movimento reduzido mantém flip sem transição, escala ou shake', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await play(page);
  const cards = page.locator('.memory-card');
  const [[first, second]] = await pairGroups(page);
  await expect(cards.nth(first)).toHaveCSS('transition-duration', '0s');
  await cards.nth(first).hover();
  await page.mouse.down();
  await expect(cards.nth(first)).toHaveCSS('transform', 'none');
  await page.mouse.up();
  await expect(cards.nth(first)).toHaveClass(/flip/);
  await cards.nth(second).click();
  await expect(page.locator('.memory-card.matched')).toHaveCount(2);
  for (const index of [first, second]) {
    await expect(cards.nth(index)).toHaveCSS('animation-name', 'none');
    const matrix = await cards.nth(index).evaluate(el => {
      const value = new DOMMatrixReadOnly(getComputedStyle(el).transform);
      return [value.m11, value.m33];
    });
    expect(matrix).toEqual([-1, -1]);
  }
  await cards.nth(first).hover();
  await page.mouse.down();
  await expect(cards.nth(first)).toHaveCSS('transition-duration', '0s');
  expect(await cards.nth(first).evaluate(el => new DOMMatrixReadOnly(getComputedStyle(el).transform).m11)).toBe(-1);
  await page.mouse.up();
});

test('controles flutuantes usam borda das abas, texto normal e cantos opostos', async ({ page }) => {
  await page.goto('/index.html');
  await page.locator('.modal-start').getByRole('button', { name: 'meus recordes' }).click();
  const border = await page.locator('.level-tabs').evaluate(el => getComputedStyle(el).borderTopColor);
  await play(page);
  for (const label of ['desistir', 'reiniciar']) {
    await expect(action(page, label)).toHaveCSS('border-top-color', border);
    await expect(action(page, label)).toHaveCSS('font-weight', '400');
  }
  const quit = await action(page, 'desistir').boundingBox();
  const restart = await action(page, 'reiniciar').boundingBox();
  const viewport = page.viewportSize();
  expect(quit.x).toBe(12);
  expect(viewport.width - restart.x - restart.width).toBe(12);
  expect(quit.y).toBe(restart.y);
});

for (const [label, title] of [['desistir', 'desistir da partida?'], ['reiniciar', 'recomeçar esta partida?']]) {
  test(`GC-11/16: ${label} confirma, isola cartas e cancelar restaura tabuleiro e foco`, async ({ page }) => {
    await play(page);
    const cards = page.locator('.memory-card');
    const [[first, second], [third]] = await pairGroups(page);
    await cards.nth(first).click();
    await cards.nth(second).click();
    await cards.nth(third).click();
    const before = await cards.evaluateAll(elements => elements.map(el => el.classList.contains('flip')));
    await action(page, label).click();
    await expect(confirmation(page)).toBeVisible();
    await expect(confirmation(page).locator('.modal-title')).toHaveText(title);
    await expect(confirmation(page).getByRole('button')).toHaveText([label, 'cancelar']);
    await expect(confirmAction(page, label)).toHaveCSS('background-color', 'rgb(0, 0, 0)');
    await expect(confirmAction(page, 'cancelar')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    const confirmBox = await confirmAction(page, label).boundingBox();
    const cancelBox = await confirmAction(page, 'cancelar').boundingBox();
    expect(confirmBox.y + confirmBox.height).toBeLessThan(cancelBox.y);
    await expect(confirmAction(page, 'cancelar')).toBeFocused();
    await expect(controls(page)).toBeHidden();
    await page.keyboard.press('Tab');
    await expect(confirmAction(page, label)).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(confirmAction(page, 'cancelar')).toBeFocused();
    await cards.nth((await pairGroups(page))[2][0]).dispatchEvent('click');
    expect(await cards.evaluateAll(elements => elements.map(el => el.classList.contains('flip')))).toEqual(before);
    await confirmAction(page, 'cancelar').click();
    await expect(confirmation(page)).toBeHidden();
    await expect(controls(page)).toBeVisible();
    await expect(action(page, label)).toBeFocused();
    expect(await cards.evaluateAll(elements => elements.map(el => el.classList.contains('flip')))).toEqual(before);
    await finish(page);
    const rankings = await page.evaluate(() => JSON.parse(localStorage.getItem('memogato.rankings')));
    expect(rankings.easy[0].attempts).toBe(6);
  });
}

test('GC-12: desistir cancela sem gravar recorde ou conclusão', async ({ page }) => {
  await play(page);
  await page.locator('.memory-card').first().click();
  await action(page, 'desistir').click();
  await confirmAction(page, 'desistir').click();
  await expect(page.locator('.modal-start')).toBeVisible();
  await expect(page.locator('.modal-start').getByRole('button', { name: 'começar', exact: true })).toBeFocused();
  await expect(page.locator('.memory-card')).toHaveCount(0);
  await expect(controls(page)).toBeHidden();
  expect(await page.evaluate(() => [localStorage.getItem('memogato.rankings'), localStorage.getItem('memogato.progress.v1')])).toEqual([null, null]);
});

for (const [label, count] of [['fácil!', 12], ['médio!', 18], ['difícil!', 24]]) {
  test(`GC-13: reiniciar ${label} mantém nível, zera cartas e restaura foco`, async ({ page }) => {
    await play(page, label);
    await page.locator('.memory-card').first().click();
    await action(page, 'reiniciar').click();
    await confirmAction(page, 'reiniciar').evaluate(button => { button.click(); button.click(); });
    await expect(confirmation(page)).toBeHidden();
    await expect(controls(page)).toBeVisible();
    await expect(action(page, 'reiniciar')).toBeFocused();
    await expect(page.locator('.memory-card')).toHaveCount(count);
    await expect(page.locator('.memory-card.flip')).toHaveCount(0);
    expect(await page.evaluate(() => [localStorage.getItem('memogato.rankings'), localStorage.getItem('memogato.progress.v1')])).toEqual([null, null]);
    await finish(page);
    const rankings = await page.evaluate(() => JSON.parse(localStorage.getItem('memogato.rankings')));
    expect(Object.values(rankings).flat()).toHaveLength(1);
    expect(Object.values(rankings).flat()[0].attempts).toBe(count / 2);
    const progress = await page.evaluate(() => JSON.parse(localStorage.getItem('memogato.progress.v1')));
    expect(Object.values(progress.completions).reduce((sum, value) => sum + value, 0)).toBe(1);
  });
}

test('GC-15: Escape abre desistência e cancela sem reabrir', async ({ page }) => {
  await play(page);
  await page.keyboard.press('Escape');
  await expect(confirmation(page)).toBeVisible();
  await expect(confirmation(page).locator('.modal-title')).toHaveText('desistir da partida?');
  await expect(confirmAction(page, 'cancelar')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(confirmation(page)).toBeHidden();
  await expect(action(page, 'desistir')).toBeFocused();
});

test('GC-14: reinício invalida mismatch anterior; GC-15: Escape ignorado em preparação', async ({ page }) => {
  await page.clock.install();
  await play(page);
  const [[first], [other]] = await pairGroups(page);
  await page.locator('.memory-card').nth(first).dispatchEvent('click');
  await page.locator('.memory-card').nth(other).dispatchEvent('click');
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/img/memogato-*.jpeg', async route => { await gate; await route.continue(); });
  await action(page, 'reiniciar').click();
  await confirmAction(page, 'reiniciar').click();
  await expect(controls(page)).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(confirmation(page)).toBeHidden();
  release();
  await expect(action(page, 'reiniciar')).toBeFocused();
  await page.locator('.memory-card').first().dispatchEvent('click');
  await page.clock.runFor(2000);
  await expect(page.locator('.memory-card.flip')).toHaveCount(1);
});

test('GC-16: mismatch continua durante confirmação', async ({ page }) => {
  await page.clock.install();
  await play(page);
  const [[first], [other]] = await pairGroups(page);
  await page.locator('.memory-card').nth(first).dispatchEvent('click');
  await page.locator('.memory-card').nth(other).dispatchEvent('click');
  await action(page, 'desistir').click();
  await page.clock.runFor(2000);
  await expect(page.locator('.memory-card.flip')).toHaveCount(0);
  await confirmAction(page, 'cancelar').click();
  await finish(page);
  const rankings = await page.evaluate(() => JSON.parse(localStorage.getItem('memogato.rankings')));
  expect(rankings.easy[0].attempts).toBe(7);
});

test('GC-17: espera inicial e confirmações não entram na duração gravada', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-07T00:00:00Z') });
  await play(page);
  await page.clock.pauseAt(new Date('2026-12-07T00:00:10Z'));
  await page.clock.runFor(30000);
  await action(page, 'desistir').dispatchEvent('click');
  await page.clock.runFor(10000);
  await confirmAction(page, 'cancelar').dispatchEvent('click');
  const groups = await pairGroups(page);
  const cards = page.locator('.memory-card');
  await cards.nth(groups[0][0]).dispatchEvent('click');
  await page.clock.runFor(1000);
  for (const label of ['desistir', 'reiniciar']) {
    await action(page, label).dispatchEvent('click');
    await page.clock.runFor(10000);
    await confirmAction(page, 'cancelar').dispatchEvent('click');
  }
  await page.clock.runFor(2000);
  await cards.nth(groups[0][1]).dispatchEvent('click');
  for (const [first, second] of groups.slice(1)) {
    await cards.nth(first).dispatchEvent('click');
    await cards.nth(second).dispatchEvent('click');
  }
  await expect(page.locator('.modal-victory')).toBeVisible();
  const rankings = await page.evaluate(() => JSON.parse(localStorage.getItem('memogato.rankings')));
  expect(rankings.easy[0].durationMs).toBe(3000);
});

test('GC-10: controles somente em partida e sem alterar largura do grid', async ({ page }) => {
  await page.goto('/index.html');
  await expect(controls(page)).toHaveCount(1);
  await expect(controls(page)).toBeHidden();
  for (const [label, modal] of [['meus recordes', 'records'], ['minhas conquistas', 'achievements']]) {
    await page.locator('.modal-start').getByRole('button', { name: label }).click();
    await expect(controls(page)).toBeHidden();
    await page.locator(`.modal-${modal}`).getByRole('button', { name: 'voltar' }).click();
  }
  await page.locator('.modal-start').getByRole('button', { name: 'começar', exact: true }).click();
  await expect(controls(page)).toBeHidden();
  await page.locator('.modal-level').getByRole('button', { name: 'fácil!' }).click();
  await expect(controls(page)).toBeVisible();
  expect(await controls(page).evaluate(el => Boolean(el.closest('.memory-game')))).toBe(false);
  const width = await page.locator('.memory-game').evaluate(el => el.getBoundingClientRect().width);
  await controls(page).evaluate(el => { el.hidden = true; });
  expect(await page.locator('.memory-game').evaluate(el => el.getBoundingClientRect().width)).toBe(width);
  await controls(page).evaluate(el => { el.hidden = false; });
  await finish(page);
  await expect(controls(page)).toBeHidden();
});

for (const viewport of [{ width: 360, height: 640 }, { width: 375, height: 667 }, { width: 667, height: 375 }]) {
  for (const label of ['fácil!', 'médio!', 'difícil!']) {
    test(`GC-22: controles não cobrem cartas em ${viewport.width}x${viewport.height} ${label}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await play(page, label);
      await expect(controls(page)).toBeVisible();
      const group = await controls(page).boundingBox();
      const boxes = await page.locator('.memory-card').evaluateAll(elements => elements.map(el => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return { x, y, width, height };
      }));
      for (const box of boxes) {
        expect(group.x < box.x + box.width && group.x + group.width > box.x
          && group.y < box.y + box.height && group.y + group.height > box.y).toBe(false);
      }
      for (const button of await controls(page).getByRole('button').all()) {
        const box = await button.boundingBox();
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
    });
  }
}

for (const [level, label, count] of [
  ['easy', 'fácil!', 12],
  ['medium', 'médio!', 18],
  ['hard', 'difícil!', 24]
]) {
  test(`GC-18: ${level} não expõe data-framework e registra partida completa`, async ({ page }) => {
    await page.goto('/index.html');
    await page.locator('.modal-start').getByRole('button', { name: 'começar', exact: true }).click();
    await page.locator('.modal-level').getByRole('button', { name: label, exact: true }).click();
    await expect(page.locator('.modal-level')).toBeHidden();
    const cards = page.locator('.memory-card');
    await expect(cards).toHaveCount(count);
    await expect(page.locator('[data-framework]')).toHaveCount(0);

    const groups = await pairGroups(page);
    expect(groups).toHaveLength(count / 2);
    for (const group of groups) {
      expect(group).toHaveLength(2);
      await cards.nth(group[0]).click();
      await cards.nth(group[1]).click();
    }
    await expect(page.locator('.modal-victory')).toBeVisible();
    const rankings = await page.evaluate(() => JSON.parse(localStorage.getItem('memogato.rankings')));
    expect(rankings[level]).toEqual([{
      date: expect.any(String),
      attempts: count / 2,
      durationMs: expect.any(Number)
    }]);
    expect(Object.values(rankings).flat()).toHaveLength(1);
  });
}
