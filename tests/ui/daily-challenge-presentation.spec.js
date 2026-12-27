import { test, expect } from '@playwright/test';

const CHALLENGES = [['eco', 22], ['darkness', 23], ['sequence', 24], ['triplet', 25], ['flash', 26]];
const COPY = {
  'pt-BR': {
    start: 'começar',
    back: 'voltar',
    quit: 'desistir',
    restart: 'reiniciar',
    cancel: 'cancelar',
    quitTitle: 'tem certeza...? :(',
    restartTitle: 'vamos tentar novamente?'
  },
  en: {
    start: 'start',
    back: 'back',
    quit: 'quit',
    restart: 'restart',
    cancel: 'cancel',
    quitTitle: 'are you sure... ? :(',
    restartTitle: "let's start again?"
  }
};

test.use({ timezoneId: 'America/Sao_Paulo' });

function dateForChallengeDay(day) {
  const date = String(day - 21).padStart(2, '0');
  return new Date(`2027-01-${date}T10:00:00-03:00`);
}

for (const [locale, copy] of Object.entries(COPY)) {
  test.describe(`${locale} daily challenge presentation`, () => {
    test.use({ locale });

    for (const [challengeId, day] of CHALLENGES) {
      test(`${challengeId} instructions and confirmations share centered, spaced layout and copy`, async ({ page }) => {
        await page.setViewportSize({ width: 375, height: 667 });
        const time = dateForChallengeDay(day);
        await page.clock.install({ time });
        await page.clock.pauseAt(new Date(time.getTime() + 1000));
        await page.goto('/index.html');

        await page.locator('.daily-entry').click();
        const instructions = page.locator('.modal-challenge-instructions');
        await expect(instructions).toBeVisible();
        await expect(instructions.getByRole('button')).toHaveText([copy.start, copy.back]);
        await expect(instructions.locator('.modal-body')).toHaveCSS('text-align', 'center');
        const instructionsTileSize = await expectModalBackground(instructions.locator('.modal-panel'));
        const instructionsLayout = await instructions.locator('.modal-panel').evaluate(panel => {
          const rect = selector => panel.querySelector(selector).getBoundingClientRect();
          const title = rect('.modal-title');
          const body = rect('.modal-body');
          const actions = rect('.modal-actions');
          return {
            centerY: panel.getBoundingClientRect().top + panel.getBoundingClientRect().height / 2,
            viewportCenterY: innerHeight / 2,
            titleBodyGap: body.top - title.bottom,
            bodyActionsGap: actions.top - body.bottom,
            contentBottomGap: panel.getBoundingClientRect().bottom - actions.bottom
          };
        });
        expect(Math.abs(instructionsLayout.centerY - instructionsLayout.viewportCenterY)).toBeLessThanOrEqual(1);
        expect.soft(instructionsLayout.titleBodyGap).toBeGreaterThanOrEqual(20);
        expect.soft(instructionsLayout.bodyActionsGap).toBeGreaterThanOrEqual(20);
        expect.soft(instructionsLayout.contentBottomGap).toBeLessThanOrEqual(32);

        await instructions.getByRole('button', { name: copy.start, exact: true }).click();
        const controls = page.locator('.game-controls');
        await expect(controls).toBeVisible();
        const [quitBox, restartBox] = await Promise.all([
          controls.getByRole('button', { name: copy.quit, exact: true }).boundingBox(),
          controls.getByRole('button', { name: copy.restart, exact: true }).boundingBox()
        ]);
        expect(quitBox.x).toBeCloseTo(12, 0);
        expect(375 - restartBox.x - restartBox.width).toBeCloseTo(12, 0);
        if (challengeId !== 'flash') {
          await page.setViewportSize({ width: 712, height: 778 });
          const board = await page.locator('.memory-game').boundingBox();
          expect.soft(Math.abs(board.x + board.width / 2 - 356)).toBeLessThanOrEqual(1);
        }

        const confirmation = page.locator('.modal-confirm');
        await controls.getByRole('button', { name: copy.quit, exact: true }).click();
        await expect(confirmation).toBeVisible();
        await expect(confirmation.locator('.modal-title')).toHaveText(copy.quitTitle);
        await assertConfirmationCentered(confirmation, page, instructionsTileSize);
        await confirmation.getByRole('button', { name: copy.cancel, exact: true }).click();
        await expect(controls).toBeVisible();

        await controls.getByRole('button', { name: copy.restart, exact: true }).click();
        await expect(confirmation).toBeVisible();
        await expect(confirmation.locator('.modal-title')).toHaveText(copy.restartTitle);
        await assertConfirmationCentered(confirmation, page, instructionsTileSize);
        await confirmation.getByRole('button', { name: copy.cancel, exact: true }).click();
        await expect(controls).toBeVisible();
      });
    }
  });
}

