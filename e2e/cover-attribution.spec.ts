import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { gameRow, putRows, requireUid, shotPath } from './helpers';

const covers = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../data/research/wikimedia-covers-verified.json'), 'utf8')
) as {
  id: string;
  title: string;
  image_url: string;
  image_source: string;
  image_license: string;
  image_credit: string;
}[];

test.use({ viewport: { width: 390, height: 844 } });

async function skipChest(page: Page) {
  const skip = page.locator('#treasure-skip-btn');
  if (await skip.isVisible()) await skip.click();
  await expect(page.locator('#treasure-reveal')).toBeHidden();
}

const azul = covers.find((row) => row.id === 'seed-6');
if (!azul) throw new Error('seed-6 missing from verified covers');

test('a verified cover uses a Commons thumbnail and names the author, license, and source', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  await skipChest(page);
  const uid = await requireUid(page);
  await putRows(page, [
    {
      store: 'games',
      row: gameRow({
        id: 'cover-yes',
        userId: uid,
        title: azul.title,
        titleEn: 'Azul',
        imageUrl: azul.image_url,
        imageSource: azul.image_source,
        imageLicense: azul.image_license,
        imageCredit: azul.image_credit
      })
    },
    {
      store: 'games',
      row: gameRow({ id: 'cover-no', userId: uid, title: '다빈치 코드', titleEn: 'Da Vinci Code', imageUrl: '' })
    }
  ]);
  await page.reload({ waitUntil: 'networkidle' });
  await skipChest(page);
  await page.locator('#nav-tab-games').click();

  const framed = page.locator('#game-card-cover-yes [data-cover="framed"]');
  await expect(framed).toBeVisible();
  await expect(framed).toContainText(azul.title);
  const shelfImage = framed.locator('img');
  await expect(shelfImage).toHaveAttribute('src', /\/wikipedia\/commons\/thumb\/.*\/330px-/);
  await expect(shelfImage).toHaveAttribute('loading', 'lazy');
  const shelfFit = await shelfImage.evaluate((img) => getComputedStyle(img).objectFit);
  expect(shelfFit).toBe('cover');
  const insets = await framed.evaluate((root) => {
    const img = root.querySelector('img');
    if (!img) return null;
    const rootBox = root.getBoundingClientRect();
    const imgBox = img.getBoundingClientRect();
    return {
      left: imgBox.left - rootBox.left,
      top: imgBox.top - rootBox.top,
      right: rootBox.right - imgBox.right,
      bottom: rootBox.bottom - imgBox.bottom
    };
  });
  expect(insets?.left).toBeGreaterThan(4);
  expect(insets?.right).toBeGreaterThan(4);
  expect(insets?.top).toBeGreaterThan(4);
  expect(insets?.bottom).toBeGreaterThan(12);
  await expect(page.locator('#game-card-cover-no [data-temporary-cover="true"]')).toBeVisible();
  await expect(page.locator('#game-card-cover-no img')).toHaveCount(0);
  await expect
    .poll(async () => shelfImage.evaluate((img: HTMLImageElement) => img.naturalWidth), { timeout: 20_000 })
    .toBeGreaterThan(0);
  await page.screenshot({ path: shotPath('cover-shelf.png') });
  await page.getByRole('button', { name: '목록 보기' }).click();
  await page.screenshot({ path: shotPath('cover-list.png') });

  await page.locator('#game-list-item-cover-yes button').click();
  const attribution = page.locator('#game-detail-attribution');
  await expect(attribution).toBeVisible();
  await expect(attribution).toContainText(azul.image_credit);
  await expect(attribution).toContainText('CC0');
  await expect(attribution.getByRole('link', { name: 'CC0' })).toHaveAttribute(
    'href',
    'https://creativecommons.org/publicdomain/zero/1.0/'
  );
  await expect(attribution.getByRole('link', { name: '위키미디어 공용' })).toHaveAttribute('href', azul.image_source);
  const detailImage = page.locator('#game-detail-cover [data-cover="framed"] img');
  await expect(detailImage).toHaveAttribute('src', /\/960px-/);
  await expect(detailImage).toHaveAttribute('loading', 'eager');
  await expect
    .poll(async () => detailImage.evaluate((img: HTMLImageElement) => img.naturalWidth), { timeout: 20_000 })
    .toBeGreaterThan(0);
  await page.screenshot({ path: shotPath('cover-detail.png') });
  await page.locator('#game-detail-modal-overlay').getByRole('button', { name: '닫기' }).click();

  await page.locator('#game-list-item-cover-no button').click();
  await expect(page.locator('#game-detail-attribution')).toHaveCount(0);
  await expect(page.locator('#game-detail-cover [data-temporary-cover="true"]')).toBeVisible();
  await page.screenshot({ path: shotPath('cover-detail-empty.png') });
});
