import type { CommunityPostMeta, CommunityPostType, Recipe, User } from '../types';
import { defaultAvatarDataUrl, SYSTEM_LOGO_AVATAR } from './avatar';
import { isAdminRole } from './roles';

import { isRecipeOwnedBy } from './recipeOwnership';

export function isApproved(recipe: { moderationStatus?: unknown }): boolean {
  return recipe.moderationStatus === undefined || recipe.moderationStatus === 'approved';
}

export function isPublicPost(recipe: Recipe): boolean {
  return !recipe.isPrivate && isApproved(recipe);
}

export function postVisibilityLabel(recipe: Recipe, isEn: boolean): string {
  if (recipe.isPrivate) return isEn ? 'Private' : 'Riêng tư';
  if (recipe.moderationStatus === 'rejected') return isEn ? 'Rejected' : 'Bị từ chối';
  if (!isApproved(recipe)) return isEn ? 'Pending admin review' : 'Chờ Admin duyệt';
  return isEn ? 'Public' : 'Công khai';
}

export function submissionState(isPrivate: boolean, user: User): Partial<Recipe> {
  return {
    updatedAt: new Date().toISOString(),
    moderationStatus: isPrivate ? undefined : isAdminRole(user.role) ? 'approved' : 'pending',
    moderationNote: undefined,
  };
}

export function approveModerationItem(recipe: Recipe, user: User): Recipe {
  if (!isAdminRole(user.role) || recipe.isPrivate || recipe.moderationStatus !== 'pending') return recipe;
  return { ...recipe, ...submissionState(false, user) };
}

export function rejectModerationItem(recipe: Recipe, user: User, reason: string): Recipe {
  const note = reason.trim().slice(0, 500);
  if (!note || !isAdminRole(user.role) || recipe.isPrivate || recipe.moderationStatus !== 'pending') return recipe;
  return { ...recipe, moderationStatus: 'rejected', moderationNote: note, updatedAt: new Date().toISOString() };
}

export function canHideCommunityPost(recipe: Recipe, user: User): boolean {
  return isVisibleInCommunityFeed(recipe) && !isRecipeOwnedBy(recipe, user)
    && !isAdminRecipeAuthor(recipe.author) && recipe.postType !== 'announcement';
}

const ADMIN_EMAIL = 'admin@bepviet.vn';
const ADMIN_ID = 'user-admin';

export interface CulinaryBgPreset {
  id: string;
  labelVi: string;
  labelEn: string;
  /** Class CSS nền gradient cho khung bài chữ nổi kiểu Facebook */
  className: string;
  swatchClass: string;
}

export const CULINARY_BG_STYLES: CulinaryBgPreset[] = [
  {
    id: 'sunset-spice',
    labelVi: 'Đất nung ấm',
    labelEn: 'Warm Terracotta',
    className: 'bg-gradient-to-br from-[#9C5B34] via-[#834627] to-[#5E2E19] text-[#FFFBF7]',
    swatchClass: 'bg-gradient-to-br from-[#9C5B34] to-[#5E2E19]',
  },
  {
    id: 'matcha-herb',
    labelVi: 'Lá thơm rừng',
    labelEn: 'Fresh Sage',
    className: 'bg-gradient-to-br from-[#4E6D41] via-[#3B5531] to-[#263A20] text-[#F7FBF4]',
    swatchClass: 'bg-gradient-to-br from-[#4E6D41] to-[#263A20]',
  },
  {
    id: 'chili-ember',
    labelVi: 'Gạch nung đỏ',
    labelEn: 'Clay Brick',
    className: 'bg-gradient-to-br from-[#9D4A3A] via-[#7E372B] to-[#54221B] text-[#FFF9F7]',
    swatchClass: 'bg-gradient-to-br from-[#9D4A3A] to-[#54221B]',
  },
  {
    id: 'berry-plum',
    labelVi: 'Chàm gốm cổ',
    labelEn: 'Ceramic Indigo',
    className: 'bg-gradient-to-br from-[#3C5668] via-[#2C4152] to-[#1D2D3B] text-[#F5FAFD]',
    swatchClass: 'bg-gradient-to-br from-[#3C5668] to-[#1D2D3B]',
  },
  {
    id: 'espresso-roast',
    labelVi: 'Cà phê rang',
    labelEn: 'Espresso Roast',
    className: 'bg-gradient-to-br from-[#332720] via-[#241B16] to-[#17110E] text-[#FAF3EA]',
    swatchClass: 'bg-gradient-to-br from-[#332720] to-[#17110E]',
  },
  {
    id: 'honey-citrus',
    labelVi: 'Nghệ mật ong',
    labelEn: 'Turmeric Honey',
    className: 'bg-gradient-to-br from-[#C89344] via-[#AE762B] to-[#87551B] text-[#FFFDF9]',
    swatchClass: 'bg-gradient-to-br from-[#C89344] to-[#87551B]',
  },
];

