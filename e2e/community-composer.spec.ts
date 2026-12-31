import { expect, test } from '@playwright/test';
import { seedMemberSession } from './helpers/memberSession';

for (const width of [1024, 390, 320]) {
  test(`Composer keeps Vietnamese accents and supports mood changes at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 576 });
    const name = width === 320 ? 'Người Dùng Nguyễn Thị Huyền Ánh' : 'Người Dùng';
    await seedMemberSession(page, { name });
    await page.goto('/#community');
    await page.getByRole('button', { name: 'Viết bài', exact: true }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Soạn bài viết' });
    const author = dialog.getByText(name, { exact: true });
    await expect(author).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(await author.evaluate(el => {
      const style = getComputedStyle(el);
      return parseFloat(style.lineHeight) >= parseFloat(style.fontSize) * 1.35 &&
        el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight;
    })).toBe(true);
    const mood = dialog.getByRole('button', { name: 'Trạng thái', exact: true });
    for (const option of ['Buồn', 'Nhớ nhà']) {
      await mood.click();
      await dialog.getByRole('button', { name: new RegExp(option) }).click();
      await expect(dialog.getByText(new RegExp(option))).toBeVisible();
    }
    await dialog.getByRole('button', { name: 'Gỡ trạng thái' }).click();
    await expect(dialog.getByText(/Nhớ nhà|Buồn/)).toHaveCount(0);
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  });
}
