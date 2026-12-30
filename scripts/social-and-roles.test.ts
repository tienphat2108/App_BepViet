import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { INITIAL_USER } from '../src/services/storage';
import { getFallbackDishImage, sanitizeExternalDishImageUrl } from '../src/assets/images';
import { isAdminRole, normalizeUserRole } from '../src/utils/roles';
import { resolveAvatarSrc, SYSTEM_LOGO_AVATAR } from '../src/utils/avatar';
import {
  applyPostReaction,
  applySharePostOnce,
  pruneDeletedRecipeFromUser,
  pruneMissingHiddenPostIds,
  pruneMissingRecipeReferences,
  updateSharedPostVisibility,
} from '../src/hooks/useSocialActions';
import { buildProfileTimelineItems } from '../src/components/ProfileView';
import { buildPageRange } from '../src/components/PaginationBar';
import { buildRecipeFromRssItem, LIVE_WORLD_RECIPE_SOURCES } from '../src/services/liveRecipeFeed';
import {
  approveModerationItem, rejectModerationItem, submissionState, canHideCommunityPost,
  createCommunityPostRecord,
  isPublicUserRecipe,
  isVisibleInCommunityFeed,
  isVisibleInDiscoverCatalog,
} from '../src/utils/communityPosts';
import { INITIAL_RECIPES } from '../src/data/recipes';
import type { ReactionType, Recipe, User } from '../src/types';

function makeUser(overrides: Partial<User> = {}): User {
  return {
    ...INITIAL_USER,
    id: 'user-test',
    email: 'tester@bepviet.vn',
    role: 'user',
    likedRecipeIds: [],
    postReactions: {},
    sharedPosts: [],
    hiddenPostIds: [],
    favoriteRecipeIds: [],
    ...overrides,
  };
}

test('vai trò hệ thống chỉ gồm admin và user, tự chuẩn hóa super_admin cũ về admin', () => {
  assert.equal(normalizeUserRole('admin'), 'admin');
  assert.equal(normalizeUserRole('super_admin'), 'admin');
  assert.equal(normalizeUserRole('user'), 'user');
  assert.equal(normalizeUserRole(undefined), 'user');
  assert.equal(isAdminRole('admin'), true);
  assert.equal(isAdminRole('super_admin'), true);
  assert.equal(isAdminRole('user'), false);
});

test('avatar Admin hệ thống luôn khóa theo logo chính thức', () => {
  assert.equal(SYSTEM_LOGO_AVATAR, '/icons/icon.svg');
  assert.equal(resolveAvatarSrc('https://example.com/custom.png', 'admin', true), SYSTEM_LOGO_AVATAR);
  assert.equal(resolveAvatarSrc('', 'admin', true), SYSTEM_LOGO_AVATAR);
  assert.equal(
    resolveAvatarSrc('https://example.com/user.png', 'user', false),
    'https://example.com/user.png'
  );
});

test('hệ thống cảm xúc hỗ trợ đủ 7 trạng thái và chuyển đổi không bị nhân đôi lượt thích', () => {
  const allReactions: ReactionType[] = ['like', 'love', 'haha', 'wow', 'sad', 'angry', 'star'];
  let user = makeUser();

  for (const reaction of allReactions) {
    user = applyPostReaction(user, 'recipe-1', reaction);
    assert.equal(user.postReactions?.['recipe-1'], reaction);
    assert.deepEqual(user.likedRecipeIds, ['recipe-1']);
  }

  // Hủy cảm xúc -> gỡ cả reaction lẫn likedRecipeIds
  user = applyPostReaction(user, 'recipe-1', null);
  assert.equal(user.postReactions?.['recipe-1'], undefined);
  assert.deepEqual(user.likedRecipeIds, []);
});

