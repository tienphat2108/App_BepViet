import { expect, test } from '@playwright/test';
import { seedMemberSession } from './helpers/memberSession';

test('budget validates range with keyboard and privacy copy buttons have unique labels >= 44px in VI and EN at 320px', async ({ page }) => {
  await seedMemberSession(page);
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/#shopping');

  // 1. Vietnamese: budget range hint + validation before save (no silent clamping) + keyboard Enter/Escape
  const budgetSection = page.getByRole('region', { name: 'Ngân sách bếp và tiết kiệm chống lãng phí' });
  await expect(budgetSection).toBeVisible();
  await budgetSection.getByRole('button', { name: /Hạn mức:/ }).click();

  await expect(budgetSection.getByText(/Khoảng hợp lệ:\s*500\.000\s*đ\s*-\s*50\.000\.000\s*đ/)).toBeVisible();
  const budgetInput = budgetSection.getByLabel('Hạn mức ngân sách tháng (VND)');

  await budgetInput.fill('-5');
  await budgetInput.press('Enter');
  await expect(budgetSection.getByRole('alert')).toContainText('500.000');

  await budgetInput.fill('1e30');
  await budgetSection.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(budgetSection.getByRole('alert')).toContainText('50.000.000');

  await budgetInput.press('Escape');
  await expect(budgetSection.getByRole('button', { name: /4\.500\.000\s*đ/ })).toBeVisible();

  await budgetSection.getByRole('button', { name: /Hạn mức:/ }).click();
  await budgetSection.getByLabel('Hạn mức ngân sách tháng (VND)').fill('5000000');
  await budgetSection.getByLabel('Hạn mức ngân sách tháng (VND)').press('Enter');
  await expect(budgetSection.getByRole('button', { name: /5\.000\.000\s*đ/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  // 2. Vietnamese: Privacy modal 3 distinct copy button names and >= 44x44px touch targets at 320px
  await page.getByRole('button', { name: 'Chính sách riêng tư' }).click();
  const privacyDialog = page.getByRole('dialog', { name: /Chính sách riêng tư/i });
  await expect(privacyDialog).toBeVisible();

  const viCopyLabels = [
    'Sao chép mẫu yêu cầu Truy cập / Sửa dữ liệu',
    'Sao chép mẫu yêu cầu Rút đồng ý / Hạn chế',
    'Sao chép mẫu yêu cầu Xóa toàn bộ dữ liệu',
  ];
  for (const label of viCopyLabels) {
    const btn = privacyDialog.getByRole('button', { name: label, exact: true });
    await expect(btn).toBeVisible();
    const box = await btn.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  await page.keyboard.press('Escape');
  await expect(privacyDialog).toBeHidden();

  // 3. Switch to English via header language toggle and verify both budget validation and privacy copy labels
  await page.getByRole('button', { name: /^VI$/ }).first().click();

  const enBudgetSection = page.getByRole('region', { name: 'Monthly kitchen budget and waste savings' });
  await enBudgetSection.getByRole('button', { name: /Cap:/ }).click();
  await expect(enBudgetSection.getByText(/Valid range:\s*500,000 VND\s*-\s*50,000,000 VND/)).toBeVisible();
  const enBudgetInput = enBudgetSection.getByLabel('Monthly budget cap (VND)');
  await enBudgetInput.fill('-5');
  await enBudgetInput.press('Enter');
  await expect(enBudgetSection.getByRole('alert')).toContainText('500,000 VND');
  await enBudgetInput.press('Escape');

  await page.getByRole('button', { name: 'Privacy policy' }).click();
  const enPrivacyDialog = page.getByRole('dialog', { name: /Privacy Policy/i });
  await expect(enPrivacyDialog).toBeVisible();

  const enCopyLabels = [
    'Copy Access / Rectify request template',
    'Copy Withdraw / Restrict request template',
    'Copy Erase data request template',
  ];
  for (const label of enCopyLabels) {
    const btn = enPrivacyDialog.getByRole('button', { name: label, exact: true });
    await expect(btn).toBeVisible();
    const box = await btn.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
