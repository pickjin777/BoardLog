import { expect, test } from '@playwright/test';
import { gameRow, putRows, requireUid } from './helpers';

test('the catalog sheet has one PDF action in the bottom bar and room for the list', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 915 });
  await page.goto('/', { waitUntil: 'networkidle' });
  const reveal = page.locator('#treasure-reveal');
  if (await reveal.isVisible()) await page.locator('#treasure-skip-btn').click();

  const uid = await requireUid(page);
  await putRows(
    page,
    Array.from({ length: 36 }, (_, index) => ({
      store: 'games' as const,
      row: gameRow({
        id: `cat_${index}`,
        userId: uid,
        title: `수록게임 ${String(index + 1).padStart(2, '0')}`,
        minPlayers: 1,
        maxPlayers: 4,
        playTime: 30,
        weight: 2.5,
        storageLocation: '거실'
      })
    }))
  );
  await page.reload({ waitUntil: 'networkidle' });
  if (await page.locator('#treasure-reveal').isVisible()) await page.locator('#treasure-skip-btn').click();

  await page.locator('#nav-tab-games').click();
  await page.locator('#games-print-catalog-btn').click();
  await page.locator('#printable-catalog-document').waitFor();

  const pdf = page.getByRole('button', { name: 'PDF로 저장' });
  await expect(pdf).toHaveCount(1);
  await expect(page.locator('#catalog-print-btn')).toHaveCount(1);
  await expect(pdf).toHaveAttribute('id', 'catalog-print-btn');
  await expect(page.locator('#game-catalog-modal-overlay button[aria-label="닫기"]')).toHaveCount(1);

  const searchBox = await page.getByRole('textbox', { name: '도록 내 검색' }).boundingBox();
  const pdfBox = await pdf.boundingBox();
  expect(searchBox && pdfBox && pdfBox.y > searchBox.y + 80).toBe(true);

  await page.getByRole('button', { name: '옵션', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: '사진 표시' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: '보관위치 강조' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: '표지/통계 포함' })).toBeVisible();

  const visibleRows = await page.evaluate(() => {
    const scroller = document.querySelector('#catalog-sheet-scroll');
    const bar = document.querySelector('#catalog-sheet-actions');
    const row = document.querySelector('#printable-catalog-document tbody tr');
    if (!scroller || !bar || !row) return 0;
    const top = scroller.getBoundingClientRect().top;
    scroller.scrollTop += row.getBoundingClientRect().top - top;
    const limit = bar.getBoundingClientRect().top;
    return [...document.querySelectorAll('#printable-catalog-document tbody tr')].filter((item) => {
      const box = item.getBoundingClientRect();
      return Math.min(box.bottom, limit) - Math.max(box.top, top) > box.height * 0.7;
    }).length;
  });
  expect(visibleRows).toBeGreaterThanOrEqual(10);

  const lastHeaderFullyVisible = await page.evaluate(() => {
    const scroller = document.querySelector('#printable-catalog-document table')?.parentElement;
    const last = document.querySelector('#printable-catalog-document thead th:last-child');
    if (!scroller || !last) return false;
    scroller.scrollLeft = scroller.scrollWidth;
    const view = scroller.getBoundingClientRect();
    const cell = last.getBoundingClientRect();
    return cell.right <= view.right + 1 && cell.left >= view.left;
  });
  expect(lastHeaderFullyVisible).toBe(true);
});
