import { expect, test } from '@playwright/test';
import { EXTENDED_RECIPES } from '../src/data/extendedRecipes';

const catalogLinks = 'link[rel="modulepreload"][href*="/extendedRecipes-"]';

test('mobile keyboard opens quick search once per Ctrl+K or Cmd+K press', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#discover-recipe-search')).toBeVisible();
  const dialog = page.getByRole('dialog', { name: /Bảng tìm kiếm và điều hướng nhanh/i });
  await page.keyboard.press('Control+k');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  for (const modifier of ['Control', 'Meta']) {
    await page.keyboard.down(modifier);
    await page.keyboard.down('k');
    await expect(dialog.getByRole('combobox')).toBeFocused();
    await page.keyboard.down('k');
    await page.keyboard.up('k');
    await page.keyboard.up(modifier);
    await dialog.getByRole('combobox').fill('hoc vien');
    await expect(dialog.getByRole('option', { name: /Học viện kỹ năng/ })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  }
});

test('Discover touch targets fit narrow phones without overlapping card actions', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('article').first()).toBeVisible();
  for (const width of [320, 375, 390, 430]) {
    await page.setViewportSize({ width, height: 812 });
    await expect.poll(() => page.locator('button:visible').evaluateAll(buttons => buttons
      .filter(b => b instanceof HTMLButtonElement && (b.offsetWidth < 44 || b.offsetHeight < 44))
      .map(b => b.ariaLabel || b.textContent))).toEqual([]);
    const card = page.locator('article').first();
    const download = await card.getByRole('button', { name: 'Tải xuống ngoại tuyến' }).boundingBox();
    const favorite = await card.getByRole('button', { name: 'Thêm vào yêu thích' }).boundingBox();
    expect(download!.x + download!.width).toBeLessThanOrEqual(favorite!.x);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test('academy horizontal tabs follow arrow keys on phones', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-mobile-bottom-nav]').getByRole('button', { name: /Thêm/ }).tap();
  await page.getByRole('dialog').getByRole('button', { name: /Học viện kỹ năng/ }).tap();
  const tabs = page.getByRole('dialog', { name: /Học viện kỹ năng/i }).getByRole('tab');
  await tabs.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(tabs.nth(1)).toBeFocused();
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowLeft');
  await expect(tabs.first()).toBeFocused();
});

test('the assistant stays accessible in the phone header without covering page actions', async ({ page }) => {
  await page.goto('/');
  const launcher = page.locator('header').getByRole('button', { name: 'Mở Trợ lý Bếp Việt' });
  const panel = page.getByRole('dialog', { name: 'Trợ lý Bếp Việt' });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 664 });
    await expect(launcher).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await launcher.tap();
    await expect(panel).toBeVisible();
    await panel.getByRole('button', { name: 'Thu gọn trợ lý' }).tap();
    await expect(panel).toBeHidden();
    await expect(page.getByRole('button', { name: /Mở Trợ lý Bếp Việt/ })).toHaveCount(1);
  }
});

test('the installed PWA restores the complete extended catalog offline', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  // Lượt đầu có thể tải danh mục trước khi service worker kiểm soát trang.
  await page.reload();
  const urls = await page.locator(catalogLinks).evaluateAll((links: HTMLLinkElement[]) => links.map(link => link.href));
  expect(urls.length).toBeGreaterThan(1);
  await expect.poll(() => page.evaluate(async () => {
    const cache = await caches.open('bepviet-extended-recipes');
    return (await cache.keys()).map(request => request.url);
  })).toEqual(expect.arrayContaining(urls));
  await context.setOffline(true);
  await page.reload();
  const url = urls.find(href => !href.includes('/extendedRecipes-part'))!;
  const recipes = await page.evaluate(async href => (await import(href)).EXTENDED_RECIPES, url);
  expect(recipes).toEqual(EXTENDED_RECIPES);
  await page.getByRole('button', { name: 'Tìm món hoặc nguyên liệu', exact: true }).click();
  for (const query of ['Tonkatsu', 'Bigos', 'Gà Hầm Rau Củ Sốt Kem Tỏi']) {
    await page.locator('#discover-recipe-search').fill(query);
    await expect(page.locator('article h3').first()).toContainText(query, { ignoreCase: true });
  }
});

