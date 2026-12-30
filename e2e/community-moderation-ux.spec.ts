import { expect, test } from '@playwright/test';
import { seedMemberSession } from './helpers/memberSession';
import { INITIAL_SYSTEM_USERS } from '../src/services/storage';

test.describe('G56 - Community header title, delete confirmation & hide button rules', () => {
  test('Header shows Cộng Đồng Yêu Bếp without bulky feed banner while Sidebar keeps Cộng Đồng', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedMemberSession(page, { id: 'comm-title-user', email: 'comm.title@example.test', name: 'Binh' });
    await page.goto('/#community');

    // Tiêu đề Header đổi thành "Cộng Đồng Yêu Bếp"
    await expect(page.locator('header').getByText('Cộng Đồng Yêu Bếp', { exact: true })).toBeVisible();
    // Nút điều hướng ở Sidebar vẫn giữ nguyên "Cộng Đồng"
    const navBtn = page.locator('[data-nav-id="community"]');
    await expect(navBtn).toContainText('Cộng Đồng');
    await expect(navBtn).not.toContainText('Yêu Bếp');
    // Không còn khung tiêu đề "Cộng Đồng Yêu Bếp" chiếm chỗ trong <main>
    await expect(page.locator('main').getByRole('heading', { name: 'Cộng Đồng Yêu Bếp', exact: true })).toHaveCount(0);
  });

  test('Self-authored posts hide the X button and ask confirmation before deleting; Admin posts allow report only; other member posts allow hide', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const me = await seedMemberSession(page, { id: 'comm-me', email: 'me@example.test', name: 'Minh' });

    await page.addInitScript((user) => {
      const now = new Date().toISOString();
      const seededPosts = [
        {
          id: 'status-own-1',
          postType: 'status',
          title: 'Bài tự đăng của Minh',
          titleEn: 'Minh own post',
          description: 'Hôm nay nấu món canh chua ngon quá trời.',
          descriptionEn: 'Cooked great sour soup today.',
          category: 'man',
          mealTime: 'all',
          prepTimeMinutes: 0,
          cookTimeMinutes: 0,
          servings: 1,
          calories: 0,
          protein: 0,
          carbs: 0,
          fat: 0,
          difficulty: 'easy',
          region: 'all',
          image: '',
          ingredients: [],
          steps: [],
          author: { id: user.id, email: user.email, name: user.name, avatar: '', isVerified: false, badgeTitle: 'Thành Viên' },
          likesCount: 0,
          createdAt: now,
          isPrivate: false,
          isCommunityShared: true,
          comments: [],
          isCustom: true,
          tags: ['Cộng đồng'],
        },
        {
          id: 'announcement-admin-1',
          postType: 'announcement',
          title: 'Thông báo từ Quản Trị Viên',
          titleEn: 'Admin announcement',
          description: 'Chào mừng mọi người tham gia sự kiện tuần này.',
          descriptionEn: 'Welcome to this week event.',
          category: 'man',
          mealTime: 'all',
          prepTimeMinutes: 0,
          cookTimeMinutes: 0,
          servings: 1,
          calories: 0,
          protein: 0,
          carbs: 0,
          fat: 0,
          difficulty: 'easy',
          region: 'all',
          image: '',
          ingredients: [],
          steps: [],
          author: { id: 'user-admin', email: 'admin@bepviet.vn', name: 'Bếp Việt Admin', avatar: '', isVerified: true, badgeTitle: 'Quản Trị Viên' },
          likesCount: 0,
          createdAt: now,
          isPrivate: false,
          isCommunityShared: true,
          comments: [],
          isCustom: true,
          tags: ['Thông báo', 'Admin'],
        },
        {
          id: 'status-other-1',
          postType: 'status',
          title: 'Bài viết của thành viên khác',
          titleEn: 'Other member post',
          description: 'Chia sẻ mẹo luộc rau xanh giòn.',
          descriptionEn: 'Tip for crisp green veggies.',
          category: 'man',
          mealTime: 'all',
          prepTimeMinutes: 0,
          cookTimeMinutes: 0,
          servings: 1,
          calories: 0,
          protein: 0,
          carbs: 0,
          fat: 0,
          difficulty: 'easy',
          region: 'all',
          image: '',
          ingredients: [],
          steps: [],
          author: { id: 'user-other-99', email: 'other@example.test', name: 'Hương Bếp', avatar: '', isVerified: false, badgeTitle: 'Thành Viên' },
          likesCount: 0,
          createdAt: now,
          isPrivate: false,
          isCommunityShared: true,
          comments: [],
          isCustom: true,
          tags: ['Cộng đồng'],
        },
      ];
      localStorage.setItem('bepviet_custom_recipes_v1', JSON.stringify(seededPosts));
    }, me);

    await page.goto('/#community');

    // 1. Bài viết của Admin: KHÔNG có nút ẩn, nhưng vẫn mở được menu Báo cáo bài viết
    const adminCard = page.locator('main article').filter({ hasText: 'Thông báo từ Quản Trị Viên' }).first();
    await expect(adminCard).toBeVisible();
    await expect(adminCard.getByRole('button', { name: 'Ẩn bài viết này' })).toHaveCount(0);
    await adminCard.getByRole('button', { name: 'Tùy chọn bài viết' }).click();
    await expect(adminCard.getByRole('menuitem', { name: 'Báo cáo bài viết' })).toBeVisible();
    await page.keyboard.press('Escape');

    // 2. Bài viết của thành viên khác: VẪN có nút ẩn X
    const otherCard = page.locator('main article').filter({ hasText: 'Bài viết của thành viên khác' }).first();
    await expect(otherCard).toBeVisible();
    await expect(otherCard.getByRole('button', { name: 'Ẩn bài viết này' })).toBeVisible();

    // 3. Bài viết tự đăng của mình: KHÔNG có nút ẩn X; bấm Xóa phải hỏi xác nhận trước khi xóa
    const ownCard = page.locator('main article').filter({ hasText: 'Bài tự đăng của Minh' }).first();
    await expect(ownCard).toBeVisible();
    await expect(ownCard.getByRole('button', { name: 'Ẩn bài viết này' })).toHaveCount(0);

    await ownCard.getByRole('button', { name: 'Tùy chọn bài viết' }).click();
    await ownCard.getByRole('menuitem', { name: 'Xóa bài viết' }).click();

    const confirmDialog = page.getByRole('dialog', { name: 'Xác nhận xóa bài viết' });
    await expect(confirmDialog).toBeVisible();
    await expect(confirmDialog).toContainText('Bạn có chắc muốn xóa bài viết này không?');

    // Bấm "Không" -> bài viết vẫn giữ nguyên
    await confirmDialog.getByRole('button', { name: 'Không', exact: true }).click();
    await expect(confirmDialog).toBeHidden();
    await expect(ownCard).toBeVisible();

    // Bấm xóa lần 2 và xác nhận "Có, xóa" -> bài viết bị xóa thật
    await ownCard.getByRole('button', { name: 'Tùy chọn bài viết' }).click();
    await ownCard.getByRole('menuitem', { name: 'Xóa bài viết' }).click();
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Có, xóa', exact: true }).click();
    await expect(confirmDialog).toBeHidden();
    await expect(page.locator('main article').filter({ hasText: 'Bài tự đăng của Minh' })).toHaveCount(0);
  });

  test('G57 - Member post & recipe wait for Admin approval; Admin approves post and rejects recipe with reason', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const member = await seedMemberSession(page, { id: 'mod-member-1', email: 'mod.member@example.test', name: 'Thảo' });
    const adminAccount = INITIAL_SYSTEM_USERS[0];

    // Seed 1 private recipe belonging to member so we can toggle it to Public (pending)
    await page.addInitScript((u) => {
      if (sessionStorage.getItem('bepviet_g57_seed')) return;
      sessionStorage.setItem('bepviet_g57_seed', '1');
      const now = new Date().toISOString();
      const privateRecipe = {
        id: 'custom-member-recipe-1',
        title: 'Cá Kho Tiêu Quê Nhà',
        titleEn: 'Home Pepper Braised Fish',
        description: 'Món cá kho đậm đà nấu nồi đất.',
        descriptionEn: 'Savory clay-pot braised fish.',
        category: 'man',
        mealTime: 'dinner',
        prepTimeMinutes: 15,
        cookTimeMinutes: 35,
        servings: 4,
        calories: 380,
        protein: 32,
        carbs: 12,
        fat: 18,
        difficulty: 'medium',
        region: 'nam',
        image: '',
        ingredients: [{ name: 'Cá lóc', amount: '500g' }],
        steps: [{ stepNumber: 1, title: 'Kho cá', description: 'Ướp cá và kho lửa nhỏ 30 phút.' }],
        author: { id: u.id, email: u.email, name: u.name, avatar: '', isVerified: false, badgeTitle: 'Thành Viên' },
        likesCount: 0,
        createdAt: now,
        isPrivate: true,
        isCommunityShared: false,
        comments: [],
        isCustom: true,
        tags: ['Riêng tư'],
      };
      localStorage.setItem('bepviet_custom_recipes_v1', JSON.stringify([privateRecipe]));
    }, member);

    // 1. Member publishes a public Community post -> goes to pending moderation
    await page.goto('/#community');
    await page.getByRole('button', { name: 'Viết bài', exact: true }).first().click();
    const composer = page.getByRole('dialog', { name: 'Soạn bài viết' });
    await expect(composer).toBeVisible();
    await composer.getByPlaceholder('Tiêu đề bài viết (tùy chọn)...').fill('Mẹo kho cá không tanh');
    await composer.locator('textarea').fill('Dòng 1\nDòng 2\nDòng 3\nDòng 4\nDòng 5\nNội dung cuối bài');
    await composer.getByRole('button', { name: 'Đăng bài', exact: true }).click();
    await expect(composer).toBeHidden();

    // Pending toast appears & post is NOT shown publicly in Community feed yet
    await expect(page.getByText('Đã gửi bài viết chờ Admin duyệt')).toBeVisible();
    await expect(page.locator('main article').filter({ hasText: 'Mẹo kho cá không tanh' })).toHaveCount(0);

    // Author sees pending badge on ProfileView
    await page.goto('/#profile');
    const pendingPostCard = page.locator('main article').filter({ hasText: 'Mẹo kho cá không tanh' }).first();
    await expect(pendingPostCard).toBeVisible();
    await expect(pendingPostCard).toContainText('Chờ Admin duyệt');
    await expect(pendingPostCard.getByText('Công khai', { exact: true })).toHaveCount(0);
    await expect(pendingPostCard.getByRole('button', { name: 'Chia sẻ', exact: true })).toBeDisabled();

    // 2. Member switches private recipe to Public in MyRecipeVault -> goes to pending
    await page.goto('/#my-recipes');
    const vaultCard = page.locator('main').getByText('Cá Kho Tiêu Quê Nhà').locator('..').locator('..').locator('..');
    await expect(vaultCard).toBeVisible();
    await page.getByRole('button', { name: 'Đổi Công Khai', exact: true }).first().click();
    await expect(page.getByText('đã gửi chờ Admin duyệt')).toBeVisible();
    await expect(page.locator('main').getByText('Chờ Admin duyệt').first()).toBeVisible();

    // 3. Switch to Admin account -> open AdminDashboard -> Duyệt Bài & Công Thức
    await page.evaluate((adm) => {
      localStorage.setItem('bepviet_user_v1', JSON.stringify({
        ...adm,
        xpPoints: 9999,
        level: 10,
        streakDays: 5,
        dishesCookedCount: 10,
        favoriteRecipeIds: [],
        createdRecipeIds: [],
        unlockedBadgeIds: [],
        healthProfile: { weightKg: 60, heightCm: 170, age: 30, gender: 'male', activityLevel: 'moderate', goal: 'maintain', targetDailyCalories: 2000 },
        dailyCalorieHistory: [],
        cookingHistory: [],
      }));
      localStorage.setItem('bepviet_auth_session_v1', '1');
    }, adminAccount);

    await page.goto('/#admin');
    await page.reload();
    const modTab = page.getByRole('button', { name: /Duyệt Bài & Công Thức/ });
    await expect(modTab).toBeVisible();
    await expect(modTab).toContainText('2');
    await modTab.click();

    // Approve the member community post
    const postQueueCard = page.locator('main article').filter({ hasText: 'Mẹo kho cá không tanh' }).first();
    await expect(postQueueCard).toBeVisible();
    const fullPost = postQueueCard.getByText(/Nội dung cuối bài/);
    expect(await fullPost.evaluate(el => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
    await postQueueCard.getByRole('button', { name: 'Phê duyệt công khai' }).click();
    await expect(page.locator('main article').filter({ hasText: 'Mẹo kho cá không tanh' })).toHaveCount(0);

    // Reject the member recipe with a reason
    const recipeQueueCard = page.locator('main article').filter({ hasText: 'Cá Kho Tiêu Quê Nhà' }).first();
    await expect(recipeQueueCard).toBeVisible();
    await recipeQueueCard.getByRole('button', { name: 'Từ chối', exact: true }).click();
    await expect(recipeQueueCard.getByRole('button', { name: 'Xác nhận từ chối', exact: true })).toBeDisabled();
    await recipeQueueCard.getByPlaceholder('Nhập lý do để tác giả chỉnh sửa...').fill('Thiếu định lượng gia vị chi tiết');
    await recipeQueueCard.getByRole('button', { name: 'Xác nhận từ chối', exact: true }).click();
    await expect(page.locator('main article').filter({ hasText: 'Cá Kho Tiêu Quê Nhà' })).toHaveCount(0);

    // Approved post now appears publicly in Community feed
    await page.goto('/#community');
    await expect(page.locator('main article').filter({ hasText: 'Mẹo kho cá không tanh' }).first()).toBeVisible();

    // 4. Switch back to Member -> sees Rejected badge & reason in MyRecipeVault and ProfileView
    await page.evaluate((u) => {
      localStorage.setItem('bepviet_user_v1', JSON.stringify(u));
    }, member);

    await page.goto('/#my-recipes');
    await page.reload();
    await expect(page.locator('main').getByText('Bị từ chối').first()).toBeVisible();
    await expect(page.locator('main').getByText('Thiếu định lượng gia vị chi tiết').first()).toBeVisible();

    await page.goto('/#profile');
    await page.getByRole('tab', { name: /Công thức của tôi/ }).click();
    await expect(page.locator('main').getByText('Bị từ chối').first()).toBeVisible();
    await expect(page.locator('main').getByText('Thiếu định lượng gia vị chi tiết').first()).toBeVisible();
  });
});
