import { test, expect } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { createI18n } from '../../src/i18n/i18n.js';
import { pairGroups } from './pairs.js';

const ENTRY = process.env.MEMOGATO_TEST_ENTRY || '/index.html';
const TIME = new Date('2026-12-26T10:00:00-03:00');
const PROGRESS_KEY = 'memogato.progress.v1';
const COMPLETE = {
  version: 1,
  completions: { easy: 5, medium: 1, hard: 1 },
  unlockedAt: {
    'first-hard-completion': TIME.toISOString(),
    'five-games-one-level': TIME.toISOString(),
    'all-levels-played': TIME.toISOString()
  }
};
const modal = (page, name) => page.locator(`.modal-${name}`);
const action = (page, name, label) => modal(page, name).getByRole('button', { name: label, exact: true });

async function prepare(page, scale, challengeId, progress = COMPLETE) {
  await page.clock.install({ time: TIME });
  await page.clock.pauseAt(new Date(TIME.getTime() + 1000));
  await page.addInitScript(({ progress, timestamp, challengeId }) => {
    Math.random = () => 0.37;
    if (localStorage.getItem('memogato.progress.v1') === null) localStorage.setItem('memogato.progress.v1', JSON.stringify(progress));
    window.__failProgressWrites = sessionStorage.getItem('memogato.test.fail-progress-writes') === '1';
    const rounds = Array.from({ length: 5 }, (_, index) => ({
      date: timestamp, attempts: 123 + index, durationMs: 3600000 + index * 1000
    }));
    localStorage.setItem('memogato.rankings', JSON.stringify({ easy: rounds, medium: rounds, hard: rounds }));
    if (['sequence', 'flash'].includes(challengeId)) {
      localStorage.setItem('memogato.daily-attempts.v1', JSON.stringify({
        version: 1, attempts: { '2026-12-26': { challengeId, used: 2 } }
      }));
    }
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (window.__failProgressWrites && key === 'memogato.progress.v1') throw new Error('test progress write failure');
      if (window.__failDailyWrites && key === 'memogato.daily.v1') throw new Error('test daily write failure');
      return set.call(this, key, value);
    };
  }, { progress, timestamp: TIME.toISOString(), challengeId });
  await page.goto(challengeId ? `${ENTRY}${ENTRY.includes('?') ? '&' : '?'}challenge=${challengeId}` : ENTRY);
  await page.addStyleTag({ content: `html { font-size: ${scale}%; }` });
  await page.evaluate(() => document.fonts.ready);
  expect(await page.locator('html').evaluate(element => parseFloat(getComputedStyle(element).fontSize))).toBe(16 * scale / 100);
  await expect(page.locator('.challenge-fab--alt')).toHaveCount(0);
}

