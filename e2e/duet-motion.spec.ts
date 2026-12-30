import { expect, test } from '@playwright/test';

test('AppBootSplash plays Duet-style wave curtain on page load, auto-dismisses cleanly, and skips under reduced motion', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const splash = page.locator('[data-boot-splash="true"]');
  // Splash renders immediately on load without blocking clicks and unmounts cleanly once finished
  await expect(splash).toBeVisible();
  await expect(splash).toHaveCount(0, { timeout: 3_000 });

  // Reduced motion skips the splash immediately
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(splash).toHaveCount(0);
});

test('LoginView morphs 3-layer terracotta waves and anchored form cleanly at 320px and respects reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');

  // Trên bản mobile (<= 767px), khách vào thẳng màn hình LoginView mà không có chế độ khách.
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toBeVisible();
  await expect(heading).toHaveText('Chào mừng trở lại');

  const waveLogin = page.locator('[data-wave-variant="login"]:visible').first();
  await expect(waveLogin).toBeVisible();

  const showPwBtn = page.getByRole('button', { name: /Hiện mật khẩu/i });
  await expect(showPwBtn).toHaveCount(1);
  const showPwBox = await showPwBtn.boundingBox();
  expect(showPwBox && showPwBox.width >= 44 && showPwBox.height >= 44).toBe(true);

  const loginOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(loginOverflow).toBeLessThanOrEqual(1);

  // Switch to Register -> wave flips phase/palette, shared Email/Password stay single in DOM
  await page.getByRole('button', { name: 'Đăng Ký', exact: true }).click();
  await expect(page.locator('[data-wave-variant="register"]:visible').first()).toBeVisible();
  await expect(heading).toHaveText('Tạo bếp mới của bạn');
  await expect(page.getByPlaceholder(/Ví dụ: Nguyễn Văn A/i)).toBeVisible();
  await expect(page.getByLabel('Địa chỉ email')).toHaveCount(1);
  await expect(showPwBtn).toHaveCount(1);

  const registerOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(registerOverflow).toBeLessThanOrEqual(1);

  // Quick bottom toggle switches smoothly back to Login
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).last().click();
  await expect(page.locator('[data-wave-variant="login"]:visible').first()).toBeVisible();
  await expect(heading).toHaveText('Chào mừng trở lại');

  // Reduced motion must keep clip-wiped heading immediately visible
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('button', { name: 'Đăng Ký', exact: true }).click();
  const headingStyle = await heading.evaluate((el) => {
    const parent = el.parentElement ?? el;
    const cs = getComputedStyle(parent);
    return { opacity: cs.opacity, clipPath: cs.clipPath };
  });
  expect(headingStyle.opacity).toBe('1');
  expect(headingStyle.clipPath).toBe('none');
});

test('LoginView left brand panel, card wave header, and color-scheme switch cleanly between Dark and Light mode', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.locator('header').getByRole('button', { name: /Đăng nhập/i }).click();

  const asideWave = page.locator('aside [data-wave-variant="login"]');
  const cardHeading = page.getByRole('heading', { level: 1 });
  const themeBtn = page.getByRole('button', { name: /Đổi giao diện Sáng \/ Tối/i });

  await expect(asideWave).toBeVisible();
  // Default Light mode -> sunlit cream wave (#FBF3EC) & dark ink heading, light color-scheme
  const lightSnapshot = await page.evaluate(() => {
    const wave = document.querySelector('aside [data-wave-variant="login"]') as HTMLElement;
    const h1 = document.querySelector('h1') as HTMLElement;
    return {
      scheme: getComputedStyle(document.documentElement).colorScheme,
      waveBg: getComputedStyle(wave).backgroundColor,
      h1Color: getComputedStyle(h1).color,
    };
  });
  expect(lightSnapshot.scheme).toContain('light');
  expect(lightSnapshot.waveBg).toBe('rgb(251, 243, 236)');

  // Toggle to Dark mode -> deep espresso wave (#2C1912) & white heading, dark color-scheme
  await themeBtn.click();
  await expect.poll(async () => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toContain('dark');
  await expect.poll(async () =>
    asideWave.evaluate((el) => getComputedStyle(el).backgroundColor),
  ).toBe('rgb(44, 25, 18)');
  await expect.poll(async () =>
    cardHeading.evaluate((el) => getComputedStyle(el).color),
  ).toBe('rgb(255, 255, 255)');

  // Toggle back to Light mode -> left panel AND heading cleanly return to Light palette
  await themeBtn.click();
  await expect.poll(async () =>
    asideWave.evaluate((el) => getComputedStyle(el).backgroundColor),
  ).toBe('rgb(251, 243, 236)');
  await expect.poll(async () =>
    cardHeading.evaluate((el) => getComputedStyle(el).color),
  ).toBe(lightSnapshot.h1Color);
});

test('Register flow on unified LoginView, AuthModal wave header, and ShoppingList sliding pill thumb work cleanly', async ({ page }) => {
  await page.goto('/');

  // 1. Real registration through the unified morphing LoginView form
  await page.locator('header').getByRole('button', { name: /Đăng ký/i }).click();
  await expect(page.locator('[data-wave-variant="register"]:visible').first()).toBeVisible();
  await page.getByPlaceholder(/Ví dụ: Nguyễn Văn A/i).fill('Bếp Nhà An');
  await page.getByLabel('Địa chỉ email').fill('an.motion@example.test');
  await page.locator('#reg-birth-date').fill('1998-05-10');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('BepViet@2026');
  await page.getByPlaceholder(/Xác nhận lại mật khẩu/i).fill('BepViet@2026');
  await page.getByRole('checkbox').first().check();
  await page.getByRole('button', { name: 'Đăng ký tài khoản' }).click();

  // 2. AuthModal renders harmonized account terracotta wave header with >= 44px close button
  const accountTrigger = page.locator('header').getByRole('button', { name: /Bếp Nhà An|Tài khoản/i }).first();
  await expect(accountTrigger).toBeVisible({ timeout: 10_000 });
  await accountTrigger.click();
  const accountDialog = page.getByRole('dialog', { name: 'Tài khoản của bạn' });
  await expect(accountDialog).toBeVisible();
  await expect(accountDialog.locator('[data-wave-variant="account"]')).toBeVisible();
  const closeBtn = accountDialog.getByRole('button', { name: 'Đóng cửa sổ tài khoản' });
  await expect.poll(async () => (await closeBtn.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  await closeBtn.click();

  // 3. ShoppingList sliding pill thumb moves between To Buy and My Fridge (unlocked after sign-in)
  await page.getByRole('button', { name: /Đi Chợ/i }).first().click();
  const tablist = page.getByRole('tablist', { name: 'Chuyển giữa Đi chợ và Tủ lạnh' });
  const thumb = tablist.locator('.duet-segmented-thumb');
  await expect(thumb).toBeVisible();
  await tablist.getByRole('tab', { name: /Tủ lạnh/i }).click();
  await expect(thumb).toHaveAttribute('style', /translateX\(100%\)/);
});