export const DAILY_FEELINGS = [
  { id: 'happy', emoji: '😊', vi: 'Vui vẻ', en: 'Happy' },
  { id: 'sad', emoji: '😢', vi: 'Buồn', en: 'Sad' },
  { id: 'excited', emoji: '🤩', vi: 'Háo hức', en: 'Excited' },
  { id: 'tired', emoji: '😮‍💨', vi: 'Mệt mỏi', en: 'Tired' },
  { id: 'peaceful', emoji: '😌', vi: 'Bình yên', en: 'At peace' },
  { id: 'homesick', emoji: '🥹', vi: 'Nhớ nhà', en: 'Homesick' },
  { id: 'worried', emoji: '😟', vi: 'Lo lắng', en: 'Worried' },
  { id: 'grateful', emoji: '🧡', vi: 'Biết ơn', en: 'Grateful' },
];

export const CULINARY_FEELINGS: { id: string; emoji: string; vi: string; en: string }[] = [
  { id: 'cooking', emoji: '🍳', vi: 'đang vào bếp', en: 'cooking right now' },
  { id: 'hungry', emoji: '😋', vi: 'đang thèm món ngon', en: 'craving something tasty' },
  { id: 'proud', emoji: '🥰', vi: 'hài lòng với thành phẩm', en: 'proud of this dish' },
  { id: 'spicy', emoji: '🌶️', vi: 'ăn cay siêu đã', en: 'loving spicy food' },
  { id: 'eatclean', emoji: '🥗', vi: 'đang ăn Eat Clean', en: 'eating clean' },
  { id: 'family', emoji: '🍲', vi: 'quây quần bữa cơm nhà', en: 'enjoying family dinner' },
  { id: 'coffee', emoji: '☕', vi: 'thư giãn cùng cà phê & bánh', en: 'chilling with coffee' },
  { id: 'party', emoji: '🎉', vi: 'mở tiệc cuối tuần', en: 'hosting a weekend feast' },
];

export const CULINARY_TOPICS: { id: string; vi: string; en: string }[] = [
  { id: 'kitchen-story', vi: 'Chuyện bếp núc', en: 'Kitchen story' },
  { id: 'cooking-tip', vi: 'Mẹo nấu ăn', en: 'Cooking tip' },
  { id: 'food-review', vi: 'Review quán ngon', en: 'Food review' },
  { id: 'qa', vi: 'Hỏi đáp món ăn', en: 'Recipe Q&A' },
  { id: 'showcase', vi: 'Khoe thành phẩm', en: 'Dish showcase' },
];

export const ADMIN_ANNOUNCEMENT_TOPICS: { id: string; vi: string; en: string }[] = [
  { id: 'update', vi: 'Cập nhật mới', en: 'New update' },
  { id: 'event', vi: 'Sự kiện ẩm thực', en: 'Food event' },
  { id: 'notice', vi: 'Thông báo hệ thống', en: 'System notice' },
  { id: 'guide', vi: 'Hướng dẫn cộng đồng', en: 'Community guide' },
];

export const CULINARY_EMOJIS = [
  '🍜', '🍲', '🍛', '🍱', '🍣', '🍤', '🥩', '🥗',
  '🍳', '🍰', '☕', '🌶️', '🧄', '🍋', '😋', '🔥',
  '❤️', '👏',
];

export function getCulinaryBgPreset(bgStyleId?: string): CulinaryBgPreset | undefined {
  if (!bgStyleId) return undefined;
  return CULINARY_BG_STYLES.find((item) => item.id === bgStyleId);
}

/** Kiểm tra tác giả bài viết có phải là Admin hệ thống hay không. */
export function isAdminRecipeAuthor(author?: Recipe['author']): boolean {
  if (!author) return false;
  return (
    author.id === ADMIN_ID ||
    author.email?.trim().toLowerCase() === ADMIN_EMAIL ||
    author.badgeTitle === 'Quản Trị Viên'
  );
}

/** Bài đăng cộng đồng dạng thông báo Admin hoặc bài viết bình thường kiểu Facebook (không phải công thức nấu ăn). */
export function isNonRecipeCommunityPost(recipe: Pick<Recipe, 'postType'>): boolean {
  return recipe.postType === 'announcement' || recipe.postType === 'status';
}

