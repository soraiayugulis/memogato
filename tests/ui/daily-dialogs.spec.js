import { test, expect } from '@playwright/test';
import { cardIdentities } from './pairs.js';

const DAILY = 'memogato.daily.v1';
const IDS = ['eco', 'darkness', 'sequence', 'triplet', 'flash'];
const resultModal = page => page.locator('.modal-eco-result');
const COPY = {
  'pt-BR': {
    names: ['eco', 'escuridão', 'sequência', 'trinca', 'flash'],
    descriptions: [
      'encontre os pares, mas esteja atento, as cartas gostam de mudar de lugar...',
      'luzes apagadas! encontre os pares nessa escuridão!',
      'qualquer par é aceito, se a sequência for seguida corretamente. tenha cuidado, pares fora da ordem causam penalidade no tempo de jogo',
      'dois é bom, mas três é ainda mais!',
      'um genius de gatos! siga a ordem de selecao!'
    ],
    victory: 'isso foi incrível!', failure: 'não foi dessa vez...',
    play: 'tempo de jogo', moves: 'movimentos', time: 'tempo', stages: 'etapas', stage: 'etapa', steps: 'passos',
    back: 'voltar', replay: 'tentar novamente', start: 'começar'
  },
  en: {
    names: ['eco', 'darkness', 'sequence', 'triplet', 'flash'],
    descriptions: [
      'find the pairs, but be aware, the cards like to change their places...',
      'lights out! find the pairs in this darkness!',
      'any match is accepted, if the sequence is followed correctly. be careful, matches out of order cause game time penalties',
      'two is good, but three is even better!',
      'a genius cat! follow the flash order!'
    ],
    victory: 'that was amazing!', failure: 'not this time...',
    play: 'play time', moves: 'moves', time: 'time', stages: 'stages', stage: 'stage', steps: 'steps',
    back: 'back', replay: 'try again', start: 'start'
  }
};

test.use({ timezoneId: 'America/Sao_Paulo', reducedMotion: 'reduce' });

async function dialogs(page, locale) {
  await page.goto('/tests/ui/fixtures/board.html');
  await page.evaluate(async locale => {
    const { createChallengeDialogs } = await import('/src/challenges/challenge-dialogs.js');
    const { createI18n } = await import('/src/i18n/i18n.js');
    window.dialogs = createChallengeDialogs({ t: createI18n(locale).t });
  }, locale);
}

async function showResult(page, result, options = {}) {
  await page.evaluate(({ result, options }) => {
    window.dialogs.renderResult({ result, persisted: true, ...options });
    window.dialogs.resultModal.overlay.hidden = false;
  }, { result, options });
}

async function expectResultUsesSharedBackground(page) {
  const backgrounds = await page.evaluate(() => {
    const read = selector => {
      const panel = document.querySelector(selector).querySelector('.modal-panel');
      const style = getComputedStyle(panel);
      return {
        image: style.backgroundImage,
        position: style.backgroundPosition,
        repeat: style.backgroundRepeat,
        size: style.backgroundSize
      };
    };
    return {
      instructions: read('.modal-challenge-instructions'),
      result: read('.modal-eco-result')
    };
  });
  expect(backgrounds.result).toEqual(backgrounds.instructions);
  expect(backgrounds.result.image).toContain('modal-background.png');
  expect(backgrounds.result.image).toContain('0.88');
}

async function expectAlignedSummary(modal) {
  const layout = await modal.locator('.challenge-summary').evaluate(summary => {
    const rect = element => {
      const { x, right, y, width, height } = element.getBoundingClientRect();
      return { x, right, y, width, height };
    };
    const rows = [...summary.children].map(row => ({
      label: rect(row.querySelector('dt')),
      value: rect(row.querySelector('dd'))
    }));
    const summaryRect = rect(summary);
    const panelRect = rect(summary.closest('.modal-panel'));
    return {
      summaryCenter: summaryRect.x + summaryRect.width / 2,
      panelCenter: panelRect.x + panelRect.width / 2,
      summaryWidth: summaryRect.width,
      panelWidth: panelRect.width,
      rows: rows.map(row => ({
        labelLeft: row.label.x,
        valueRight: row.value.right,
        gap: row.value.x - row.label.right
      }))
    };
  });
  expect(Math.abs(layout.summaryCenter - layout.panelCenter)).toBeLessThanOrEqual(1);
  expect(layout.panelWidth - layout.summaryWidth).toBeGreaterThanOrEqual(32);
  expect(new Set(layout.rows.map(row => Math.round(row.labelLeft))).size).toBe(1);
  expect(new Set(layout.rows.map(row => Math.round(row.valueRight))).size).toBe(1);
  for (const row of layout.rows) {
    expect(row.gap).toBeGreaterThanOrEqual(64);
    expect(row.gap).toBeLessThanOrEqual(88);
  }
}

