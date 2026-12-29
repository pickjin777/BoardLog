import { expect, test, type Page } from '@playwright/test';
import { gameRow, playRow, putRows, requireUid } from './helpers';

async function skipChest(page: Page) {
  const reveal = page.locator('#treasure-reveal');
  if (await reveal.isVisible()) await page.locator('#treasure-skip-btn').click();
  await expect(reveal).toBeHidden();
}

test('save toast sits at the bottom and play cards keep result words', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/', { waitUntil: 'networkidle' });
  await skipChest(page);
  const uid = await requireUid(page);
  await putRows(page, [
    {
      store: 'games',
      row: gameRow({ id: 'badge-game', userId: uid, title: '배지게임', genre: ['협력'] })
    },
    {
      store: 'plays',
      row: {
        ...playRow('badge-play', uid, 'badge-game', '배지게임', true),
        participants: [{ id: 'p_me', name: '나', score: null, rank: null, isWinner: true }],
        myResult: '참여',
        isTeamPlay: true
      }
    }
  ]);
  await page.reload({ waitUntil: 'networkidle' });
  await skipChest(page);
  await page.locator('#nav-tab-plays').click();
  const card = page.locator('#play-card-badge-play');
  await expect(card).toContainText('참여');
  await expect(card).toContainText('솔로');
  await expect(card).toContainText('협력');

  await page.locator('#plays-tab-add-btn').click();
  const overlay = page.locator('#play-record-modal-overlay');
  await expect(overlay).toBeVisible();
  const search = page.locator('#play-game-search-input');
  if (await search.isVisible()) {
    await search.fill('배지게임');
    await overlay.getByText('배지게임', { exact: true }).first().click();
  }
  await overlay.getByRole('button', { name: '승리' }).click();
  await page.locator('#play-form-save-btn').click();
  const chest = page.locator('#treasure-reveal');
  if (await chest.isVisible()) await page.locator('#treasure-skip-btn').click();

  const toast = page.locator('#toast-container');
  await expect(toast).toHaveAttribute('role', 'status');
  await expect(toast).toHaveAttribute('aria-live', 'polite');
  await expect(toast).toBeVisible();
  await expect(toast).toContainText('플레이 기록을 저장했습니다');
  const toastZ = await toast.evaluate((el) => Number.parseInt(getComputedStyle(el).zIndex, 10));
  expect(toastZ).toBeGreaterThan(60);
  const toastBox = await toast.boundingBox();
  expect(toastBox).not.toBeNull();
  expect((toastBox?.y ?? 0) + (toastBox?.height ?? 0)).toBeGreaterThan(500);
});

test('chips and the filter sheet work from the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/', { waitUntil: 'networkidle' });
  await skipChest(page);
  const uid = await requireUid(page);
  await putRows(page, [
    { store: 'games', row: gameRow({ id: 'key-game', userId: uid, title: '키보드게임', ownershipStatus: '보유중' }) }
  ]);
  await page.reload({ waitUntil: 'networkidle' });
  await skipChest(page);
  await page.locator('#nav-tab-games').click();
  await page.locator('#games-open-filters-btn').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#filter-bottom-sheet')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#filter-bottom-sheet')).toHaveCount(0);
});

test('German labels at 360px do not create sideways scroll', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('boardlog_ui_locale', 'de');
  });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/', { waitUntil: 'networkidle' });
  await skipChest(page);
  const overflowHome = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflowHome).toBeLessThanOrEqual(1);
  await page.locator('#nav-tab-games').click();
  const overflowGames = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflowGames).toBeLessThanOrEqual(1);
});