test('chia sẻ về Trang Cá Nhân chỉ cho phép tối đa 1 lần với chế độ Riêng tư / Công khai', () => {
  const user = makeUser();

  const first = applySharePostOnce(user, 'recipe-42', 'private', 'Để cuối tuần nấu');
  assert.equal(first.added, true);
  assert.equal(first.shared.visibility, 'private');
  assert.equal(first.user.sharedPosts?.length, 1);

  // Cố chia sẻ lại cùng bài lần thứ 2 -> chặn trùng
  const second = applySharePostOnce(first.user, 'recipe-42', 'public', 'Chia sẻ lần 2');
  assert.equal(second.added, false);
  assert.equal(second.user.sharedPosts?.length, 1);

  // Cho phép đổi chế độ hiển thị Công khai <-> Riêng tư trên bài đã chia sẻ
  const switched = updateSharedPostVisibility(first.user, first.shared.id, 'public');
  assert.equal(switched.sharedPosts?.[0].visibility, 'public');
});

test('khi bài viết đã ẩn bị xóa, hiddenPostIds và các liên kết cũ biến mất ngay lập tức', () => {
  const user = makeUser({
    hiddenPostIds: ['deleted-post', 'still-alive'],
    likedRecipeIds: ['deleted-post'],
    postReactions: { 'deleted-post': 'star' },
    favoriteRecipeIds: ['deleted-post'],
    sharedPosts: [
      { id: 'share-1', recipeId: 'deleted-post', sharedAt: '2026-12-06T00:00:00.000Z', visibility: 'public' },
    ],
  });

  const prunedByDelete = pruneDeletedRecipeFromUser(user, 'deleted-post');
  assert.deepEqual(prunedByDelete.hiddenPostIds, ['still-alive']);
  assert.deepEqual(prunedByDelete.likedRecipeIds, []);
  assert.equal(prunedByDelete.postReactions?.['deleted-post'], undefined);
  assert.deepEqual(prunedByDelete.favoriteRecipeIds, []);
  assert.deepEqual(prunedByDelete.sharedPosts, []);

  // Tự động dọn các mã bài viết ẩn không còn tồn tại trong catalog
  const prunedMissing = pruneMissingHiddenPostIds(prunedByDelete, new Set(['other-recipe']));
  assert.deepEqual(prunedMissing.hiddenPostIds, []);
});