for (const [locale, copy] of Object.entries(COPY)) {
  for (const [index, id] of IDS.entries()) {
    test(`REF-AC-07/18: ${locale} ${id} has literal single-paragraph instructions and side-by-side accessible actions`, async ({ page }) => {
      await dialogs(page, locale);
      await page.evaluate(id => { window.dialogs.showInstructions(id); window.dialogs.instructionsModal.overlay.hidden = false; }, id);
      const modal = page.locator('.modal-challenge-instructions');
      await expect(modal.locator('.modal-title')).toHaveText(locale === 'en' ? `${copy.names[index]} challenge` : `desafio ${copy.names[index]}`);
      await expect(modal.locator('.modal-body > p')).toHaveText([copy.descriptions[index]]);
      await expect(modal.locator('ul, li')).toHaveCount(0);
      const buttons = modal.locator('button');
      await expect(buttons).toHaveCount(2);
      await expect(buttons).toHaveText([copy.start, copy.back]);
      const first = await buttons.nth(0).boundingBox();
      const second = await buttons.nth(1).boundingBox();
      expect(Math.abs(first.y - second.y)).toBeLessThanOrEqual(1);
      expect(first.x + first.width).toBeLessThanOrEqual(second.x);
      await expect(buttons.nth(0)).toHaveCSS('background-color', 'rgb(0, 0, 0)');
      await expect(buttons.nth(0)).toHaveCSS('border-top-width', '0px');
      await expect(buttons.nth(1)).toHaveCSS('background-color', 'rgb(255, 255, 255)');
      await buttons.nth(0).focus();
      await page.keyboard.press('Tab');
      await page.keyboard.press('Shift+Tab');
      expect(await buttons.nth(0).evaluate(button => getComputedStyle(button).outlineStyle)).not.toBe('none');
    });

    test(`REF-AC-19/20: ${locale} ${id} victory has approved fields, no empty record slot and only Back`, async ({ page }) => {
      await dialogs(page, locale);
      await showResult(page, { challengeId: id, status: 'completed', durationMs: 41000, attempts: 9, moves: 18, penaltyMs: 0, violations: 0, totalMs: 41000, stagesCompleted: 3 });
      await expectResultUsesSharedBackground(page);
      await expectAlignedSummary(resultModal(page));
      await expect(resultModal(page).locator('.modal-title')).toHaveText(copy.victory);
      await expect(resultModal(page).locator('dt')).toHaveText(id === 'flash' ? [copy.play, copy.stages] : [copy.play, copy.moves]);
      await expect(resultModal(page).locator('dd')).toHaveText(id === 'flash' ? ['00:41', '3/3'] : ['00:41', '9']);
      await expect(resultModal(page).getByRole('button')).toHaveText([copy.back]);
      await expect(resultModal(page).locator('.record-notice, .record-subtitle, .sequence-summary-total')).toHaveCount(0);
    });
  }

  test(`REF-AC-19: ${locale} reachable sequence defeat shows moves and penalty-inclusive time, without redundant notices`, async ({ page }) => {
    await dialogs(page, locale);
    await showResult(page, { challengeId: 'sequence', status: 'failed', durationMs: 5000, attempts: 9, penaltyMs: 20000, totalMs: 25000, violations: 1 }, { canReplay: true });
    await expect(resultModal(page).locator('.modal-title')).toHaveText(copy.failure);
    await expect(resultModal(page).locator('dt')).toHaveText([copy.moves, copy.time]);
    await expect(resultModal(page).locator('dd')).toHaveText(['9', '00:25']);
    await expect(resultModal(page).getByRole('button')).toHaveCount(2);
    await showResult(page, { challengeId: 'sequence', status: 'failed', durationMs: 5000, attempts: 9, penaltyMs: 20000, totalMs: 25000, violations: 1 }, { exhausted: true, canReplay: false });
    await expect(resultModal(page).getByRole('button')).toHaveText([copy.back]);
  });

  for (const [stage, correct] of [[0, 0], [1, 3], [2, 7]]) {
    test(`REF-AC-20: ${locale} Flash defeat at stage ${stage + 1} distinguishes reached stage and correct steps`, async ({ page }) => {
      await dialogs(page, locale);
      await showResult(page, { challengeId: 'flash', status: 'failed', durationMs: 38000, stagesCompleted: stage, stepsCompletedInStage: correct, moves: correct + 1 }, { canReplay: true });
      await expect(resultModal(page).locator('.modal-title')).toHaveText(copy.failure);
      await expect(resultModal(page).locator('dt')).toHaveText([copy.stage, copy.steps, copy.time]);
      await expect(resultModal(page).locator('dd')).toHaveText([`${stage + 1}/3`, `${correct}/${[4, 6, 8][stage]}`, '00:38']);
    });
  }

  for (const id of IDS) {
    test(`REF-AC-20: ${locale} ${id} defeat replay follows admission availability`, async ({ page }) => {
      await dialogs(page, locale);
      const result = { challengeId: id, status: 'failed', durationMs: 5000, attempts: 3, stagesCompleted: 1, stepsCompletedInStage: 2 };
      await showResult(page, result, { canReplay: true });
      await expectResultUsesSharedBackground(page);
      await expectAlignedSummary(resultModal(page));
      await expect(resultModal(page).getByRole('button')).toHaveText([copy.back, copy.replay]);
      await showResult(page, result, { canReplay: false });
      await expect(resultModal(page).getByRole('button')).toHaveText([copy.back]);
    });
  }
}

