import { expect, test } from '@playwright/test';
import { signInWithGoogleMock, visible } from './helpers';

test.use({ viewport: { width: 390, height: 844 } });

test('Google sign-in is off without a client id, and chest skins follow the verified email', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  const skip = page.locator('#treasure-skip-btn');
  if (await skip.isVisible()) await skip.click();

  await page.locator('#header-user-profile-btn').click();
  const modal = page.locator('#auth-modal-backdrop');
  await visible('로그인', modal.getByRole('heading', { name: '로그인' }));
  const google = page.locator('#auth-google-btn');
  await expect(google).toBeDisabled();
  await expect(google).toContainText('Google로 계속하기');
  await expect(page.locator('#auth-google-note')).toContainText('아직 설정하지 않았어요');
  await expect(page.locator('#auth-guest-btn')).toBeEnabled();
  await expect(page.locator('#auth-modal-backdrop > div')).toHaveCSS('opacity', '1');
  await page.screenshot({ path: '/opt/cursor/artifacts/google-login-390.png' });
  await page.locator('#auth-modal-close-btn').click();

  await page.locator('#nav-tab-mypage').click();
  const cream = page.locator('#chest-lock-list button', { hasText: '크림 미플 잠금' });
  await expect(cream).toBeDisabled();

  await signInWithGoogleMock(page, {
    sub: 'nickname-only',
    email: 'someone@gmail.com',
    emailVerified: true,
    name: '픽진'
  });
  await page.locator('#nav-tab-mypage').click();
  await expect(page.getByRole('heading', { name: '픽진' })).toBeVisible();
  await expect(page.getByText('someone@gmail.com')).toBeVisible();
  await expect(page.getByText('Google 계정', { exact: true })).toBeVisible();
  await expect(page.locator('#chest-lock-list button', { hasText: '크림 미플 잠금' })).toBeDisabled();

  await page.locator('#header-user-profile-btn').click();
  await page.locator('#auth-signout-btn').click();
  await page.waitForFunction(
    () => JSON.parse(localStorage.getItem('boardlog_active_user') ?? 'null')?.isAnonymous === true
  );

  await signInWithGoogleMock(page, {
    sub: 'owner-mail',
    email: 'pickjin777@gmail.com',
    emailVerified: true,
    name: '진상두'
  });
  await page.locator('#nav-tab-mypage').click();
  await expect(page.getByRole('paragraph').filter({ hasText: 'pickjin777@gmail.com' })).toBeVisible();
  const ownerCream = page.locator('#chest-lock-list button', { hasText: '크림 미플 잠금' });
  await expect(ownerCream).toBeEnabled();
  await expect(page.getByText('Google 계정으로 로그인했습니다')).toBeHidden({ timeout: 6000 });
  await page.locator('#mypage-storage-status').scrollIntoViewIfNeeded();
  await page.screenshot({ path: '/opt/cursor/artifacts/google-mypage-390.png' });
});