async function measure(page, name, selector) {
  return page.locator(selector).evaluate((root, name) => {
    const visible = element => element.getClientRects().length > 0
      && !element.closest('[hidden]') && getComputedStyle(element).visibility !== 'hidden';
    const label = element => `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ''}${[...element.classList].map(value => `.${value}`).join('')}`;
    const rect = element => {
      const { x, y, width, height, top, right, bottom, left } = element.getBoundingClientRect();
      return { x, y, width, height, top, right, bottom, left };
    };
    const outside = (box, bounds) => box.left < bounds.left - 1 || box.right > bounds.right + 1
      || box.top < bounds.top - 1 || box.bottom > bounds.bottom + 1;
    const viewport = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    const elements = [...new Set([document.documentElement, document.body, root, ...root.querySelectorAll('*')])].filter(visible);
    const containers = elements.filter(element => element === document.documentElement || element === document.body
      || element.matches('.modal-panel, .modal-body, .records-panel')
      || /auto|scroll|hidden|clip/.test(`${getComputedStyle(element).overflowX} ${getComputedStyle(element).overflowY}`));
    const overflow = containers.filter(element => element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1)
      .map(element => ({
        element: label(element), clientWidth: element.clientWidth, scrollWidth: element.scrollWidth,
        clientHeight: element.clientHeight, scrollHeight: element.scrollHeight,
        overflowX: getComputedStyle(element).overflowX, overflowY: getComputedStyle(element).overflowY
      }));
    const essential = [...root.querySelectorAll('.modal-title, .modal-body p, .modal-body li, .modal-button, .challenge-fab, .achievement-card, .achievement-name, .achievement-description, .achievement-note, .achievement-warning, .achievement-announcement, .records-list tr, .records-empty, .records-confirm, [role="tab"], .game-title, .site-footer, .memory-card, .flash-target, .sequence-target, .challenge-status-field, .flash-phase')].filter(visible);
    const bounds = essential.map(element => {
      const box = rect(element);
      const clippedBy = [];
      for (let parent = element.parentElement; parent; parent = parent.parentElement) {
        const style = getComputedStyle(parent);
        const area = parent.getBoundingClientRect();
        const clipsX = /auto|scroll|hidden|clip/.test(style.overflowX);
        const clipsY = /auto|scroll|hidden|clip/.test(style.overflowY);
        if ((clipsX && (box.left < area.left - 1 || box.right > area.right + 1))
          || (clipsY && (box.top < area.top - 1 || box.bottom > area.bottom + 1))) clippedBy.push(label(parent));
      }
      return { element: label(element), box, fontSize: getComputedStyle(element).fontSize, outsideViewport: outside(box, viewport), clippedBy };
    });
    const overlaps = [];
    for (let first = 0; first < essential.length; first += 1) {
      for (let second = first + 1; second < essential.length; second += 1) {
        const a = essential[first];
        const b = essential[second];
        if (a.contains(b) || b.contains(a)) continue;
        const x = bounds[first].box;
        const y = bounds[second].box;
        if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1
          && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1) overlaps.push([label(a), label(b)]);
      }
    }
    return {
      name, viewport: { width: innerWidth, height: innerHeight }, rootFontSize: getComputedStyle(document.documentElement).fontSize,
      panel: root.matches('.modal-panel') ? {
        ...rect(root),
        maximumHeight: innerHeight * 0.9,
        cssMaximumHeight: getComputedStyle(root).maxHeight
      } : null,
      modalBody: root.querySelector('.modal-body') ? {
        clientHeight: root.querySelector('.modal-body').clientHeight,
        scrollHeight: root.querySelector('.modal-body').scrollHeight,
        fontSize: getComputedStyle(root.querySelector('.modal-body')).fontSize,
        lineHeight: getComputedStyle(root.querySelector('.modal-body')).lineHeight,
        children: [...root.querySelector('.modal-body').children].map(element => ({
          element: label(element),
          box: rect(element),
          fontSize: getComputedStyle(element).fontSize,
          lineHeight: getComputedStyle(element).lineHeight,
          hidden: element.hidden
        }))
      } : null,
      bodyChildren: [...document.body.children].filter(visible).map(element => ({
        element: label(element),
        box: rect(element),
        clientHeight: element.clientHeight,
        scrollHeight: element.scrollHeight,
        position: getComputedStyle(element).position
      })),
      gameChildren: [...(document.querySelector('.game-container')?.children || [])].filter(visible).map(element => ({
        element: label(element),
        box: rect(element),
        clientHeight: element.clientHeight,
        scrollHeight: element.scrollHeight,
        position: getComputedStyle(element).position
      })),
      focus: label(document.activeElement),
      windowScroll: { x: scrollX, y: scrollY },
      scrollPositions: containers.map(element => ({ element: label(element), top: element.scrollTop, left: element.scrollLeft })),
      overflow, bounds, overlaps
    };
  }, name);
}

