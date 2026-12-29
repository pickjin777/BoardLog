import { expect, test, type Page } from '@playwright/test';
import { gameRow, playRow, putRows, requireUid } from './helpers';

async function skipChest(page: Page) {
  const reveal = page.locator('#treasure-reveal');
  if (await reveal.isVisible()) await page.locator('#treasure-skip-btn').click();
  await expect(reveal).toBeHidden();
}

test('empty shelf and plays offer the next action', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/', { waitUntil: 'networkidle' });
  await skipChest(page);
  await page.locator('#nav-tab-games').click();
  await expect(page.locator('#empty-state-view')).toBeVisible();
  await expect(page.locator('#empty-state-action-btn')).toContainText('게임 등록');
  await page.locator('#nav-tab-plays').click();
  await expect(page.locator('#empty-state-view')).toBeVisible();
  await expect(page.locator('#empty-state-action-btn')).toContainText('첫 플레이 기록 남기기');
});

test('a filter with no matches can be cleared', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/', { waitUntil: 'networkidle' });
  await skipChest(page);
  const uid = await requireUid(page);
  await putRows(page, [
    { store: 'games', row: gameRow({ id: 'filter-game', userId: uid, title: '필터게임', ownershipStatus: '보유중' }) },
    { store: 'plays', row: playRow('filter-play', uid, 'filter-game', '필터게임', true) }
  ]);
  await page.reload({ waitUntil: 'networkidle' });
  await skipChest(page);

  await page.locator('#nav-tab-games').click();
  await page.locator('#games-search-input').fill('없는게임이름');
  await expect(page.locator('#games-filter-empty')).toBeVisible();
  await page.locator('#filter-empty-reset-btn').click();
  await expect(page.locator('#game-card-filter-game')).toBeVisible();

  await page.locator('#nav-tab-plays').click();
  await page.locator('#plays-search-input').fill('없는기록');
  await expect(page.locator('#plays-filter-empty')).toBeVisible();
  await page.locator('#filter-empty-reset-btn').click();
  await expect(page.locator('#play-card-filter-play')).toBeVisible();
});

test('a failed load shows retry instead of a spinner', async ({ page }) => {
  await page.addInitScript(() => {
    const original = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...args) {
      if (String(args[0]).includes('board_log')) {
        throw new Error('forced-load-failure');
      }
      return original.apply(this, args);
    };
  });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/', { waitUntil: 'networkidle' });
  await skipChest(page);
  await expect(page.locator('#error-state-view')).toBeVisible();
  await expect(page.locator('#error-state-retry-btn')).toBeVisible();
  await expect(page.locator('#loading-state-view')).toHaveCount(0);
});
