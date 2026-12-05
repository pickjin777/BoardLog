import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { signInWithGoogleMock } from './helpers';

const shots = '/opt/cursor/artifacts';
mkdirSync(shots, { recursive: true });

test('admin stays closed for a guest and a nickname, and opens a catalog workshop for the owner', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/admin', { waitUntil: 'networkidle' });
  await expect(page.locator('#admin-locked')).toBeVisible();
  await expect(page.locator('#admin-workshop')).toHaveCount(0);
  await expect(page.locator('#admin-title')).toHaveCount(0);
  await expect(page.getByRole('navigation')).toHaveCount(0);

  await page.goto('/', { waitUntil: 'networkidle' });
  const skip = page.locator('#treasure-skip-btn');
  if (await skip.isVisible()) await skip.click();
  await expect(page.locator('a[href="/admin"]')).toHaveCount(0);
  await expect(page.locator('#bottom-navigation-bar')).not.toContainText('관리');
  await page.locator('#nav-tab-mypage').click();
  await expect(page.locator('#support-request-form')).toHaveCount(0);
  await expect(page.locator('#home-notices')).toHaveCount(0);

  await signInWithGoogleMock(page, {
    sub: 'nickname-admin',
    email: 'someone@gmail.com',
    emailVerified: true,
    name: '픽진'
  });
  await expect(page.locator('a[href="/admin"]')).toHaveCount(0);
  await page.goto('/admin', { waitUntil: 'networkidle' });
  await expect(page.locator('#admin-locked')).toBeVisible();
  await expect(page.locator('#admin-workshop')).toHaveCount(0);

  await page.goto('/', { waitUntil: 'networkidle' });
  await page.locator('#header-user-profile-btn').click();
  await page.locator('#auth-signout-btn').click();
  await signInWithGoogleMock(page, {
    sub: 'owner-admin',
    email: 'pickjin777@gmail.com',
    emailVerified: true,
    name: '진상두'
  });
  await expect(page.locator('#bottom-navigation-bar')).not.toContainText('관리');
  await expect(page.locator('a[href="/admin"]')).toHaveCount(0);

  await page.goto('/admin', { waitUntil: 'networkidle' });
  await expect(page.locator('#admin-workshop')).toBeVisible();
  await expect(page.locator('#admin-locked')).toHaveCount(0);
  await page.locator('#admin-add').click();
  await page.locator('#admin-mode-en').click();
  await page.locator('#admin-title').fill('Sample Expedition');
  await page.locator('#admin-title-en').fill('Sample Expedition');
  await page.locator('#admin-min-players').fill('2');
  await page.locator('#admin-max-players').fill('4');
  await page.locator('#admin-play-time').fill('40');
  await page.locator('#admin-weight').fill('1.8');
  await page.locator('#admin-tags').fill('타일');
  await expect(page.locator('#admin-title-help')).toContainText('한국어 이름을 만들지 마세요');
  await expect(page.locator('#admin-export')).toBeEnabled();
  await expect(page.locator('#admin-issues')).not.toContainText('한국어 이름을 만들지');

  for (const [width, height, name] of [
    [1280, 800, 'admin-1280'],
    [768, 1024, 'admin-768'],
    [390, 844, 'admin-390']
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `${shots}/${name}.png` });
  }

  await page.locator('#admin-nav-notices').click();
  await expect(page.locator('#admin-server-note')).toContainText('공지는 꺼져');
  await page.locator('#admin-nav-usage').click();
  await expect(page.locator('#admin-server-note')).toContainText('이용 집계는 꺼져');
  await page.locator('#admin-nav-requests').click();
  await expect(page.locator('#admin-server-note')).toContainText('문의는 꺼져');
});