for (const [index, challengeId] of ['eco', 'darkness', 'sequence', 'triplet'].entries()) {
  test(`${challengeId} daily card grid is horizontally centered on a wide viewport`, async ({ page }) => {
    await page.setViewportSize({ width: 712, height: 778 });
    const time = dateForChallengeDay(22 + index);
    await page.clock.install({ time });
    await page.clock.pauseAt(new Date(time.getTime() + 1000));
    await page.goto('/index.html');
    await page.locator('.daily-entry').click();
    await page.locator('.modal-challenge-instructions').getByRole('button', { name: 'começar', exact: true }).click();
    const board = await page.locator('.memory-game:not(.flash-board)').boundingBox();
    expect(Math.abs(board.x + board.width / 2 - 356)).toBeLessThanOrEqual(1);
  });
}

async function assertConfirmationCentered(confirmation, page, expectedTileSize) {
  const layout = await confirmation.locator('.modal-panel').evaluate(panel => {
      const title = panel.querySelector('.modal-title').getBoundingClientRect();
      const actionsElement = panel.querySelector('.modal-actions');
      const actions = actionsElement.getBoundingClientRect();
      const actionButtons = [...actionsElement.querySelectorAll('.modal-button')].map(button => button.getBoundingClientRect());
      const direction = getComputedStyle(actionsElement).flexDirection;
      const box = panel.getBoundingClientRect();
      return {
        centerY: box.top + box.height / 2,
        viewportCenterY: innerHeight / 2,
        height: box.height,
        titleActionsGap: actions.top - title.bottom,
        titleTopInset: title.top - box.top,
        actionsGap: actionButtons.length > 1
          ? direction === 'column'
            ? actionButtons[1].top - actionButtons[0].bottom
            : actionButtons[1].left - actionButtons[0].right
          : 0,
        titleWhiteSpace: getComputedStyle(panel.querySelector('.modal-title')).whiteSpace,
        titleWidth: title.width,
        titleHeight: title.height,
      titleFontSize: parseFloat(getComputedStyle(panel.querySelector('.modal-title')).fontSize),
      contentWidth: panel.clientWidth - parseFloat(getComputedStyle(panel).paddingLeft) - parseFloat(getComputedStyle(panel).paddingRight)
    };
  });
  expect(Math.abs(layout.centerY - layout.viewportCenterY)).toBeLessThanOrEqual(1);
  const viewport = page.viewportSize();
  expect(layout.height).toBe(viewport.width <= 500 || viewport.height <= 500 ? 240 : 280);
  expect(layout.titleActionsGap).toBeGreaterThanOrEqual(42);
  expect(layout.titleTopInset).toBeLessThanOrEqual(60);
  expect(layout.actionsGap).toBeGreaterThanOrEqual(24);
  expect.soft(layout.titleWhiteSpace).toBe('nowrap');
  expect.soft(layout.titleWidth).toBeLessThanOrEqual(layout.contentWidth + 1);
  expect.soft(layout.titleHeight).toBeLessThanOrEqual(layout.titleFontSize * 1.5);
  await expect(page.locator('.modal-confirm')).toBeVisible();
  const confirmationTileSize = await expectModalBackground(confirmation.locator('.modal-panel'));
  expect(confirmationTileSize).toBe(expectedTileSize);
}

async function expectModalBackground(panel) {
  const background = await panel.evaluate(element => {
    const style = getComputedStyle(element);
    return {
      image: style.backgroundImage,
      position: style.backgroundPosition,
      repeat: style.backgroundRepeat,
      size: style.backgroundSize
    };
  });
  expect(background.image).toContain('modal-background.png');
  expect(background.image).toContain('0.88');
  expect(background.position).toContain('50% 50%');
  expect(background.repeat).toBe('no-repeat, repeat');
  expect(background.size).toContain('100% 100%');
  const tileSize = background.size.split(',').at(-1).trim();
  expect(tileSize).toMatch(/^\d+px auto$/);
  expect(parseFloat(tileSize)).toBeGreaterThanOrEqual(200);
  return tileSize;
}
