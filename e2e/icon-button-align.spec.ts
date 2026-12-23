import { expect, test, type Locator, type Page } from '@playwright/test';
import { gameRow, playRow, putRows, requireUid } from './helpers';

test.use({ viewport: { width: 390, height: 844 } });

const CENTER_TOLERANCE_PX = 1.5;

async function skipChest(page: Page) {
  const skip = page.locator('#treasure-skip-btn');
  if (await skip.isVisible()) await skip.click();
  await expect(page.locator('#treasure-reveal')).toBeHidden();
}

async function iconOffset(button: Locator) {
  return button.evaluate((element) => {
    const icon = element.querySelector('svg');
    if (!icon) throw new Error('icon button has no svg');
    const box = element.getBoundingClientRect();
    const glyph = icon.getBoundingClientRect();
    return {
      dx: glyph.left + glyph.width / 2 - (box.left + box.width / 2),
      dy: glyph.top + glyph.height / 2 - (box.top + box.height / 2)
    };
  });
}

async function expectCentered(button: Locator, name: string) {
  await expect(button, name).toBeVisible();
  const { dx, dy } = await iconOffset(button);
  expect(Math.abs(dx), `${name} horizontal offset ${dx}`).toBeLessThanOrEqual(CENTER_TOLERANCE_PX);
  expect(Math.abs(dy), `${name} vertical offset ${dy}`).toBeLessThanOrEqual(CENTER_TOLERANCE_PX);
}

async function expectVisibleIconButtonsCentered(page: Page, screen: string) {
  const buttons = page.locator('button');
  const count = await buttons.count();
  let checked = 0;
  for (let index = 0; index < count; index += 1) {
    const button = buttons.nth(index);
    if (!(await button.isVisible())) continue;
    const iconOnly = await button.evaluate((element) => {
      const icons = element.querySelectorAll(':scope > svg');
      const label = (element.textContent ?? '').replace(/\s+/g, '');
      return icons.length === 1 && element.childElementCount === 1 && label.length === 0;
    });
    if (!iconOnly) continue;
    const label =
      (await button.getAttribute('aria-label')) || (await button.getAttribute('id')) || `${screen} icon ${index}`;
    await expectCentered(button, `${screen}: ${label}`);
    checked += 1;
  }
  expect(checked, `${screen} icon-only buttons`).toBeGreaterThan(0);
}

test('icon-only buttons keep the glyph in the middle on a 390px phone', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  await skipChest(page);

  const uid = await requireUid(page);
  await putRows(page, [
    { store: 'games', row: gameRow({ id: 'align-game', userId: uid, title: '정렬게임', createdAt: '2026.01.01' }) },
    {
      store: 'plays',
      row: { ...playRow('align-play', uid, 'align-game', '정렬게임', true), location: '우리 집' }
    }
  ]);
  await page.reload({ waitUntil: 'networkidle' });
  await skipChest(page);

  await page.locator('#nav-tab-games').click();
  await expectCentered(page.getByRole('button', { name: '격자 보기' }), '격자 보기');
  await expectCentered(page.getByRole('button', { name: '목록 보기' }), '목록 보기');
  await expectVisibleIconButtonsCentered(page, 'games');

  await page.locator('#games-add-game-btn').click();
  await expect(page.locator('#game-form-close-btn')).toBeVisible();
  await expectCentered(page.locator('#game-form-close-btn'), '게임 등록 닫기');
  await expectVisibleIconButtonsCentered(page, 'game form');
  await page.locator('#game-form-close-btn').click();

  await page.locator('#nav-tab-plays').click();
  await page.locator('#play-share-btn-align-play').click();
  await expect(page.locator('#play-share-sheet')).toBeVisible();
  const shareClose = page.locator('#play-share-sheet').getByRole('button', { name: '닫기' });
  await expectCentered(shareClose, '결과 공유 닫기');
  await expectVisibleIconButtonsCentered(page, 'share sheet');
  await shareClose.click();
  await expect(page.locator('#play-share-sheet')).toBeHidden();

  await page.locator('#play-card-align-play').click();
  await expect(page.locator('#play-detail-modal-overlay')).toBeVisible();
  await expectCentered(
    page.locator('#play-detail-modal-overlay').getByRole('button', { name: '닫기' }),
    '기록 상세 닫기'
  );
  await expectVisibleIconButtonsCentered(page, 'play detail');
  await page.locator('#play-detail-modal-overlay').getByRole('button', { name: '기록 수정' }).click();
  await expect(page.locator('#play-form-close-btn')).toBeVisible();
  await expectCentered(page.locator('#play-form-close-btn'), '기록 수정 닫기');
  await expectVisibleIconButtonsCentered(page, 'play form');
});

test('suggested places omit 친구 집 and mark only the chosen chip', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  await skipChest(page);

  const uid = await requireUid(page);
  await putRows(page, [
    { store: 'games', row: gameRow({ id: 'place-game', userId: uid, title: '장소게임', createdAt: '2026.01.01' }) },
    {
      store: 'plays',
      row: { ...playRow('place-play', uid, 'place-game', '장소게임', true), location: '친구 집' }
    }
  ]);
  await page.reload({ waitUntil: 'networkidle' });
  await skipChest(page);

  await page.locator('#nav-tab-plays').click();
  await page.locator('#play-card-place-play').click();
  await expect(page.locator('#play-detail-modal-overlay')).toContainText('친구 집');
  await page.locator('#play-detail-modal-overlay').getByRole('button', { name: '기록 수정' }).click();

  const location = page.locator('#play-input-location');
  await expect(location).toHaveValue('친구 집');
  await expect(page.getByRole('button', { name: '친구 집' })).toHaveCount(0);

  await page.getByRole('button', { name: '우리 집' }).click();
  await expect(location).toHaveValue('우리 집');
  await expect(page.getByRole('button', { name: '우리 집' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: '보드게임 카페' })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: '동호회 모임' })).toHaveAttribute('aria-pressed', 'false');
});
