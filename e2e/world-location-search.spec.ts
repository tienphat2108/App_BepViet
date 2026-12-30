import { expect, test } from '@playwright/test';
import { seedMemberSession } from './helpers/memberSession';

test.describe('G58 - Worldwide location search in community post composer', () => {
  test('Searches worldwide places via /api/search-locations, aborts superseded queries, shows attribution and saves location on post', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedMemberSession(page, { id: 'loc-user-1', email: 'loc1@example.test', name: 'Lan' });

    const seenQueries: string[] = [];
    const oldRequest = page.waitForRequest(req => new URL(req.url()).searchParams.get('q') === 'Pa');

    await page.route('**/api/search-locations*', async (route) => {
      const url = new URL(route.request().url());
      const q = (url.searchParams.get('q') || '').trim();
      seenQueries.push(q);

      if (q.toLowerCase() === 'pa') {
        // Hold briefly so typing "Paris" triggers AbortController on the superseded request
        await new Promise((resolve) => setTimeout(resolve, 600));
        await route.fulfill({ json: [{ id: 'N1', label: 'Palo Alto', sublabel: 'California', countryCode: 'US' }] });
        return;
      }

      if (q.toLowerCase().includes('paris')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([
            { id: 'N2', label: 'Paris', sublabel: 'Ile-de-France, France', countryCode: 'FR' },
            { id: 'N3', label: 'Paris', sublabel: 'Texas, United States', countryCode: 'US' },
          ]),
        });
        return;
      }

      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });

    await page.goto('/#community');

    // Open community post composer
    await page.getByRole('button', { name: 'Viết bài', exact: true }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Soạn bài viết' });
    await expect(dialog).toBeVisible();

    // Open Location tray
    await dialog.getByRole('button', { name: 'Địa điểm' }).click();
    const locInput = dialog.getByRole('textbox', { name: 'Tìm kiếm địa điểm trên thế giới' });
    await expect(locInput).toBeVisible();
    await expect(locInput).toHaveAttribute('maxlength', '100');

    // Old static Vietnamese city chips are removed; quick "Bếp nhà mình" chip & OSM attribution are shown
    await expect(dialog.getByRole('button', { name: 'Bếp nhà mình', exact: true })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'TP. Hồ Chí Minh', exact: true })).toHaveCount(0);
    await expect(dialog.getByText('© OpenStreetMap contributors (Photon)')).toBeVisible();

    // Type "Pa", wait past debounce (300ms) so request #1 fires, then type "Paris" to abort it
    await locInput.fill('Pa');
    const first = await oldRequest;
    const cancelled = page.waitForEvent('requestfailed', req => req === first);
    await locInput.fill('Paris');

    const listbox = dialog.getByRole('listbox', { name: 'Gợi ý địa điểm toàn cầu' });
    await expect(listbox).toBeVisible();
    const parisOption = listbox.getByRole('option').filter({ hasText: 'Ile-de-France, France' }).first();
    await expect(parisOption).toBeVisible();
    await expect(parisOption).toContainText('FR');
    expect(seenQueries.some((q) => q.toLowerCase() === 'paris')).toBe(true);
    await cancelled;
    await locInput.fill('Berlin');
    expect(await listbox.getByRole('option').count()).toBe(0);
    await locInput.fill('Paris');
    await expect(parisOption).toBeVisible();

    // Select option -> closes tray and shows location chip
    await parisOption.click();
    await expect(listbox).toHaveCount(0);
    await expect(dialog.getByText('Paris, Ile-de-France, France')).toBeVisible();

    // Write post body and submit -> saved with worldwide location (visible to author on ProfileView)
    await dialog.locator('textarea').fill('Thưởng thức bánh sừng bò nóng hổi buổi sáng.');
    await dialog.getByRole('button', { name: 'Đăng bài', exact: true }).click();
    await expect(dialog).toBeHidden();

    await page.goto('/#profile');
    const savedPost = page.locator('main article').filter({ hasText: 'Thưởng thức bánh sừng bò nóng hổi buổi sáng.' }).first();
    await expect(savedPost).toBeVisible();
    await expect(savedPost).toContainText('Paris, Ile-de-France, France');
  });

  test('Photon live search refreshes on reconnect without retyping', async ({ page, context }) => {
    test.skip(process.env.BEPVIET_LIVE_LOCATIONS !== '1', 'Requires Photon');
    await seedMemberSession(page, { id: 'loc-live', email: 'live@example.test', name: 'An' });
    await page.goto('/#community');
    await page.getByRole('button', { name: 'Viết bài', exact: true }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Soạn bài viết' });
    await dialog.getByRole('button', { name: 'Địa điểm' }).click();
    await context.setOffline(true);
    await dialog.getByRole('textbox', { name: 'Tìm kiếm địa điểm trên thế giới' }).fill('Hanoi');
    await expect(dialog.getByText('Ngoại tuyến: tìm theo quốc gia')).toBeVisible();
    await expect(dialog.getByText(/Không tìm thấy địa điểm khớp/)).toBeVisible();
    await context.setOffline(false);
    const hanoi = dialog.getByRole('option').filter({ hasText: 'Hà Nội' }).first();
    await expect(hanoi).toBeVisible({ timeout: 9000 });
    await hanoi.click();
    await expect(dialog.getByText(/^Hà Nội/).first()).toBeVisible();
  });

  test('Falls back to offline country catalog when network is offline', async ({ page, context }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedMemberSession(page, { id: 'loc-user-2', email: 'loc2@example.test', name: 'An' });

    await page.goto('/#community');
    await page.getByRole('button', { name: 'Viết bài', exact: true }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Soạn bài viết' });
    await expect(dialog).toBeVisible();

    await context.setOffline(true);
    await dialog.getByRole('button', { name: 'Địa điểm' }).click();

    await expect(dialog.getByText('Ngoại tuyến: tìm theo quốc gia')).toBeVisible();
    const locInput = dialog.getByRole('textbox', { name: 'Tìm kiếm địa điểm trên thế giới' });
    await locInput.fill('viet nam');

    const listbox = dialog.getByRole('listbox', { name: 'Gợi ý địa điểm toàn cầu' });
    await expect(listbox).toBeVisible();
    const vnOption = listbox.getByRole('option').filter({ hasText: 'VN' }).first();
    await expect(vnOption).toBeVisible();
    await vnOption.click();

    await expect(dialog.getByText('Việt Nam')).toBeVisible();
    await context.setOffline(false);
  });
});
