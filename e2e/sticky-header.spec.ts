import { expect, test, type Page } from '@playwright/test';
import { stickyHeaderFits } from '../src/utils/stickyHeader';

async function skipChest(page: Page) {
  const reveal = page.locator('#treasure-reveal');
  if (await reveal.isVisible()) await page.locator('#treasure-skip-btn').click();
  await expect(reveal).toBeHidden();
}

const PHONES = [
  { width: 360, height: 640 },
  { width: 390, height: 844 }
];

test('the sticky header stays compact and does not cover section titles', async ({ page }) => {
  for (const viewport of PHONES) {
    await page.setViewportSize(viewport);
    await page.goto('/', { waitUntil: 'networkidle' });
    await skipChest(page);

    const header = page.locator('#top-app-header');
    await expect(header).toBeVisible();
    const box = await header.boundingBox();
    expect(box).not.toBeNull();
    expect(stickyHeaderFits(box?.height ?? 999, viewport.height)).toBe(true);

    await page.locator('#nav-tab-games').click();
    const title = page.locator('#games-tab-title');
    await title.scrollIntoViewIfNeeded();
    const titleBox = await title.boundingBox();
    const headerBox = await header.boundingBox();
    expect(titleBox).not.toBeNull();
    expect(headerBox).not.toBeNull();
    expect((titleBox?.y ?? 0) + 1).toBeGreaterThanOrEqual((headerBox?.y ?? 0) + (headerBox?.height ?? 0) - 1);

    await page.evaluate(() => window.scrollTo(0, 400));
    const stuck = await header.evaluate((el) => getComputedStyle(el).position);
    expect(stuck).toBe('sticky');
    const afterScroll = await header.boundingBox();
    expect(afterScroll?.y ?? 99).toBeLessThanOrEqual(1);
  }
});