for (const [id, day] of [['sequence', 24], ['flash', 26]]) {
  for (const thirdAttempt of [false, true]) {
    test(`REF-AC-22: ${id} third attempt ${thirdAttempt} omits redundant notices and preserves denied restart state`, async ({ page }) => {
      const time = new Date(`2026-12-${day}T10:00:00-03:00`);
      await page.clock.install({ time });
      await page.clock.pauseAt(time);
      await page.addInitScript(({ id, day, thirdAttempt }) => {
        const key = 'memogato.daily-attempts.v1';
        if (thirdAttempt) localStorage.setItem(key, JSON.stringify({ version: 1, attempts: {
          [`2026-12-${day}`]: { challengeId: id, used: 2 }
        } }));
        const set = Storage.prototype.setItem;
        window.failedRestarts = 0;
        Storage.prototype.setItem = function (name, value) {
          if (name === key && window.failRestart) {
            window.failedRestarts += 1;
            throw new Error('write unavailable');
          }
          return set.call(this, name, value);
        };
      }, { id, day, thirdAttempt });
      await page.goto('/index.html');
      await page.locator('.daily-entry').click();
      await page.locator('.modal-challenge-instructions').getByRole('button', { name: 'começar', exact: true }).click();
      await expect(page.locator(id === 'flash' ? '.flash-target' : '.memory-card')).toHaveCount(id === 'flash' ? 5 : 18);
      const restart = page.locator('.game-controls').getByRole('button', { name: 'reiniciar', exact: true });
      if (thirdAttempt) await expect(restart).toBeDisabled();
      else {
        const before = await page.locator('.memory-game img').evaluateAll(images => images.map(image => image.src));
        await page.evaluate(() => { window.failRestart = true; });
        await restart.click();
        await page.locator('.modal-confirm').getByRole('button', { name: 'cancelar', exact: true }).click();
        await restart.click();
        await page.locator('.modal-confirm').getByRole('button', { name: 'reiniciar', exact: true }).click();
        await expect.poll(() => page.evaluate(() => window.failedRestarts)).toBe(1);
        await expect(page.locator('.modal-confirm')).toBeHidden();
        await expect(page.locator('.game-controls')).toBeVisible();
        expect(await page.locator('.memory-game img').evaluateAll(images => images.map(image => image.src))).toEqual(before);
      }
      await expect(page.locator('.challenge-status [data-metric="attempts"]')).toHaveText(`tentativas: ${thirdAttempt ? 3 : 1}/3`);
      await expect(page.locator('.sequence-notice, .sequence-last-attempt, .flash-last-attempt')).toHaveCount(0);
      await expect(page.locator('.challenge-notice')).toBeHidden();
    });
  }
}

