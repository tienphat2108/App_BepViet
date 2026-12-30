import { expect, test } from '@playwright/test';
import { seedMemberSession } from './helpers/memberSession';

test.describe('G48 & G49 - Daily rotation, weekly missed X, streak continuity, dislikes filter & 0-star default', () => {
  test('Today pick rotates across calendar days instead of repeating the same dish every day', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-30T10:00:00'));
    await page.goto('/');
    const hero = page.locator('img.hero-settle');
    await expect(hero).toBeVisible();
    const day1Alt = await hero.getAttribute('alt');
    expect((day1Alt ?? '').trim().length).toBeGreaterThan(2);

    // Chuyển sang ngày hôm sau -> Gợi ý hôm nay đổi sang món khác
    await page.clock.setFixedTime(new Date('2026-12-31T10:00:00'));
    await page.reload();
    await expect(hero).toBeVisible();
    const day2Alt = await hero.getAttribute('alt');
    expect((day2Alt ?? '').trim().length).toBeGreaterThan(2);
    expect(day2Alt).not.toBe(day1Alt);
  });

  test('Weekly tracker marks missed past days with red X, preserves old days, and keeps streak continuous until a missed day', async ({ page }) => {
    // Thứ Tư 2026-12-30 (Tuần hiện tại: T2 28/12, T3 29/12, T4 30/12, ...)
    await page.clock.setFixedTime(new Date('2026-12-30T11:00:00'));
    const user = await seedMemberSession(page, { id: 'streak-user', email: 'streak@example.test', name: 'An' });

    // Kịch bản A: nấu tuần trước (26, 27) + T2 (28) + T4 (30), nghỉ T3 (29) -> T3 phải hiện dấu X đỏ, chuỗi hiện tại = 1
    await page.addInitScript((u) => {
      if (sessionStorage.getItem('bepviet_streak_seed')) return;
      sessionStorage.setItem('bepviet_streak_seed', '1');
      const stored = JSON.parse(localStorage.getItem('bepviet_user_v1') || JSON.stringify(u));
      const days = ['2026-12-30', '2026-12-28', '2026-12-27', '2026-12-26', '2026-12-20', '2026-12-19', '2026-12-18', '2026-12-17'];
      stored.pantryCookingDays = days;
      stored.cookingDays = days;
      localStorage.setItem('bepviet_user_v1', JSON.stringify(stored));
    }, user);

    await page.goto('/');
    await expect(page.getByText('2 ngày vào bếp tuần này')).toBeVisible();
    await expect(page.locator('[data-day-key="2026-12-28"]')).toHaveAttribute('data-day-status', 'cooked');
    const tuesday = page.locator('[data-day-key="2026-12-29"]');
    await expect(tuesday).toHaveAttribute('data-day-status', 'missed');
    await expect(tuesday).toHaveText('✕');
    await expect(page.locator('[data-day-key="2026-12-30"]')).toHaveAttribute('data-day-status', 'cooked');
    await expect(page.locator('[data-day-key="2026-12-31"]')).toHaveAttribute('data-day-status', 'pending');
    await expect(page.locator('[data-cooking-streak]')).toHaveAttribute('data-cooking-streak', '1');

    // Xác nhận ngày cũ (> 7 ngày trước) vẫn được lưu vĩnh viễn trong hồ sơ người dùng
    const savedDays = await page.evaluate(() => JSON.parse(localStorage.getItem('bepviet_user_v1') || '{}').cookingDays ?? []);
    expect(savedDays).toContain('2026-12-17');

    // Kịch bản B: có đủ ngày liên tục xuyên tuần (CN 27 -> T2 28 -> T3 29 -> T4 30) -> lịch tuần 3/7, chuỗi liên tục 4 ngày
    await page.evaluate(() => {
      const stored = JSON.parse(localStorage.getItem('bepviet_user_v1') || '{}');
      const days = ['2026-12-30', '2026-12-29', '2026-12-28', '2026-12-27'];
      stored.pantryCookingDays = days;
      stored.cookingDays = days;
      localStorage.setItem('bepviet_user_v1', JSON.stringify(stored));
    });
    await page.reload();
    await expect(page.getByText('3 ngày vào bếp tuần này')).toBeVisible();
    await expect(page.locator('[data-day-key="2026-12-29"]')).toHaveAttribute('data-day-status', 'cooked');
    await expect(page.locator('[data-cooking-streak]')).toHaveAttribute('data-cooking-streak', '4');

    // Kịch bản C: dừng hẳn ngày hôm qua (29) và hôm nay (30) chưa nấu -> chuỗi về 0
    await page.evaluate(() => {
      const stored = JSON.parse(localStorage.getItem('bepviet_user_v1') || '{}');
      const days = ['2026-12-28', '2026-12-27'];
      stored.pantryCookingDays = days;
      stored.cookingDays = days;
      localStorage.setItem('bepviet_user_v1', JSON.stringify(stored));
    });
    await page.reload();
    await expect(page.locator('[data-cooking-streak]')).toHaveAttribute('data-cooking-streak', '0');
  });

  test('Daily menu excludes disliked ingredients (shrimp paste, offal, bitter melon) and refreshes on a new day', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-30T10:00:00'));
    const user = await seedMemberSession(page, { id: 'dislike-user', email: 'dislike@example.test', name: 'Hoa' });

    await page.addInitScript((u) => {
      const stored = JSON.parse(localStorage.getItem('bepviet_user_v1') || JSON.stringify(u));
      stored.dietaryProfile = {
        householdSize: 2,
        monthlyBudgetVnd: 6_000_000,
        regionPreference: 'nam',
        dietGoal: 'balanced',
        kitchenAppliances: ['rice_cooker', 'single_stove', 'no_oven'],
        excludedAllergens: [],
        dislikedIngredients: ['shrimp_paste', 'offal', 'bitter_melon'],
      };
      localStorage.setItem('bepviet_user_v1', JSON.stringify(stored));
      // Giả lập thực đơn cũ từ hôm qua có món chứa khổ qua -> phải tự làm mới và loại bỏ hoàn toàn
      localStorage.setItem('bepviet_meal_plan_v1', JSON.stringify({
        date: '2026-12-29',
        plannerVersion: 2,
        cuisine: 'vietnam',
        diet: 'balanced',
        breakfast: null,
        lunch: {
          man: null,
          canh: {
            id: 'canh-kho-qua-nhoi-thit',
            title: 'Canh Khổ Qua Nhồi Thịt',
            category: 'canh',
            ingredients: [{ name: 'Khổ qua', amount: '2', unit: 'trái', aisle: 'vegetable' }],
            steps: [{ stepNumber: 1, instruction: 'Hầm khổ qua.' }],
          },
          xao: null,
        },
        dinner: { man: null, canh: null, xao: null },
      }));
    }, user);

    await page.goto('/#daily-menu');
    await expect(page.getByText(/Không ăn:.*Mắm tôm \/ mắm ruốc/i)).toBeVisible();
    await expect(page.getByText(/Bữa Trưa/i).first()).toBeVisible();

    const savedPlan = await page.evaluate(() => JSON.parse(localStorage.getItem('bepviet_meal_plan_v1') || '{}'));
    expect(savedPlan.date).toBe('2026-12-30');
    const dishes = [
      savedPlan.breakfast,
      savedPlan.lunch?.man,
      savedPlan.lunch?.canh,
      savedPlan.lunch?.xao,
      savedPlan.dinner?.man,
      savedPlan.dinner?.canh,
      savedPlan.dinner?.xao,
    ].filter(Boolean);
    expect(dishes.length).toBeGreaterThanOrEqual(5);
    for (const dish of dishes) {
      const blob = `${dish.title} ${(dish.ingredients || []).map((i: { name: string }) => i.name).join(' ')}`;
      expect(blob).not.toMatch(/khổ qua|mướp đắng|mắm tôm|mắm ruốc|lòng heo|gan heo|phá lấu|cháo lòng/i);
    }
  });

  test('Cooksnap & Rating defaults to 0 stars when user has not selected a rating', async ({ page }) => {
    await seedMemberSession(page);
    await page.goto('/');
    await page.locator('#discover-recipe-search').fill('Thịt Kho Tàu');
    await page.locator('article h3 button[type="button"]').first().click();

    const dialog = page.getByRole('dialog', { name: /Chi tiết công thức/i });
    await expect(dialog).toBeVisible();

    const ratingBadge = dialog.locator('[data-rating-value]');
    await ratingBadge.scrollIntoViewIfNeeded();
    await expect(ratingBadge).toHaveAttribute('data-rating-value', '0');
    await expect(ratingBadge).toHaveText('0/5');

    const starGroup = dialog.getByRole('group', { name: /Đánh giá sao/i });
    await expect(starGroup.locator('svg.fill-amber-400')).toHaveCount(0);

    // Chọn 4 sao -> 4 sao sáng; bấm lại sao 4 -> quay về 0 sao
    await starGroup.getByRole('button', { name: 'Chấm 4 trên 5 sao' }).click();
    await expect(ratingBadge).toHaveText('4/5');
    await expect(starGroup.locator('svg.fill-amber-400')).toHaveCount(4);

    await starGroup.getByRole('button', { name: 'Chấm 4 trên 5 sao' }).click();
    await expect(ratingBadge).toHaveText('0/5');
    await expect(starGroup.locator('svg.fill-amber-400')).toHaveCount(0);
  });

  test('Tab kept open across midnight refreshes featured dish, cooking streak, missed day X, and meal plan without reload', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-30T23:59:40') });
    const user = await seedMemberSession(page, { id: 'midnight-user', email: 'midnight@example.test', name: 'Binh' });

    await page.addInitScript((u) => {
      const stored = JSON.parse(localStorage.getItem('bepviet_user_v1') || JSON.stringify(u));
      stored.streakDays = 9;
      stored.cookingDays = ['2026-12-29'];
      stored.pantryCookingDays = ['2026-12-29'];
      localStorage.setItem('bepviet_user_v1', JSON.stringify(stored));
    }, user);

    await page.goto('/');
    const hero = page.locator('img.hero-settle');
    await expect(hero).toBeVisible();
    const beforeAlt = await hero.getAttribute('alt');

    await expect(page.locator('[data-cooking-streak]')).toHaveAttribute('data-cooking-streak', '1');
    await expect(page.locator('[data-day-key="2026-12-29"]')).toHaveAttribute('data-day-status', 'cooked');
    await expect(page.locator('[data-day-key="2026-12-30"]')).toHaveAttribute('data-day-status', 'pending');
    await expect.poll(async () =>
      page.evaluate(() => JSON.parse(localStorage.getItem('bepviet_meal_plan_v1') || '{}').date),
    ).toBe('2026-12-30');

    // Qua nửa đêm sang 31/12/2026 00:01:45 và kích hoạt visibilitychange KHÔNG reload trang
    await page.clock.fastForward(125_000);
    await page.evaluate(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    await expect(page.locator('[data-cooking-streak]')).toHaveAttribute('data-cooking-streak', '0');
    await expect(page.locator('[data-day-key="2026-12-30"]')).toHaveAttribute('data-day-status', 'missed');
    await expect(page.locator('[data-day-key="2026-12-30"]')).toHaveText('✕');
    await expect.poll(async () => hero.getAttribute('alt')).not.toBe(beforeAlt);
    await expect.poll(async () =>
      page.evaluate(() => JSON.parse(localStorage.getItem('bepviet_meal_plan_v1') || '{}').date),
    ).toBe('2026-12-31');

    // Chuỗi hoạt động/XP (streakDays) vẫn giữ nguyên 9, không bị ghi đè bởi chuỗi nấu ăn
    const activityStreak = await page.evaluate(() => JSON.parse(localStorage.getItem('bepviet_user_v1') || '{}').streakDays);
    expect(activityStreak).toBe(9);
  });
});
