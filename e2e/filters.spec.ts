import { expect, test, type Page } from '@playwright/test';
import { gameRow, playRow, putRows, requireUid } from './helpers';

async function skipChest(page: Page) {
  const reveal = page.locator('#treasure-reveal');
  if (await reveal.isVisible()) await page.locator('#treasure-skip-btn').click();
  await expect(reveal).toBeHidden();
}

test('quick chips and the filter sheet stay in sync at 360px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/', { waitUntil: 'networkidle' });
  await skipChest(page);
  const uid = await requireUid(page);
  await putRows(page, [
    {
      store: 'games',
      row: gameRow({
        id: 'chip-strategy',
        userId: uid,
        title: '전략게임',
        genre: ['전략'],
        minPlayers: 2,
        maxPlayers: 4,
        storageLocation: '거실',
        ownershipStatus: '보유중'
      })
    },
    {
      store: 'games',
      row: gameRow({
        id: 'chip-party',
        userId: uid,
        title: '파티게임',
        genre: ['파티'],
        minPlayers: 5,
        maxPlayers: 8,
        storageLocation: '서재',
        ownershipStatus: '하고 싶음'
      })
    },
    {
      store: 'plays',
      row: { ...playRow('chip-play-home', uid, 'chip-strategy', '전략게임', true), location: '집' }
    },
    {
      store: 'plays',
      row: { ...playRow('chip-play-cafe', uid, 'chip-party', '파티게임', false), location: '카페' }
    }
  ]);
  await page.reload({ waitUntil: 'networkidle' });
  await skipChest(page);

  await page.locator('#nav-tab-games').click();
  await expect(page.locator('#games-genre-filters')).toBeVisible();
  await page.locator('#games-genre-filters').getByRole('button', { name: '전략' }).click();
  await expect(page.locator('#game-card-chip-strategy')).toBeVisible();
  await expect(page.locator('#game-card-chip-party')).toHaveCount(0);

  await page.locator('#games-open-filters-btn').click();
  await expect(page.locator('#filter-bottom-sheet')).toBeVisible();
  await page.locator('#filter-bottom-sheet').getByRole('button', { name: '하고 싶음' }).click();
  await page.locator('#filter-sheet-apply-btn').click();
  await expect(page.locator('#filter-bottom-sheet')).toHaveCount(0);
  await expect(page.locator('#games-filter-empty')).toBeVisible();

  await page.locator('#games-open-filters-btn').click();
  await page.locator('#filter-sheet-reset-btn').click();
  await expect(page.locator('#game-card-chip-strategy')).toBeVisible();
  await expect(page.locator('#game-card-chip-party')).toBeVisible();

  await page.locator('#nav-tab-plays').click();
  await page.locator('#plays-location-filters').getByRole('button', { name: '집' }).click();
  await expect(page.locator('#play-card-chip-play-home')).toBeVisible();
  await expect(page.locator('#play-card-chip-play-cafe')).toHaveCount(0);

  await page.locator('#plays-open-filters-btn').click();
  await expect(page.locator('#filter-bottom-sheet')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#filter-bottom-sheet')).toHaveCount(0);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBeLessThanOrEqual(1);
});
