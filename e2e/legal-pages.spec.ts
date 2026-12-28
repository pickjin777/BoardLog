import { expect, test } from '@playwright/test';
import { hasText, visible } from './helpers';

test('public policy pages need no login and switch between Korean and English', async ({ page }) => {
  await page.goto('/privacy', { waitUntil: 'networkidle' });
  await visible('개인정보 제목', page.getByRole('heading', { name: '개인정보 처리방침' }));
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    'https://boardlog-app.vercel.app/privacy'
  );
  await expect(page.locator('main a[href="https://boardlog-app.vercel.app"]')).toHaveCount(1);
  await hasText('개발자', page.locator('main'), '진상두');
  await page.getByRole('button', { name: 'English' }).click();
  await visible('영어 제목', page.getByRole('heading', { name: 'Privacy policy' }));
  await hasText('영어 이름', page.locator('main'), 'Sangdu Jin');

  await page.goto('/terms', { waitUntil: 'networkidle' });
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    'https://boardlog-app.vercel.app/terms'
  );
  await visible('영어가 다음 페이지에도 남음', page.getByRole('heading', { name: 'Terms of use' }));
  await page.getByRole('button', { name: '한국어' }).click();
  await visible('약관 제목', page.getByRole('heading', { name: '이용약관' }));

  await page.goto('/account-deletion', { waitUntil: 'networkidle' });
  await visible('삭제 안내 제목', page.getByRole('heading', { name: '보드로그 계정 삭제' }));
  await expect(page.locator('main')).toContainText('서버 계정으로 저장되지 않습니다');
});
