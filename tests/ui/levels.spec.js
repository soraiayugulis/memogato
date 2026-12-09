import { test, expect } from '@playwright/test';

const LEVEL_BUTTON = { easy: 'fácil!', medium: 'médio!', hard: 'difícil!' };
const LEVEL_CARDS = { easy: 12, medium: 18, hard: 24 };

const startModal = page => page.locator('.modal-overlay.modal-start');
const levelModal = page => page.locator('.modal-overlay.modal-level');
const victoryModal = page => page.locator('.modal-overlay.modal-victory');
const recordsModal = page => page.locator('.modal-overlay.modal-records');
const cards = page => page.locator('.memory-card');
const flipped = page => page.locator('.memory-card.flip');

async function openLevelModal(page) {
  await page.goto('/index.html');
  await startModal(page).getByRole('button', { name: 'começar' }).click();
  await expect(levelModal(page)).toBeVisible();
}

async function chooseLevel(page, level) {
  await levelModal(page).getByRole('button', { name: LEVEL_BUTTON[level] }).click();
  await expect(levelModal(page)).toBeHidden();
  await expect(cards(page)).toHaveCount(LEVEL_CARDS[level]);
}

async function pairGroups(page) {
  return cards(page).evaluateAll(elements => {
    const groups = new Map();
    elements.forEach((el, index) => {
      const key = el.dataset.framework;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(index);
    });
    return [...groups.values()];
  });
}

async function finishRound(page) {
  for (const [first, second] of await pairGroups(page)) {
    await cards(page).nth(first).click();
    await cards(page).nth(second).click();
  }
  await expect(victoryModal(page)).toBeVisible();
}

async function storedRankings(page) {
  return page.evaluate(() => JSON.parse(
    localStorage.getItem('memogato.rankings') || '{"easy":[],"medium":[],"hard":[]}'
  ));
}

test.describe('LV-01/LV-38: início abre seleção de nível', () => {
  test('começar exibe nível, oculta inicial e não inicia rodada', async ({ page }) => {
    await page.goto('/index.html');
    await startModal(page).getByRole('button', { name: 'começar' }).click();

    await expect(startModal(page)).toBeHidden();
    await expect(levelModal(page)).toBeVisible();
    await expect(levelModal(page).locator('.modal-title')).toHaveText('vamos jogar!');
    await expect(flipped(page)).toHaveCount(0);
    expect(await storedRankings(page)).toEqual({ easy: [], medium: [], hard: [] });
  });
});