/**
 * Mục Khám Phá chỉ hiển thị công thức nấu ăn công khai (bao gồm công thức của Admin và công thức công khai của Người dùng).
 * Thông báo Admin và bài đăng kiểu Facebook của Người dùng không nằm ở Khám Phá.
 */
export function isVisibleInDiscoverCatalog(recipe: Recipe): boolean {
  if (!isPublicPost(recipe)) return false;
  return !isNonRecipeCommunityPost(recipe);
}

/**
 * Mục Cộng Đồng hiển thị:
 * 1. Thông báo mới của Admin ('announcement').
 * 2. Bài đăng / thông báo bình thường kiểu Facebook của Người dùng ('status').
 * 3. Công thức nấu ăn công khai của Người dùng (KHÔNG hiển thị công thức nấu ăn của Admin).
 */
export function isVisibleInCommunityFeed(recipe: Recipe): boolean {
  if (!isPublicPost(recipe)) return false;
  if (recipe.postType === 'announcement' || recipe.postType === 'status') {
    return true;
  }
  // Công thức nấu ăn của Admin chỉ hiển thị ở mục Khám Phá, không hiển thị trên Cộng Đồng.
  if (isAdminRecipeAuthor(recipe.author)) {
    return false;
  }
  // Món tự đồng bộ từ nguồn ngoài (TheMealDB / GitHub / RSS) không phải công thức do người dùng đăng.
  if (recipe.source) {
    return false;
  }
  const hasRecipeBody =
    Array.isArray(recipe.ingredients) &&
    recipe.ingredients.length > 0 &&
    Array.isArray(recipe.steps) &&
    recipe.steps.length > 0;
  return hasRecipeBody && Boolean(recipe.isCustom || recipe.isCommunityShared);
}

/**
 * Công thức do người dùng (không phải Admin/hệ thống) đăng công khai:
 * hiển thị đồng thời trên Cộng đồng và trên Khám phá (dùng cho bộ lọc "Người dùng").
 */
export function isPublicUserRecipe(recipe: Recipe): boolean {
  if (!recipe || !isVisibleInDiscoverCatalog(recipe)) return false;
  return isVisibleInCommunityFeed(recipe);
}

export interface CreateCommunityPostInput {
  user: User;
  content: string;
  title?: string;
  image?: string;
  feeling?: string;
  location?: string;
  topic?: string;
  bgStyle?: string;
  isPrivate?: boolean;
}

/** Tạo bài đăng Cộng đồng kiểu Facebook (Admin -> Thông báo mới, Người dùng -> Bài đăng bình thường). */
export function createCommunityPostRecord({
  user,
  content,
  title,
  image,
  feeling,
  location,
  topic,
  bgStyle,
  isPrivate = false,
}: CreateCommunityPostInput): Recipe {
  const isAdmin = isAdminRole(user.role);
  const postType: CommunityPostType = isAdmin ? 'announcement' : 'status';
  const cleanContent = content.trim();
  const cleanTitle = (title ?? '').trim();
  const cleanImage = (image ?? '').trim();
  const finalPrivate = isAdmin ? false : Boolean(isPrivate);
  const nowIso = new Date().toISOString();

  const meta: CommunityPostMeta = {};
  if (feeling?.trim()) meta.feeling = feeling.trim();
  if (location?.trim()) meta.location = location.trim();
  if (topic?.trim()) meta.topic = topic.trim();
  if (bgStyle?.trim() && !cleanImage) meta.bgStyle = bgStyle.trim();

  const tags = isAdmin ? ['Thông báo', 'Admin'] : ['Cộng đồng', 'Bài viết'];
  if (meta.topic) tags.push(meta.topic);

  return {
    id: `${postType}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    postType,
    ...(Object.keys(meta).length > 0 ? { communityMeta: meta } : {}),
    title: cleanTitle,
    titleEn: cleanTitle,
    description: cleanContent,
    descriptionEn: cleanContent,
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
    image: cleanImage,
    ingredients: [],
    steps: [],
    author: {
      id: user.id,
      email: user.email,
      name: user.name,
      avatar: isAdmin
        ? SYSTEM_LOGO_AVATAR
        : user.avatar || defaultAvatarDataUrl(user.avatarSeed || user.id),
      isVerified: isAdmin,
      badgeTitle: isAdmin ? 'Quản Trị Viên' : 'Thành Viên',
    },
    likesCount: 0,
    createdAt: nowIso,
    ...submissionState(finalPrivate, user),
    isPrivate: finalPrivate,
    isCommunityShared: !finalPrivate,
    comments: [],
    isCustom: true,
    tags,
  };
}