test('buildPageRange tạo phân trang gọn đẹp đủ 7 vị trí cho danh sách nhiều trang', () => {
  assert.deepEqual(buildPageRange(1, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(buildPageRange(1, 12), [1, 2, 3, 4, 5, 'ellipsis', 12]);
  assert.deepEqual(buildPageRange(6, 12), [1, 'ellipsis', 5, 6, 7, 'ellipsis', 12]);
  assert.deepEqual(buildPageRange(12, 12), [1, 'ellipsis', 8, 9, 10, 11, 12]);
});

test('nguồn món mới toàn cầu (liveRecipeFeed) chuẩn hóa món nấu ăn đúng chuẩn Admin và lọc bỏ tin rác', () => {
  assert.ok(LIVE_WORLD_RECIPE_SOURCES.length >= 3);

  const validDish = buildRecipeFromRssItem(
    {
      title: 'Garlic Butter Salmon Skillet',
      link: 'https://www.budgetbytes.com/garlic-butter-salmon-skillet/',
      pubDate: '2026-12-06 08:00:00',
      thumbnail: 'https://www.budgetbytes.com/wp-content/uploads/salmon.jpg',
      description: '<p>Juicy pan-seared salmon with garlic butter sauce in 20 minutes.</p>',
      categories: ['Seafood', 'Dinner'],
    },
    'Budget Bytes'
  );
  assert.ok(validDish);
  assert.equal(validDish.author.avatar, SYSTEM_LOGO_AVATAR);
  assert.equal(validDish.source?.provider, 'world-rss');
  assert.equal(validDish.isPrivate, false);
  assert.ok(validDish.steps.length >= 3);

  // Bài viết không phải món nấu ăn (giveaway / podcast) bị lọc ra
  const nonRecipe = buildRecipeFromRssItem(
    {
      title: 'Spring Kitchen Giveaway Winner Announcement',
      link: 'https://example.com/giveaway',
      description: 'Subscribe to our podcast and giveaway!',
    },
    'Blog'
  );
  assert.equal(nonRecipe, null);
});

test('Cộng đồng: Admin chỉ hiện thông báo mới (công thức Admin chỉ ở Khám phá); Người dùng đăng được cả bài FB và công thức', () => {
  const adminRecipe: Recipe = INITIAL_RECIPES[0];
  // Công thức của Admin -> chỉ hiển thị ở Khám phá, KHÔNG hiển thị ở Cộng đồng
  assert.equal(isVisibleInDiscoverCatalog(adminRecipe), true);
  assert.equal(isVisibleInCommunityFeed(adminRecipe), false);

  // Admin đăng thông báo mới -> hiển thị ở Cộng đồng, KHÔNG hiển thị ở Khám phá
  const adminUser = makeUser({ id: 'user-admin', email: 'admin@bepviet.vn', name: 'Bếp Việt', role: 'admin' });
  const adminAnnouncement = createCommunityPostRecord({
    user: adminUser,
    title: 'Thông báo cập nhật mới',
    content: 'Bếp Việt vừa bổ sung phân trang và 7 biểu cảm mới!',
  });
  assert.equal(adminAnnouncement.postType, 'announcement');
  assert.equal(adminAnnouncement.author.avatar, SYSTEM_LOGO_AVATAR);
  assert.equal(isVisibleInCommunityFeed(adminAnnouncement), true);
  assert.equal(isVisibleInDiscoverCatalog(adminAnnouncement), false);

  // Người dùng đăng bài viết kiểu Facebook (kèm cảm xúc bếp núc, check-in, chủ đề, nền màu) -> hiển thị ở Cộng đồng, KHÔNG hiển thị ở Khám phá
  const memberUser = makeUser({ id: 'user-member', email: 'member@bepviet.vn', name: 'Minh Anh', role: 'user' });
  const memberStatus = createCommunityPostRecord({
    user: memberUser,
    content: 'Cuối tuần này cả nhà định nấu món gì thế mọi người?',
    feeling: '🍳 đang vào bếp',
    location: 'Bếp nhà mình',
    topic: 'Chuyện bếp núc',
    bgStyle: 'sunset-spice',
  });
  assert.equal(memberStatus.postType, 'status');
  assert.equal(memberStatus.communityMeta?.feeling, '🍳 đang vào bếp');
  assert.equal(memberStatus.communityMeta?.location, 'Bếp nhà mình');
  assert.equal(memberStatus.communityMeta?.topic, 'Chuyện bếp núc');
  assert.equal(memberStatus.communityMeta?.bgStyle, 'sunset-spice');
  assert.equal(memberStatus.moderationStatus, 'pending');
  assert.equal(isVisibleInCommunityFeed(memberStatus), false);
  assert.equal(approveModerationItem(memberStatus, memberUser), memberStatus);
  const approved = approveModerationItem(memberStatus, adminUser);
  assert.equal(isVisibleInCommunityFeed(approved), true);
  assert.equal(canHideCommunityPost(approved, memberUser), false);
  assert.equal(canHideCommunityPost(approved, adminUser), true);
  const rejected = rejectModerationItem(memberStatus, adminUser, '  Trùng bài ');
  assert.equal(rejected.moderationNote, 'Trùng bài');
  assert.equal(isVisibleInCommunityFeed(rejected), false);
  assert.equal(isVisibleInDiscoverCatalog({ ...adminRecipe, ...submissionState(false, memberUser) }), false);
  assert.equal(isVisibleInDiscoverCatalog(memberStatus), false);

  // Người dùng chọn "Chỉ mình tôi" khi đăng bài -> không hiển thị công khai trên Cộng đồng
  const privateStatus = createCommunityPostRecord({
    user: memberUser,
    content: 'Ghi chú riêng cho bữa tối',
    isPrivate: true,
  });
  assert.equal(privateStatus.isPrivate, true);
  assert.equal(isVisibleInCommunityFeed(privateStatus), false);

  // Người dùng đăng công thức công khai -> hiển thị ở cả Cộng đồng và Khám phá
  const memberRecipe: Recipe = {
    ...adminRecipe,
    id: 'member-recipe-1',
    postType: 'recipe',
    isCustom: true,
    isPrivate: false,
    isCommunityShared: true,
    author: {
      id: memberUser.id,
      email: memberUser.email,
      name: memberUser.name,
      avatar: '',
      badgeTitle: 'Đầu Bếp Thành Viên',
    },
  };
  assert.equal(isVisibleInCommunityFeed(memberRecipe), true);
  assert.equal(isVisibleInDiscoverCatalog(memberRecipe), true);
  assert.equal(isPublicUserRecipe(memberRecipe), true);
  assert.equal(isPublicUserRecipe(adminRecipe), false);
  assert.equal(isPublicUserRecipe(adminAnnouncement), false);
  assert.equal(isPublicUserRecipe(memberStatus), false);

  // Món tự đồng bộ từ nguồn ngoài (TheMealDB / RSS / GitHub) không nằm trong bộ lọc "Người dùng"
  const syncedWorldRecipe: Recipe = {
    ...memberRecipe,
    id: 'world-59999',
    isCustom: false,
    source: { provider: 'themealdb', id: '59999', url: 'https://www.themealdb.com/meal/59999', addedAt: '2026-12-18T00:00:00Z' },
  };
  assert.equal(isPublicUserRecipe(syncedWorldRecipe), false);
  assert.equal(isVisibleInDiscoverCatalog(syncedWorldRecipe), true);

  // Người dùng để công thức Riêng tư -> ẩn ở cả Cộng đồng và Khám phá
  const privateMemberRecipe: Recipe = { ...memberRecipe, id: 'member-recipe-priv', isPrivate: true };
  assert.equal(isVisibleInCommunityFeed(privateMemberRecipe), false);
  assert.equal(isVisibleInDiscoverCatalog(privateMemberRecipe), false);
  assert.equal(isPublicUserRecipe(privateMemberRecipe), false);
});

test('Ảnh món mới đưa lên: lọc URL lỗi/pixel/ngoài danh sách và luôn có ảnh cục bộ WebP hợp lệ', () => {
  assert.equal(sanitizeExternalDishImageUrl('https://www.themealdb.com/images/media/meals/abc.jpg'), 'https://www.themealdb.com/images/media/meals/abc.jpg');
  assert.equal(sanitizeExternalDishImageUrl('https://i0.wp.com/budgetbytes.com/wp-content/uploads/dish.jpg?w=800&amp;ssl=1'), 'https://i0.wp.com/budgetbytes.com/wp-content/uploads/dish.jpg?w=800&ssl=1');
  assert.equal(sanitizeExternalDishImageUrl('https://example-untrusted.invalid/photo.jpg'), '');
  assert.equal(sanitizeExternalDishImageUrl('https://www.budgetbytes.com/wp-content/uploads/1x1-pixel.png'), '');
  assert.equal(sanitizeExternalDishImageUrl('https://www.budgetbytes.com/podcast.mp3'), '');

  for (const category of ['man', 'canh', 'xao', 'chay', 'sang', 'trang_mieng'] as const) {
    const img = getFallbackDishImage({ id: `test-${category}`, category, title: 'Món thử nghiệm' });
    assert.equal(img, '/images/dishes/dish-placeholder.svg');
    assert.equal(fs.existsSync(path.resolve(process.cwd(), 'public', img.slice(1))), true, `Missing fallback image: ${img}`);
  }

  // Bài RSS không có ảnh thật hợp lệ phải bị loại thay vì mượn ảnh món khác.
  const rssWithBadImg = buildRecipeFromRssItem(
    {
      title: 'Garlic Butter Shrimp',
      link: 'https://www.budgetbytes.com/garlic-butter-shrimp/',
      thumbnail: 'https://blocked-random-cdn.example/broken.jpg',
      description: 'Quick shrimp dinner.',
    },
    'Budget Bytes'
  );
  assert.equal(rssWithBadImg, null);

  const rssWithRealImg = buildRecipeFromRssItem(
    {
      title: 'Garlic Butter Shrimp',
      link: 'https://www.budgetbytes.com/garlic-butter-shrimp/',
      thumbnail: 'https://www.budgetbytes.com/wp-content/uploads/garlic-shrimp.jpg',
      description: 'Quick shrimp dinner.',
    },
    'Budget Bytes'
  );
  assert.ok(rssWithRealImg);
  assert.equal(rssWithRealImg.image, 'https://www.budgetbytes.com/wp-content/uploads/garlic-shrimp.jpg');
});

test('Trang Cá Nhân: dọn sạch bài chia sẻ đã xóa về 0 và gộp Bài chia sẻ + Công thức cộng đồng kèm nhãn rõ ràng', () => {
  const memberUser = makeUser({
    id: 'user-member',
    email: 'member@bepviet.vn',
    name: 'Minh Anh',
    role: 'user',
    sharedPosts: [
      { id: 'share-stale', recipeId: 'deleted-recipe-999', sharedAt: '2026-12-05T10:00:00.000Z', visibility: 'public' },
    ],
    hiddenPostIds: ['deleted-recipe-999'],
    favoriteRecipeIds: ['deleted-recipe-999'],
    likedRecipeIds: ['deleted-recipe-999'],
    postReactions: { 'deleted-recipe-999': 'love' },
  });

  // Khi bài chia sẻ cũ không còn trong danh sách -> timeline trả về 0 ngay (không còn lỗi hiển thị số 1 ảo)
  const emptyTimeline = buildProfileTimelineItems(memberUser, INITIAL_RECIPES);
  assert.equal(emptyTimeline.length, 0);

  // pruneMissingRecipeReferences tự dọn sạch mọi khóa mồ côi về 0
  const cleanedUser = pruneMissingRecipeReferences(memberUser, new Set(INITIAL_RECIPES.map((r) => r.id)));
  assert.equal(cleanedUser.sharedPosts?.length, 0);
  assert.equal(cleanedUser.hiddenPostIds?.length, 0);
  assert.equal(cleanedUser.favoriteRecipeIds.length, 0);
  assert.equal(cleanedUser.likedRecipeIds?.length, 0);
  assert.equal(Object.keys(cleanedUser.postReactions ?? {}).length, 0);

  // Khi có cả bài chia sẻ hợp lệ + bài viết cộng đồng + công thức cộng đồng -> gộp chung và gắn đúng kind
  const ownCommunityRecipe: Recipe = {
    ...INITIAL_RECIPES[0],
    id: 'own-recipe-public',
    postType: 'recipe',
    isCustom: true,
    isPrivate: false,
    isCommunityShared: true,
    createdAt: '2026-12-06T09:00:00.000Z',
    author: { id: memberUser.id, email: memberUser.email, name: memberUser.name, avatar: '' },
  };
  const ownPrivateRecipe: Recipe = {
    ...ownCommunityRecipe,
    id: 'own-recipe-private',
    isPrivate: true,
    isCommunityShared: false,
  };
  const ownStatus = createCommunityPostRecord({
    user: memberUser,
    content: 'Hôm nay nấu bún bò Huế siêu ngon!',
  });
  const activeUser: User = {
    ...cleanedUser,
    sharedPosts: [
      { id: 'share-live', recipeId: INITIAL_RECIPES[1].id, sharedAt: '2026-12-06T12:00:00.000Z', visibility: 'public' },
    ],
  };

  const timeline = buildProfileTimelineItems(activeUser, [
    ...INITIAL_RECIPES,
    ownCommunityRecipe,
    ownPrivateRecipe,
    ownStatus,
  ]);
  const kinds = timeline.map((item) => item.kind);
  assert.ok(kinds.includes('shared'));
  assert.ok(kinds.includes('community-recipe'));
  assert.ok(kinds.includes('community-post'));
  // Công thức riêng tư không lẫn vào mục Bài chia sẻ & Cộng đồng (nó nằm ở Công thức của tôi)
  assert.equal(timeline.some((item) => item.recipe.id === ownPrivateRecipe.id), false);
});