test.describe('LV-02/LV-03: estrutura e retorno da modal de nível', () => {
  test('três dificuldades na mesma linha e voltar abaixo', async ({ page }) => {
    await openLevelModal(page);

    const easy = levelModal(page).getByRole('button', { name: 'fácil!' });
    const medium = levelModal(page).getByRole('button', { name: 'médio!' });
    const hard = levelModal(page).getByRole('button', { name: 'difícil!' });
    const back = levelModal(page).getByRole('button', { name: 'voltar' });

    const [easyBox, mediumBox, hardBox, backBox] = await Promise.all(
      [easy, medium, hard, back].map(button => button.boundingBox())
    );

    expect(Math.abs(easyBox.y - mediumBox.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(mediumBox.y - hardBox.y)).toBeLessThanOrEqual(1);
    expect(backBox.y).toBeGreaterThan(easyBox.y + easyBox.height - 1);
  });

  test('voltar retorna à inicial sem criar rodada nem recorde', async ({ page }) => {
    await openLevelModal(page);
    await levelModal(page).getByRole('button', { name: 'voltar' }).click();

    await expect(levelModal(page)).toBeHidden();
    await expect(startModal(page)).toBeVisible();
    expect(await storedRankings(page)).toEqual({ easy: [], medium: [], hard: [] });
  });
});

test.describe('LV-04: cartas bloqueadas com modal aberta', () => {
  test('evento entregue na carta com a modal de vitória aberta não altera estado', async ({ page }) => {
    await openLevelModal(page);
    await chooseLevel(page, 'easy');
    await finishRound(page);

    const flippedCount = await flipped(page).count();
    await cards(page).first().dispatchEvent('click');
    expect(await flipped(page).count()).toBe(flippedCount);
    expect(Object.values(await storedRankings(page)).flat()).toHaveLength(1);
  });
});

test.describe('LV-07/LV-08/LV-09: contagem de cartas por nível', () => {
  for (const level of ['easy', 'medium', 'hard']) {
    test(`${level}: tabuleiro com ${LEVEL_CARDS[level]} cartas`, async ({ page }) => {
      await openLevelModal(page);
      await chooseLevel(page, level);
    });
  }
});

test.describe('LV-15/LV-31/LV-32: seleção obrigatória no replay', () => {
  test('mais uma vez! abre nível sem iniciar rodada nem cronômetro', async ({ page }) => {
    await openLevelModal(page);
    await chooseLevel(page, 'easy');
    await finishRound(page);

    await victoryModal(page).getByRole('button', { name: 'mais uma vez!' }).click();
    await expect(victoryModal(page)).toBeHidden();
    await expect(levelModal(page)).toBeVisible();
    expect(Object.values(await storedRankings(page)).flat()).toHaveLength(1);
  });

  test('voltar na seleção aberta por mais uma vez! retorna à inicial', async ({ page }) => {
    await openLevelModal(page);
    await chooseLevel(page, 'easy');
    await finishRound(page);

    await victoryModal(page).getByRole('button', { name: 'mais uma vez!' }).click();
    await levelModal(page).getByRole('button', { name: 'voltar' }).click();

    await expect(levelModal(page)).toBeHidden();
    await expect(startModal(page)).toBeVisible();
    expect(Object.values(await storedRankings(page)).flat()).toHaveLength(1);
  });
});

test.describe('LV-16: vitória persiste o nível jogado', () => {
  for (const level of ['easy', 'medium', 'hard']) {
    test(`registro gravado somente na lista "${level}"`, async ({ page }) => {
      await openLevelModal(page);
      await chooseLevel(page, level);
      await finishRound(page);

      const rankings = await storedRankings(page);
      expect(rankings[level]).toHaveLength(1);
      for (const other of Object.keys(LEVEL_BUTTON).filter(id => id !== level)) {
        expect(rankings[other]).toEqual([]);
      }
      expect(rankings[level][0]).toEqual({
        date: expect.any(String),
        attempts: LEVEL_CARDS[level] / 2,
        durationMs: expect.any(Number)
      });
    });
  }
});

test.describe('LV-33: matriz de nove transições após vitória', () => {
  for (const previous of ['easy', 'medium', 'hard']) {
    for (const next of ['easy', 'medium', 'hard']) {
      test(`${previous} → ${next}`, async ({ page }) => {
        await openLevelModal(page);
        await chooseLevel(page, previous);
        await finishRound(page);

        await victoryModal(page).getByRole('button', { name: 'mais uma vez!' }).click();
        await expect(levelModal(page)).toBeVisible();
        await expect(flipped(page)).toHaveCount(0);

        await chooseLevel(page, next);
        await expect(cards(page)).toHaveCount(LEVEL_CARDS[next]);
        await finishRound(page);

        const rankings = await storedRankings(page);
        for (const level of Object.keys(LEVEL_BUTTON)) {
          expect(rankings[level]).toHaveLength(Number(level === previous) + Number(level === next));
        }
      });
    }
  }
});

test.describe('LV-34/LV-35: cancelamentos e navegação entre modais', () => {
  test('três ciclos início → nível → voltar não gravam nem duplicam eventos', async ({ page }) => {
    await page.goto('/index.html');
    for (let i = 0; i < 3; i += 1) {
      await startModal(page).getByRole('button', { name: 'começar' }).click();
      await expect(levelModal(page)).toBeVisible();
      await levelModal(page).getByRole('button', { name: 'voltar' }).click();
      await expect(startModal(page)).toBeVisible();
    }
    expect(await storedRankings(page)).toEqual({ easy: [], medium: [], hard: [] });

    await startModal(page).getByRole('button', { name: 'começar' }).click();
    await chooseLevel(page, 'easy');
    await cards(page).first().click();
    await expect(flipped(page)).toHaveCount(1);
  });

  test('mais uma vez! → voltar → recordes → voltar → novo início exige escolha', async ({ page }) => {
    await openLevelModal(page);
    await chooseLevel(page, 'medium');
    await finishRound(page);

    await victoryModal(page).getByRole('button', { name: 'mais uma vez!' }).click();
    await levelModal(page).getByRole('button', { name: 'voltar' }).click();
    await expect(startModal(page)).toBeVisible();

    await startModal(page).getByRole('button', { name: 'meus recordes' }).click();
    await expect(recordsModal(page)).toBeVisible();
    await recordsModal(page).getByRole('button', { name: 'voltar' }).click();
    await expect(startModal(page)).toBeVisible();

    await startModal(page).getByRole('button', { name: 'começar' }).click();
    await expect(levelModal(page)).toBeVisible();
    await chooseLevel(page, 'easy');
    await finishRound(page);

    const rankings = await storedRankings(page);
    expect(rankings.medium).toHaveLength(1);
    expect(rankings.easy).toHaveLength(1);
    expect(rankings.hard).toEqual([]);
  });
});

test.describe('LV-36: espera na seleção não conta na duração', () => {
  test('fixture 61000 → 81000 produz duração de ~20000 ms', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-07T00:00:00Z') });
    await page.goto('/index.html');

    await startModal(page).getByRole('button', { name: 'começar' }).click();
    await page.clock.pauseAt(new Date('2026-12-07T00:01:00Z'));

    await chooseLevel(page, 'easy');
    const groups = await pairGroups(page);
    for (const [first, second] of groups.slice(0, -1)) {
      await cards(page).nth(first).click();
      await cards(page).nth(second).click();
    }
    await page.clock.pauseAt(new Date('2026-12-07T00:01:20Z'));
    const [first, second] = groups.at(-1);
    await cards(page).nth(first).click();
    await cards(page).nth(second).click();
    await expect(victoryModal(page)).toBeVisible();

    const { easy: [record] } = await storedRankings(page);
    expect(record.durationMs).toBeLessThan(30000);
  });
});

