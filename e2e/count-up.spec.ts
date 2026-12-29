import { expect, test, type Page } from '@playwright/test';
import { gameRow, playRow, putRows, requireUid } from './helpers';

async function skipChest(page: Page) {
  const reveal = page.locator('#treasure-reveal');
  if (await reveal.isVisible()) await page.locator('#treasure-skip-btn').click();
  await expect(reveal).toBeHidden();
}

test('home summary counts land on the real totals', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/', { waitUntil: 'networkidle' });
  await skipChest(page);
  const uid = await requireUid(page);
  await putRows(page, [
    { store: 'games', row: gameRow({ id: 'count-a', userId: uid, title: '카운트게임' }) },
    { store: 'games', row: gameRow({ id: 'count-b', userId: uid, title: '카운트게임둘' }) },
    { store: 'plays', row: playRow('count-play', uid, 'count-a', '카운트게임', true) }
  ]);
  await page.reload({ waitUntil: 'networkidle' });
  await skipChest(page);
  await expect(page.locator('#home-kpi-games-count')).toHaveText('2');
  await expect(page.locator('#home-kpi-games')).toContainText('2');
  await expect(page.locator('#home-kpi-winrate')).toHaveText('100%');
  await page.locator('#nav-tab-games').click();
  await expect(page.getByText('총 2개의 게임')).toBeVisible();
  await page.locator('#nav-tab-plays').click();
  await expect(page.getByText('총 1회의 플레이 기록')).toBeVisible();
});

test('reduced motion shows the final summary numbers at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/', { waitUntil: 'networkidle' });
  await skipChest(page);
  const uid = await requireUid(page);
  await putRows(page, [
    { store: 'games', row: gameRow({ id: 'reduce-a', userId: uid, title: '모션게임' }) },
    { store: 'plays', row: playRow('reduce-play', uid, 'reduce-a', '모션게임', false) }
  ]);
  await page.reload({ waitUntil: 'networkidle' });
  await skipChest(page);
  await expect(page.locator('#home-kpi-games-count')).toHaveText('1');
  await expect(page.locator('#home-kpi-winrate')).toHaveText('0%');
});
