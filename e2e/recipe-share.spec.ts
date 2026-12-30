import { expect, test } from '@playwright/test';
import { CORE_VIETNAMESE_RECIPES } from '../src/data/coreRecipes';
import { buildRecipeShareUrl } from '../src/utils/recipeShareUrl';
import { seedMemberSession } from './helpers/memberSession';

test('member copies a recipe link and guest opens it directly without a community login', async ({ page, context }) => {
  await seedMemberSession(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (text: string) => sessionStorage.setItem('test-link', text) },
    });
  });
  await page.goto('/');
  await page.getByText('Thịt Kho Tàu Nước Dừa').first().click();
  const dialog = page.getByRole('dialog', { name: /Chi tiết công thức/i });
  await dialog.getByRole('button', { name: /Chia sẻ công thức/i }).click();
  await expect(dialog.getByText('Đã sao chép liên kết công thức.')).toBeVisible();
  const link = await page.evaluate(() => sessionStorage.getItem('test-link'));
  expect(link).toContain('?recipe=thit-kho-tau');
  // Mở liên kết trực tiếp ở phiên khách chưa đăng nhập
  const guestPage = await context.newPage();
  await guestPage.addInitScript(() => {
    localStorage.removeItem('bepviet_auth_session_v1');
    localStorage.removeItem('bepviet_user_v1');
  });
  await guestPage.goto(link!);
  const guestDialog = guestPage.getByRole('dialog', { name: /Chi tiết công thức/i });
  await expect(guestDialog).toContainText('Thịt Kho Tàu Nước Dừa');
  await expect(guestPage).not.toHaveURL(/recipe=/);
  await guestPage.close();
});

test('custom link opens a private preview without saving or publishing it', async ({ page, baseURL }) => {
  const title = 'Công thức chia sẻ thử';
  const link = buildRecipeShareUrl({ ...CORE_VIETNAMESE_RECIPES[0], title, isCustom: true }, baseURL);
  await page.goto(link!);
  const dialog = page.getByRole('dialog', { name: /Chi tiết công thức/i });
  await expect(dialog).toContainText(title);
  await expect(dialog).toContainText('Bản xem trước');
  await expect(dialog.getByRole('button', { name: /Thêm vào món yêu thích|Lưu vào thư mục/ })).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: /Chia sẻ công thức/i })).toHaveCount(0);
  await expect(page).not.toHaveURL(/sharedRecipe=/);
  expect(await page.evaluate(() => localStorage.getItem('bepviet_custom_recipes_v1') ?? '')).not.toContain(title);
});

test('share fallback and cook journal delete avoid native prompt/confirm dialogs', async ({ page }) => {
  await seedMemberSession(page);
  let nativeDialogFired = false;
  page.on('dialog', async (d) => {
    nativeDialogFired = true;
    await d.dismiss();
  });

  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async () => { throw new Error('blocked'); } },
    });
  });

  await page.goto('/');
  await page.getByText('Thịt Kho Tàu Nước Dừa').first().click();
  const dialog = page.getByRole('dialog', { name: /Chi tiết công thức/i });

  // Clipboard blocked -> inline selectable input instead of window.prompt.
  await dialog.getByRole('button', { name: /Chia sẻ công thức/i }).click();
  const fallbackInput = dialog.getByRole('textbox', { name: 'Liên kết công thức để sao chép' });
  await expect(fallbackInput).toBeVisible();
  await expect(fallbackInput).toHaveValue(/\?recipe=thit-kho-tau/);
  const closeFallback = dialog.getByRole('status').getByRole('button', { name: 'Đóng' });
  await expect.poll(async () => (await closeFallback.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  await closeFallback.click();
  await expect(fallbackInput).toHaveCount(0);

  // Cook journal delete -> 2-step inline confirm instead of window.confirm.
  await dialog.getByText(/Nhật ký nấu ăn/).click();
  await dialog.getByRole('radio', { name: '5★' }).check();
  await dialog.getByRole('textbox', { name: 'Lần sau' }).fill('Giảm 1 chút đường');
  await dialog.getByRole('button', { name: /Lưu lần nấu/ }).click();
  const entryNote = dialog.getByText('Giảm 1 chút đường', { exact: true });
  await expect(entryNote).toBeVisible();

  await dialog.getByRole('button', { name: /Xóa lần nấu/ }).first().click();
  const cancelBtn = dialog.getByRole('button', { name: 'Hủy' });
  const confirmBtn = dialog.getByRole('button', { name: 'Xác nhận xóa' });
  await expect(confirmBtn).toBeVisible();
  expect((await confirmBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  await cancelBtn.click();
  await expect(entryNote).toBeVisible();

  await dialog.getByRole('button', { name: /Xóa lần nấu/ }).first().click();
  await dialog.getByRole('button', { name: 'Xác nhận xóa' }).click();
  await expect(entryNote).toHaveCount(0);

  expect(nativeDialogFired).toBe(false);
});