test('Guest kitchen setup keeps actions visible, preserves choices and restores the allergy on reload', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Thiết lập bếp', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const press = (name: string) => dialog.getByRole('button', { name, exact: true }).click();
  await press('4 người');
  await press('Tiếp tục');
  await press('Hải sản (tôm, cua, cá)');
  await dialog.locator('.kitchen-step').evaluate(e => e.scrollTop = e.scrollHeight);
  await expect(dialog.getByText('Tiếp tục')).toBeInViewport({ ratio: 1 });
  await press('Tiếp tục');
  await expect(dialog.getByText(/Cần tránh Hải sản/)).toBeInViewport();
  await press('Quay lại');
  await expect(dialog.getByText('Hải sản (tôm, cua, cá)')).toHaveAttribute('aria-pressed', 'true');
  await press('Tiếp tục');
  await press('Lưu hồ sơ bếp');
  await expect(dialog).toBeHidden();
  await page.reload();
  await page.getByText('Sửa hồ sơ bếp', { exact: true }).click();
  await expect(dialog.getByText('4 người')).toHaveAttribute('aria-pressed', 'true');
  await press('Tiếp tục');
  await expect(dialog.getByText('Hải sản (tôm, cua, cá)')).toHaveAttribute('aria-pressed', 'true');
});

test('the phone loads one compact hero and reversing scroll keeps the cards stable', async ({ page }) => {
  await page.goto('/');
  const hero = page.locator('img.hero-settle');
  await hero.evaluate((image: HTMLImageElement) => image.decode());
  expect(await hero.evaluate((image: HTMLImageElement) => image.currentSrc)).toMatch(/hero-feast-768w\.webp$/);
  expect(await page.evaluate(() => performance.getEntriesByType('resource')
    .filter(entry => entry.name.includes('/hero-feast-')).length)).toBe(1);

  const card = page.locator('article').first();
  await card.scrollIntoViewIfNeeded();
  await expect(card).toBeInViewport();
  const motion = await card.evaluate(async el => {
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    await frame();
    await frame();
    const before = getComputedStyle(el).animationName;
    window.scrollBy({ top: -80, behavior: 'instant' });
    await frame();
    await frame();
    return [before, getComputedStyle(el).animationName];
  });
  expect(motion[1]).toBe(motion[0]);
});

test('Compact header fits and recipe search exposes filters without losing the query', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await expect(page.locator('header').getByText('Đăng nhập', { exact: true })).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Tìm món hoặc nguyên liệu', exact: true }).click();
  const input = page.locator('#discover-recipe-search');
  await expect(input).toBeFocused();
  await input.fill('Tonkatsu');
  await expect(page.locator('article h3').first()).toContainText('Tonkatsu');
  const catalog = page.locator(catalogLinks);
  expect(await catalog.count()).toBeGreaterThan(1);
  let transferred = 0;
  for (const link of await catalog.all()) {
    await expect(link).toHaveAttribute('fetchpriority', 'low');
    const sizes = await link.evaluate((el: HTMLLinkElement) =>
      (performance.getEntriesByName(el.href, 'resource') as PerformanceResourceTiming[])
        .map(({ decodedBodySize, encodedBodySize }) => ({ decodedBodySize, encodedBodySize }))
    );
    expect(sizes).toHaveLength(1);
    expect(sizes[0].encodedBodySize).toBeGreaterThan(0);
    expect(sizes[0].decodedBodySize).toBeLessThan(500_000);
    transferred += sizes[0].encodedBodySize;
  }
  // Tính ngân sách theo số món để daily-recipe-sync thêm món mới không phá ngưỡng tĩnh mà vẫn bắt lỗi phình bundle.
  const maxTransferred = Math.max(343_000, EXTENDED_RECIPES.length * 860);
  expect(transferred).toBeLessThan(maxTransferred);
  await page.getByText('Lọc nhanh', { exact: true }).click();
  await expect(page.locator('#quick-recipe-filters')).toBeVisible();
  await page.getByText('Thu gọn bộ lọc').click();
  await expect(input).toHaveValue('Tonkatsu');
});

test('Cooking mode header wraps cleanly without clipping Rescue or Close on 320px and 375px phones', async ({ page }) => {
  await page.goto('/');
  await page.getByText('Thịt Kho Tàu Nước Dừa').first().click();
  const recipeDialog = page.getByRole('dialog', { name: /Chi tiết công thức/i });
  await expect(recipeDialog).toBeVisible();
  await recipeDialog.getByRole('button', { name: /Bắt Đầu Nấu/i }).first().click();
  await page.getByRole('button', { name: /Bắt đầu Bước 1/i }).click();

  const cookingDialog = page.getByRole('dialog', { name: /Chế độ nấu ăn/i });
  const closeBtn = cookingDialog.getByRole('button', { name: /Đóng chế độ nấu/i });
  const rescueBtn = cookingDialog.getByRole('button', { name: /^Cứu món$/i });

  for (const vp of [{ width: 375, height: 812 }, { width: 320, height: 568 }]) {
    await page.setViewportSize(vp);
    await expect(closeBtn).toBeInViewport({ ratio: 1 });
    await expect(rescueBtn).toBeInViewport({ ratio: 1 });
    const overflow = await cookingDialog.evaluate((el) => Math.max(0, el.scrollWidth - el.clientWidth));
    expect(overflow).toBe(0);
  }
  await closeBtn.click();
  await expect(cookingDialog).toBeHidden();
});