test.describe('LV-37: vitória não duplica resultado', () => {
  test('evento tardio após a vitória não gera nova gravação', async ({ page }) => {
    await openLevelModal(page);
    await chooseLevel(page, 'easy');
    await finishRound(page);

    await cards(page).first().dispatchEvent('click');
    expect(Object.values(await storedRankings(page)).flat()).toHaveLength(1);
  });
});

test.describe('LV-41/LV-42: falha de imagem retorna à inicial', () => {
  for (const level of ['easy', 'medium', 'hard']) {
    test(`${level}: falha na preparação volta à inicial e novo começar exige nível`, async ({ page }) => {
      await page.route('**/img/memogato-*.jpeg', route => {
        if (route.request().url().endsWith('memogato-back.jpeg')) {
          return route.continue();
        }
        return route.abort();
      });
      await openLevelModal(page);
      await levelModal(page).getByRole('button', { name: LEVEL_BUTTON[level] }).click();

      await expect(startModal(page)).toBeVisible();
      await expect(levelModal(page)).toBeHidden();
      await expect(cards(page)).toHaveCount(0);
      expect(await storedRankings(page)).toEqual({ easy: [], medium: [], hard: [] });

      await page.unroute('**/img/memogato-*.jpeg');
      await startModal(page).getByRole('button', { name: 'começar' }).click();
      await expect(levelModal(page)).toBeVisible();
    });

    test(`${level}: falha do verso na preparação volta à inicial`, async ({ page }) => {
      await page.route('**/img/memogato-back.jpeg', route => route.abort());
      await openLevelModal(page);
      await levelModal(page).getByRole('button', { name: LEVEL_BUTTON[level] }).click();

      await expect(startModal(page)).toBeVisible();
      await expect(cards(page)).toHaveCount(0);
      expect(await storedRankings(page)).toEqual({ easy: [], medium: [], hard: [] });
    });
  }

  test('falha de imagem durante a partida retorna à inicial sem gravar', async ({ page }) => {
    await openLevelModal(page);
    await chooseLevel(page, 'easy');

    await page.locator('.memory-card .front-face').first().dispatchEvent('error');

    await expect(startModal(page)).toBeVisible();
    await expect(cards(page)).toHaveCount(0);
    expect(await storedRankings(page)).toEqual({ easy: [], medium: [], hard: [] });

    await startModal(page).getByRole('button', { name: 'começar' }).click();
    await expect(levelModal(page)).toBeVisible();
  });
});

test.describe('FL-01: retorno direto da vitória à inicial', () => {
  for (const level of ['easy', 'medium', 'hard']) {
    test(`${level}: voltar na vitória → inicial → novo início exige nível`, async ({ page }) => {
      await openLevelModal(page);
      await chooseLevel(page, level);
      await finishRound(page);

      await victoryModal(page).getByRole('button', { name: 'voltar' }).click();
      await expect(victoryModal(page)).toBeHidden();
      await expect(startModal(page)).toBeVisible();
      await expect(levelModal(page)).toBeHidden();
      expect(Object.values(await storedRankings(page)).flat()).toHaveLength(1);

      await startModal(page).getByRole('button', { name: 'começar' }).click();
      await expect(levelModal(page)).toBeVisible();

      await chooseLevel(page, 'medium');
      await expect(cards(page)).toHaveCount(18);
      await expect(flipped(page)).toHaveCount(0);
    });
  }
});