async function win(page, id) {
  await expect(page.locator(id === 'flash' ? '.flash-target' : '.memory-card')).toHaveCount(id === 'flash' ? 5 : id === 'darkness' ? 12 : 18);
  if (id === 'flash') {
    await page.clock.runFor(3000);
    for (const [stage, length] of [4, 6, 8].entries()) {
      if (stage > 0) await page.clock.runFor(900);
      const positions = [];
      for (let step = 0; step < length; step += 1) {
        positions.push(await page.locator('.flash-target.is-highlighted').getAttribute('data-position'));
        await page.clock.runFor(850);
      }
      for (const position of positions) {
        await page.locator(`.flash-target[data-position="${position}"]`).dispatchEvent('click');
        await page.clock.runFor(100);
      }
    }
  } else {
    const identities = await cardIdentities(page);
    const targets = await page.locator('.sequence-target').evaluateAll(items => items.map(item => item.dataset.pairId));
    for (const identity of [...targets, ...new Set(identities.filter(id => !targets.includes(id)))]) {
      for (const [index, value] of identities.entries()) {
        if (value === identity) await page.locator('.memory-card').nth(index).dispatchEvent('click');
      }
    }
  }
  await expect(resultModal(page)).toBeVisible();
}

for (const [index, id] of IDS.entries()) {
  for (const failSave of [false, true]) {
    test(`REF-AC-21: ${id} completed daily is final with save failure ${failSave}, without recovery or automatic retry`, async ({ page }) => {
      const time = new Date(`2026-12-${22 + index}T10:00:00-03:00`);
      await page.clock.install({ time });
      await page.clock.pauseAt(time);
      await page.addInitScript(({ key, failSave }) => {
        const set = Storage.prototype.setItem;
        window.completionWrites = 0;
        window.failSave = failSave;
        Storage.prototype.setItem = function (name, value) {
          if (name === key) {
            window.completionWrites += 1;
            if (window.failSave) throw new Error('write unavailable');
          }
          return set.call(this, name, value);
        };
      }, { key: DAILY, failSave });
      await page.goto('/index.html');
      await page.locator('.daily-entry').click();
      await page.locator('.modal-challenge-instructions').getByRole('button', { name: 'começar', exact: true }).click();
      await win(page, id);
      await expect(resultModal(page).getByRole('button')).toHaveText(['voltar']);
      await expect(resultModal(page).locator('.modal-title')).toHaveText(COPY['pt-BR'].victory);
      await expect(resultModal(page).locator('.eco-result-warning')).toHaveCount(failSave ? 1 : 0);
      await page.evaluate(() => { window.failSave = false; });
      await resultModal(page).getByRole('button', { name: 'voltar', exact: true }).click();
      await expect(page.locator('.daily-entry')).toBeHidden();
      await expect(page.locator('.sequence-pending-saves')).toHaveCount(0);
      await page.locator('.modal-start').getByRole('button', { name: 'meus recordes', exact: true }).click();
      await page.keyboard.press('Escape');
      await page.evaluate(() => window.dispatchEvent(new Event('pageshow')));
      await page.clock.runFor(10000);
      await expect(page.locator('.daily-entry')).toBeHidden();
      expect(await page.evaluate(() => window.completionWrites)).toBe(1);
      expect(await page.evaluate(key => localStorage.getItem(key) !== null, DAILY)).toBe(!failSave);
      await page.reload();
      if (failSave) await expect(page.locator('.daily-entry')).toBeVisible();
      else await expect(page.locator('.daily-entry')).toBeHidden();
    });
  }
}