test('Feast, Shopping/Pantry, and Community primary mobile controls meet 44px touch targets with zero overflow', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  const bnav = page.locator('[data-mobile-bottom-nav="true"]');

  // 1. Feast +/- buttons
  await bnav.getByRole('button', { name: /Thực Đơn/i }).click();
  await page.getByRole('tab', { name: /Nấu tiệc/i }).click();
  for (const name of ['Giảm số khách', 'Tăng số khách']) {
    const box = await page.getByRole('button', { name }).boundingBox();
    expect(box && box.width >= 44 && box.height >= 44).toBe(true);
  }
  expect(await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - innerWidth))).toBe(0);

  // 2. Shopping & Pantry tabs + basic staples switch
  await bnav.getByRole('button', { name: /Đi Chợ/i }).click();
  const fridgeTab = page.getByRole('tab', { name: /Tủ lạnh/i }).first();
  const fridgeBox = await fridgeTab.boundingBox();
  expect(fridgeBox && fridgeBox.height >= 44).toBe(true);
  await fridgeTab.click();
  const sw = page.getByRole('switch', { name: /Mặc định có sẵn gia vị cơ bản/i });
  const swBox = await sw.boundingBox();
  expect(swBox && swBox.width >= 44 && swBox.height >= 44).toBe(true);
  expect(await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - innerWidth))).toBe(0);

  // 3. Community write & post recipe buttons
  await bnav.getByRole('button', { name: /Thêm/i }).click();
  await page.getByRole('button', { name: /Cộng Đồng/i }).first().click();
  const postBtn = page.getByRole('button', { name: /Đăng công thức/i }).first();
  const postBox = await postBtn.boundingBox();
  expect(postBox && postBox.height >= 44).toBe(true);
  expect(await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - innerWidth))).toBe(0);
});

test('Round 5 mobile personas: 320px XL Settings & Login h1/44px, and 375px Compare cards without table overflow', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');

  // 1. Settings modal fits inside 320x568 with XL font size (19px)
  await page.evaluate(() => {
    localStorage.setItem('bepviet_text_size_v1', 'xl');
    document.documentElement.style.fontSize = '19px';
  });
  await page.locator('header').getByRole('button', { name: /Cài Đặt/i }).click();
  const settingsDialog = page.getByRole('dialog', { name: /Cài Đặt/i });
  await expect(settingsDialog).toBeVisible();
  const settingsBox = await settingsDialog.boundingBox();
  expect(settingsBox && settingsBox.y >= 0 && settingsBox.y + settingsBox.height <= 569).toBe(true);
  await settingsDialog.getByRole('button', { name: /Đóng cài đặt/i }).click();

  // 2. Login view has visible h1 and >=44x44 Show password button on 320px mobile
  await page.locator('header').getByRole('button', { name: /Đăng nhập/i }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const showPwBox = await page.getByRole('button', { name: /Hiện mật khẩu/i }).boundingBox();
  expect(showPwBox && showPwBox.width >= 44 && showPwBox.height >= 44).toBe(true);

  // 3. RecipeCompareModal stacks cards cleanly at 375px with zero horizontal overflow
  await page.setViewportSize({ width: 375, height: 812 });
  await page.evaluate(() => {
    localStorage.removeItem('bepviet_text_size_v1');
    document.documentElement.style.fontSize = '16px';
  });
  await page.goto('/');
  const compareBtns = page.getByRole('button', { name: /So sánh/i });
  await compareBtns.nth(0).click();
  await compareBtns.nth(1).click();
  await page.getByRole('button', { name: /So sánh ngay \(2\/3\)/i }).click();
  const compareDialog = page.getByRole('dialog', { name: /So sánh món ăn/i });
  await expect(compareDialog).toBeVisible();
  const compareOverflow = await compareDialog.evaluate((el) => Math.max(0, el.scrollWidth - el.clientWidth));
  expect(compareOverflow).toBe(0);
});
