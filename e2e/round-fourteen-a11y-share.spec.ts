import { expect, test } from '@playwright/test';
import { seedMemberSession } from './helpers/memberSession';

test.beforeEach(async ({ page }) => {
  await seedMemberSession(page);
});

test('recipe card title opens detail modal with keyboard Enter', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('img.hero-settle')).toBeVisible();

  const titleButton = page.locator('article h3 button[type="button"]').first();
  await titleButton.scrollIntoViewIfNeeded();
  await expect(titleButton).toBeVisible();
  expect((await titleButton.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  const titleText = ((await titleButton.textContent()) ?? '').trim();
  expect(titleText.length).toBeGreaterThan(0);

  await titleButton.focus();
  await expect(titleButton).toBeFocused();
  await page.keyboard.press('Enter');

  const dialog = page.getByRole('dialog', { name: /Chi tiết công thức/i });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(titleText);
});

test('shopping list and family poll show selectable copy fallback at 320px when clipboard fails', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async () => {
          throw new Error('clipboard blocked');
        },
      },
    });
  });

  await page.goto('/');

  // 1. Shopping list fallback + stale reset on item change
  await page.getByRole('button', { name: /Đi Chợ/i }).first().click();
  const addItemBtn = page.locator('main form button[type="submit"]').first();
  await page.getByRole('textbox', { name: 'Tên nguyên liệu' }).fill('Thịt ba chỉ');
  await page.getByRole('textbox', { name: 'Số lượng' }).fill('500g');
  await addItemBtn.click();

  await page.getByRole('button', { name: 'Chia sẻ Zalo/SMS' }).click();
  const shoppingFallback = page.getByRole('textbox', { name: 'Danh sách đi chợ để sao chép' });
  await expect(shoppingFallback).toBeVisible();
  await expect(shoppingFallback).toHaveValue(/Thịt ba chỉ \(500g\)/);

  const shoppingClose = page.getByRole('status').getByRole('button', { name: 'Đóng' });
  await expect.poll(async () => (await shoppingClose.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

  const shoppingOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(shoppingOverflow).toBeLessThanOrEqual(1);

  // Adding another item clears the stale fallback box automatically.
  await page.getByRole('textbox', { name: 'Tên nguyên liệu' }).fill('Hành lá');
  await page.getByRole('textbox', { name: 'Số lượng' }).fill('1 bó');
  await addItemBtn.click();
  await expect(shoppingFallback).toHaveCount(0);

  await page.getByRole('button', { name: 'Chia sẻ Zalo/SMS' }).click();
  await expect(shoppingFallback).toHaveValue(/Thịt ba chỉ/);
  await expect(shoppingFallback).toHaveValue(/Hành lá/);
  await shoppingClose.click();
  await expect(shoppingFallback).toHaveCount(0);

  // 2. Family kitchen dinner poll fallback
  await page.getByRole('button', { name: /Thực Đơn/i }).first().click();
  const familySection = page.locator('section[aria-label="Không gian Bếp Gia Đình"]');
  await expect(familySection).toBeVisible();
  await familySection.getByRole('button', { name: 'Tạo bình chọn tối nay' }).click();
  await familySection.getByRole('button', { name: 'Sao chép bình chọn' }).click();

  const pollFallback = familySection.getByRole('textbox', { name: 'Bình chọn bữa tối để sao chép' });
  await expect(pollFallback).toBeVisible();
  await expect.poll(async () => (await pollFallback.inputValue()).trim().length).toBeGreaterThan(20);

  const pollClose = familySection.getByRole('status').getByRole('button', { name: 'Đóng' });
  await expect.poll(async () => (await pollClose.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);

  const pollOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(pollOverflow).toBeLessThanOrEqual(1);

  await pollClose.click();
  await expect(pollFallback).toHaveCount(0);
});

test('dismissing native share sheet with AbortError does not open manual fallback', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async () => {
        throw new DOMException('Share canceled', 'AbortError');
      },
    });
  });

  await page.goto('/');
  await page.getByRole('button', { name: /Đi Chợ/i }).first().click();
  await page.getByRole('textbox', { name: 'Tên nguyên liệu' }).fill('Trứng vịt');
  await page.locator('main form button[type="submit"]').first().click();
  await page.getByRole('button', { name: 'Chia sẻ Zalo/SMS' }).click();

  await expect(page.getByRole('textbox', { name: 'Danh sách đi chợ để sao chép' })).toHaveCount(0);
});