async function capture(page, samples, name, selector) {
  await expect(page.locator(selector)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  samples.push(await measure(page, `${name}:initial`, selector));
  await page.keyboard.press('Tab');
  samples.push(await measure(page, `${name}:tab`, selector));
  await page.keyboard.press('Shift+Tab');
}

async function report(testInfo, samples) {
  const issues = samples.filter(sample => sample.overflow.length || sample.overlaps.length
    || sample.bounds.some(item => item.outsideViewport || item.clippedBy.length)
    || sample.windowScroll.x !== 0 || sample.windowScroll.y !== 0
    || sample.scrollPositions.some(position => position.top !== 0 || position.left !== 0)
    || (sample.panel && sample.panel.height > sample.panel.maximumHeight + 1));
  testInfo.annotations.push({ type: 'layout-acceptance', description: `${issues.length}/${samples.length} samples violate REF-AC-23` });
  const path = testInfo.outputPath('layout-acceptance.json');
  await writeFile(path, JSON.stringify({
    test: testInfo.titlePath.join(' > '), purpose: 'REF-AC-23 no-scroll and no-clipping acceptance',
    issues: issues.map(sample => sample.name),
    summary: samples.map(sample => ({
      name: sample.name, overflow: sample.overflow, overlaps: sample.overlaps.length,
      unavailableElements: sample.bounds.filter(item => item.outsideViewport || item.clippedBy.length).length,
      panelHeight: sample.panel?.height ?? null, maximumPanelHeight: sample.panel?.maximumHeight ?? null
    })),
    samples
  }, null, 2));
  await testInfo.attach('layout-acceptance', { path, contentType: 'application/json' });
  const issueSummary = issues.map(sample => ({
    name: sample.name,
    overflow: sample.overflow.map(item => ({
      element: item.element,
      horizontal: item.scrollWidth - item.clientWidth,
      vertical: item.scrollHeight - item.clientHeight
    })),
    overlaps: sample.overlaps,
    unavailable: sample.bounds.filter(item => item.outsideViewport || item.clippedBy.length)
      .map(item => ({ element: item.element, outsideViewport: item.outsideViewport, clippedBy: item.clippedBy })),
    windowScroll: sample.windowScroll,
    nestedScroll: sample.scrollPositions.filter(position => position.top || position.left)
  }));
  expect(issueSummary, `${issues.length}/${samples.length} layout samples violate REF-AC-23`).toEqual([]);
}

async function selectGroups(page, groups) {
  for (const group of groups) {
    for (const index of group) await page.locator('.memory-card').nth(index).dispatchEvent('click');
  }
}

async function presentFlash(page, length) {
  if (await page.locator('.flash-phase[data-phase="countdown"]').count()) await page.clock.runFor(3000);
  const sequence = [];
  for (let index = 0; index < length; index += 1) {
    sequence.push(await page.locator('.flash-target.is-highlighted').getAttribute('data-position'));
    await page.clock.runFor(850);
  }
  return sequence;
}

test('layout diagnostic detects both overflow axes, clipped content and overlapping controls', async ({ page }) => {
  await page.setContent('<main class="modal-panel" style="position:relative;width:100px;height:100px;overflow:hidden"><button class="modal-button" style="position:absolute;left:0;top:0;width:240px;height:240px">first</button><button class="modal-button" style="position:absolute;left:10px;top:10px;width:50px;height:50px">second</button></main>');
  const sample = await measure(page, 'detector-fixture', '.modal-panel');
  const panel = sample.overflow.find(item => item.element === 'main.modal-panel');
  expect(panel.scrollWidth).toBeGreaterThan(panel.clientWidth + 1);
  expect(panel.scrollHeight).toBeGreaterThan(panel.clientHeight + 1);
  expect(sample.bounds[0].clippedBy).toContain('main.modal-panel');
  expect(sample.overlaps).toHaveLength(1);
});

for (const locale of ['pt-BR', 'en']) {
  for (const viewport of [{ width: 360, height: 640 }, { width: 375, height: 667 }, { width: 667, height: 375 }]) {
    for (const scale of [100, 200]) {
      for (const reducedMotion of ['no-preference', 'reduce']) {
        test.describe(`layout acceptance ${locale} ${viewport.width}x${viewport.height} text ${scale}% motion ${reducedMotion}`, () => {
          test.use({ locale, viewport, reducedMotion, timezoneId: 'America/Sao_Paulo' });
          const { t } = createI18n(locale);

          test('acceptance: locked album', async ({ page }, testInfo) => {
            const samples = [];
            await prepare(page, scale, undefined, { version: 1, completions: { easy: 0, medium: 0, hard: 0 }, unlockedAt: {} });
            await action(page, 'start', t('start.achievements')).click();
            await expect(page.locator('.achievement-card')).toHaveCount(3);
            await expect(page.locator('.achievement-name')).toHaveCount(0);
            await capture(page, samples, 'album-locked', '.modal-achievements .modal-panel');
            await report(testInfo, samples);
          });

          test('acceptance: global dialogs, full collections and normal games', async ({ page }, testInfo) => {
            const samples = [];
            await prepare(page, scale);
            await capture(page, samples, 'start', '.modal-start .modal-panel');
            await action(page, 'start', t('start.achievements')).click();
            await expect(page.locator('.achievement-name')).toHaveCount(3);
            await capture(page, samples, 'album-complete', '.modal-achievements .modal-panel');
            await page.keyboard.press('Escape');
            await action(page, 'start', t('start.records')).click();
            for (const level of ['easy', 'medium', 'hard']) {
              await modal(page, 'records').getByRole('tab', { name: t(`level.${level}`), exact: true }).click();
              await expect(page.locator('.records-list tbody tr')).toHaveCount(5);
              await capture(page, samples, `records-${level}-full`, '.modal-records .modal-panel');
            }
            await action(page, 'records', t('records.clear')).click();
            await capture(page, samples, 'records-clear-confirmation', '.modal-records .modal-panel');
            await page.keyboard.press('Escape');
            await action(page, 'records', t('nav.back')).click();
            for (const [level, count] of [['easy', 12], ['medium', 18], ['hard', 24]]) {
              await action(page, 'start', t('start.play')).click();
              await capture(page, samples, 'level-selection', '.modal-level .modal-panel');
              await modal(page, 'level').getByRole('button', { name: t(`level.${level}.exclaim`), exact: true }).click();
              await expect(page.locator('.memory-card')).toHaveCount(count);
              await capture(page, samples, `normal-${level}`, 'body');
              await page.locator('.game-controls').getByRole('button', { name: t('controls.restart'), exact: true }).click();
              await capture(page, samples, 'restart-confirmation', '.modal-confirm .modal-panel');
              await page.keyboard.press('Escape');
              await page.locator('.game-controls').getByRole('button', { name: t('controls.quit'), exact: true }).click();
              await capture(page, samples, 'quit-confirmation', '.modal-confirm .modal-panel');
              await action(page, 'confirm', t('confirm.quit.action')).click();
            }
            await page.evaluate(key => {
              localStorage.setItem(key, JSON.stringify({ version: 1, completions: { easy: 1, medium: 1, hard: 0 }, unlockedAt: {} }));
              sessionStorage.setItem('memogato.test.fail-progress-writes', '1');
            }, PROGRESS_KEY);
            await page.goto(ENTRY);
            await page.addStyleTag({ content: `html { font-size: ${scale}%; }` });
            await action(page, 'start', t('start.play')).click();
            await modal(page, 'level').getByRole('button', { name: t('level.hard.exclaim'), exact: true }).click();
            await expect(page.locator('.memory-card')).toHaveCount(24);
            await selectGroups(page, await pairGroups(page));
            await expect(page.locator('.achievement-announcement li')).toHaveCount(2);
            await expect(modal(page, 'victory').locator('.achievement-warning')).toBeVisible();
            await capture(page, samples, 'normal-victory-announcements-write-failure', '.modal-victory .modal-panel');
            await action(page, 'victory', t('nav.back')).click();
            await action(page, 'start', t('start.achievements')).click();
            const achievementPagination = modal(page, 'achievements').locator('.achievement-pagination');
            if (await achievementPagination.isVisible()) {
              for (let index = 0; index < 4; index += 1) {
                await achievementPagination.getByRole('button', { name: t('pagination.next'), exact: true }).click();
              }
            }
            await expect(modal(page, 'achievements').locator('.achievement-warning')).toBeVisible();
            await capture(page, samples, 'album-pending-write', '.modal-achievements .modal-panel');
            await report(testInfo, samples);
          });

          for (const challengeId of ['eco', 'darkness', 'sequence', 'triplet', 'flash']) {
            test(`acceptance: ${challengeId} instructions, gameplay and result`, async ({ page }, testInfo) => {
              const samples = [];
              await prepare(page, scale, challengeId);
              await page.locator('.challenge-fab').click();
              await capture(page, samples, `${challengeId}-instructions`, '.modal-challenge-instructions .modal-panel');
              await action(page, 'challenge-instructions', t('challenge.instructions.start')).click();
              await expect(page.locator(challengeId === 'flash' ? '.flash-target' : '.memory-card')).toHaveCount(challengeId === 'flash' ? 5 : challengeId === 'darkness' ? 12 : 18);
              await capture(page, samples, `${challengeId}-playing`, 'body');
              if (challengeId === 'flash') {
                const sequence = await presentFlash(page, 4);
                await capture(page, samples, 'flash-response', 'body');
                const wrong = await page.locator('.flash-target').evaluateAll((targets, expected) =>
                  targets.find(target => target.dataset.position !== expected).dataset.position, sequence[0]);
                await page.locator(`.flash-target[data-position="${wrong}"]`).dispatchEvent('click');
              } else {
                const groups = await pairGroups(page);
                if (challengeId === 'sequence') {
                  const targets = await page.locator('.sequence-target').evaluateAll(elements => elements.map(element => element.dataset.pairId));
                  const identities = await page.locator('.memory-card .front-face').evaluateAll(elements => elements.map(element => element.getAttribute('src').split('/').pop().replace(/\.jpeg$/, '')));
                  const first = groups.find(group => identities[group[0]] === targets[1]);
                  await selectGroups(page, [first]);
                  await expect(page.locator('.sequence-target[data-status="violated"]')).toHaveCount(1);
                  await capture(page, samples, 'sequence-penalty', 'body');
                  await selectGroups(page, groups.filter(group => group !== first));
                } else {
                  await page.evaluate(() => { window.__failDailyWrites = true; });
                  await selectGroups(page, groups);
                  await expect(page.locator('.eco-result-warning')).toBeVisible();
                }
              }
              await capture(page, samples, `${challengeId}-result`, '.modal-eco-result .modal-panel');
              await report(testInfo, samples);
            });
          }
        });
      }
    }
  }
}
