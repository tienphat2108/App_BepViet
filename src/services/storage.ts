import {
  User,
  Recipe,
  DailyMealPlan,
  ReminderSettings,
  Language,
  ThemeMode,
  DishVerificationSubmission,
  SystemUserAccount,
} from '../types';
import { INITIAL_RECIPES } from '../data/recipes';
import { DISH_IMAGES, resolveLocalImage } from '../assets/images';
import { EMPTY_DISH_SYNC_STATE, DishSyncState } from './dishSync';
import { DEFAULT_HEALTH_PROFILE, normalizeHealthProfile } from '../utils/nutrition';
import { generateDailyMealPlan } from '../utils/mealRandomizer';

const STORAGE_KEYS = {
  USER: 'bepviet_user_v1',
  SYSTEM_USERS: 'bepviet_system_users_v1',
  SYSTEM_USERS_VERSION: 'bepviet_system_users_version_v1',
  CUSTOM_RECIPES: 'bepviet_custom_recipes_v1',
  MEAL_PLAN: 'bepviet_meal_plan_v1',
  REMINDERS: 'bepviet_reminders_v1',
  LANGUAGE: 'bepviet_lang_v1',
  THEME: 'bepviet_theme_v1',
  SUBMISSIONS: 'bepviet_submissions_v1',
  WORLD_RECIPES: 'bepviet_world_recipes_v1',
  DISH_SYNC: 'bepviet_dish_sync_v1',
  POST_COMMENTS: 'bepviet_post_comments_v1',
  POST_REPORTS: 'bepviet_post_reports_v1',
  AUTH_SESSION: 'bepviet_auth_session_v1',
};

export const INITIAL_USER: User = {
  id: 'user_default',
  name: 'Người Dùng',
  email: '',
  avatar: '',
  provider: 'email',
  streakDays: 0,
  xpPoints: 0,
  level: 1,
  dishesCookedCount: 0,
  favoriteRecipeIds: [],
  likedRecipeIds: [],
  sharedPosts: [],
  hiddenPostIds: [],
  createdRecipeIds: [],
  unlockedBadgeIds: [],
  healthProfile: DEFAULT_HEALTH_PROFILE,
  lastActiveDate: new Date().toISOString().split('T')[0],
  role: 'user',
};

export const DEFAULT_REMINDERS: ReminderSettings = {
  enabled: true,
  breakfastTime: '07:00',
  lunchTime: '11:30',
  dinnerTime: '18:00',
};

/** Khách chưa đăng nhập: xem được danh sách nhưng mọi hành động cần tài khoản đều bị chặn. */
export const GUEST_USER: User = {
  ...INITIAL_USER,
  id: 'guest',
  name: 'Khách Ghé Thăm',
  email: 'guest@bepviet.vn',
  avatar: '',
  provider: 'guest',
  streakDays: 0,
  xpPoints: 0,
  level: 1,
  dishesCookedCount: 0,
  favoriteRecipeIds: [],
  likedRecipeIds: [],
  sharedPosts: [],
  hiddenPostIds: [],
  createdRecipeIds: [],
  unlockedBadgeIds: [],
  role: 'user',
};

export function loadUser(): User {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.USER);
    if (raw) {
      const parsed = JSON.parse(raw) as User;
      // Máy đã dùng bản cũ còn lưu tên admin cũ trong phiên hiện tại.
      if (parsed.name === LEGACY_ROOT_ADMIN_NAME && parsed.email.toLowerCase() === ROOT_ADMIN_EMAIL) {
        parsed.name = ROOT_ADMIN_NAME;
      }
      return {
        ...parsed,
        likedRecipeIds: parsed.likedRecipeIds ?? [],
        sharedPosts: parsed.sharedPosts ?? [],
        hiddenPostIds: parsed.hiddenPostIds ?? [],
        healthProfile: normalizeHealthProfile(parsed.healthProfile),
      };
    }
  } catch (e) {
    console.warn('Failed reading user from storage', e);
  }
  return INITIAL_USER;
}

export function saveUser(user: User): void {
  try {
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
  } catch (e) {
    console.warn('Failed saving user', e);
  }
}

/** Phiên đăng nhập: chưa có = mở trang đăng nhập trước khi vào hệ thống. */
export function loadAuthSession(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEYS.AUTH_SESSION) === '1';
  } catch {
    return false;
  }
}

export function saveAuthSession(active: boolean): void {
  try {
    if (active) localStorage.setItem(STORAGE_KEYS.AUTH_SESSION, '1');
    else localStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
  } catch (e) {
    console.warn('Failed saving auth session', e);
  }
}

export const INITIAL_CUSTOM_RECIPES: Recipe[] = [
  {
    id: 'custom-private-suon-nuong',
    title: 'Sườn Nướng Mật Ong Gia Truyền',
    titleEn: 'Secret Family Honey Glazed Grilled Pork Ribs',
    description: 'Bí quyết ướp sườn mềm ngọt mọng nước với mật ong rừng và nước cốt tỏi ớt, giữ độc quyền trong sổ tay gia đình.',
    descriptionEn: 'Tender and juicy pork ribs marinated with wild honey and garlic juice, kept private in the family cookbook.',
    category: 'man',
    mealTime: 'toi',
    prepTimeMinutes: 20,
    cookTimeMinutes: 35,
    servings: 4,
    calories: 420,
    protein: 34,
    carbs: 12,
    fat: 22,
    difficulty: 'medium',
    region: 'nam',
    country: 'Việt Nam',
    countryCode: 'VN',
    cuisineZone: 'vietnam',
    image: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=800&q=80',
    ingredients: [
      { name: 'Sườn non heo tươi', amount: '600', unit: 'g', aisle: 'meat' },
      { name: 'Mật ong nguyên chất', amount: '3', unit: 'muỗng canh', aisle: 'spice' },
      { name: 'Nước tương & dầu hào', amount: '2', unit: 'muỗng canh', aisle: 'spice' },
      { name: 'Hành tím, tỏi băm nhuyễn', amount: '3', unit: 'củ', aisle: 'vegetable' },
      { name: 'Dầu mè thơm', amount: '1', unit: 'muỗng cà phê', aisle: 'spice' },
    ],
    steps: [
      {
        stepNumber: 1,
        instruction: 'Sườn rửa sạch với nước muối loãng, chặt dẻ vừa ăn rồi dùng khăn sạch thấm khô nước.',
        instructionEn: 'Rinse pork ribs in salted water, chop into bite-sized pieces and pat dry.',
        timerSeconds: 300,
      },
      {
        stepNumber: 2,
        instruction: 'Trộn đều mật ong, dầu hào, nước tương, tiêu, dầu mè và hành tỏi băm. Ướp sườn ít nhất 30 phút trong ngăn mát.',
        instructionEn: 'Mix honey, oyster sauce, soy sauce, pepper, sesame oil, and minced garlic. Marinate ribs for at least 30 minutes in the fridge.',
        timerSeconds: 1800,
      },
      {
        stepNumber: 3,
        instruction: 'Làm nóng nồi chiên không dầu hoặc lò nướng ở 180°C. Nướng sườn mỗi mặt 12-15 phút, phết sốt mật ong đều tay cho vàng óng.',
        instructionEn: 'Preheat air fryer or oven to 180°C. Grill each side for 12-15 minutes, brushing honey glaze evenly until golden brown.',
        timerSeconds: 900,
      },
    ],
    author: {
      id: 'user-member',
      email: 'user@bepviet.vn',
      name: 'Người Dùng',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80',
      isVerified: true,
      badgeTitle: 'Bếp Trưởng Gia Đình',
    },
    likesCount: 1,
    isCommunityShared: false,
    isPrivate: true, // PRIVATE - Only for the user themselves
    comments: [],
    isCustom: true,
    tags: ['Gia truyền', 'Món mặn', 'Bí quyết riêng', 'Riêng tư'],
  },
  {
    id: 'custom-public-che-khuc-bach',
    title: 'Chè Khúc Bạch Hạnh Nhân Sữa Tươi',
    titleEn: 'Almond Panna Cotta Sweet Soup',
    description: 'Món tráng miệng thanh mát thơm béo với từng viên khúc bạch mềm tan, hạnh nhân giòn rụm và nước nhãn ngọt dịu đã chia sẻ cho cộng đồng.',
    descriptionEn: 'Refreshing dessert with soft milk cubes, crunchy toasted almonds, and sweet longan syrup shared with the community.',
    category: 'chay',
    mealTime: 'trua',
    prepTimeMinutes: 25,
    cookTimeMinutes: 15,
    servings: 4,
    calories: 220,
    protein: 6,
    carbs: 35,
    fat: 7,
    difficulty: 'easy',
    region: 'all',
    country: 'Việt Nam',
    countryCode: 'VN',
    cuisineZone: 'vietnam',
    image: 'https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=800&q=80',
    ingredients: [
      { name: 'Sữa tươi không đường', amount: '250', unit: 'ml', aisle: 'pantry' },
      { name: 'Kem tươi whipping cream', amount: '250', unit: 'ml', aisle: 'pantry' },
      { name: 'Bột gelatin', amount: '20', unit: 'g', aisle: 'pantry' },
      { name: 'Đường phèn', amount: '80', unit: 'g', aisle: 'spice' },
      { name: 'Hạnh nhân lát rang vàng', amount: '30', unit: 'g', aisle: 'pantry' },
      { name: 'Nhãn lồng tươi hoặc đóng hộp', amount: '1', unit: 'hộp', aisle: 'vegetable' },
    ],
    steps: [
      {
        stepNumber: 1,
        instruction: 'Ngâm bột gelatin với 50ml nước lạnh khoảng 10 phút cho nở đều hoàn toàn.',
        instructionEn: 'Soak gelatin powder in 50ml cold water for 10 minutes until bloomed.',
        timerSeconds: 600,
      },
      {
        stepNumber: 2,
        instruction: 'Đun ấm sữa tươi, whipping cream và đường (không sôi bùng), tắt bếp rồi cho gelatin đã nở vào khuấy tan.',
        instructionEn: 'Warm fresh milk, whipping cream, and sugar (do not boil), remove from heat and stir in bloomed gelatin.',
        timerSeconds: 300,
      },
      {
        stepNumber: 3,
        instruction: 'Đổ hỗn hợp ra khuôn, để nguội rồi cho vào ngăn mát tủ lạnh 4-5 tiếng đến khi đông chắc. Cắt hình lượn sóng vừa ăn.',
        instructionEn: 'Pour into mold, chill in refrigerator for 4-5 hours until firmly set. Slice into wavy bite-sized cubes.',
        timerSeconds: 300,
      },
      {
        stepNumber: 4,
        instruction: 'Nấu nước đường phèn thanh mát. Múc khúc bạch ra bát, thêm cùi nhãn, chan nước đường phèn và rắc hạnh nhân thơm lừng.',
        instructionEn: 'Boil rock sugar syrup. Place milk cubes and longan into bowls, ladle in syrup and sprinkle with toasted almonds.',
        timerSeconds: 180,
      },
    ],
    author: {
      id: 'user-member',
      email: 'user@bepviet.vn',
      name: 'Người Dùng',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80',
      isVerified: true,
      badgeTitle: 'Đầu Bếp Sáng Tạo',
    },
    likesCount: 14,
    isCommunityShared: true,
    isPrivate: false, // PUBLIC - Shared to community
    comments: [],
    isCustom: true,
    tags: ['Tráng miệng', 'Cộng đồng', 'Thanh mát', 'Công khai'],
  },
];

export function loadCustomRecipes(): Recipe[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CUSTOM_RECIPES);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((r) => ({
          ...r,
          image: resolveLocalImage(r.image),
          // Món mẫu đời cũ ghi tên tác giả giả lập: gán về tài khoản thành viên
          // để sổ tay và trang cá nhân cùng nhận đúng một danh sách món.
          author:
            r.author?.name === 'Đầu Bếp Gia Đình'
              ? { ...r.author, id: 'user-member', email: 'user@bepviet.vn', name: 'Người Dùng' }
              : r.author,
        }));
      }
    }
  } catch (e) {
    console.warn('Failed reading custom recipes', e);
  }
  return INITIAL_CUSTOM_RECIPES;
}

export function saveCustomRecipes(recipes: Recipe[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.CUSTOM_RECIPES, JSON.stringify(recipes));
  } catch (e) {
    console.warn('Failed saving custom recipes', e);
  }
}

export function loadDailyMealPlan(recipes: Recipe[]): DailyMealPlan {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.MEAL_PLAN);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.date === new Date().toISOString().split('T')[0]) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Failed reading meal plan', e);
  }
  const newPlan = generateDailyMealPlan(recipes);
  saveDailyMealPlan(newPlan);
  return newPlan;
}

export function saveDailyMealPlan(plan: DailyMealPlan): void {
  try {
    localStorage.setItem(STORAGE_KEYS.MEAL_PLAN, JSON.stringify(plan));
  } catch (e) {
    console.warn('Failed saving meal plan', e);
  }
}

export function loadReminders(): ReminderSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.REMINDERS);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.warn('Failed reading reminders', e);
  }
  return DEFAULT_REMINDERS;
}

export function saveReminders(settings: ReminderSettings): void {
  try {
    localStorage.setItem(STORAGE_KEYS.REMINDERS, JSON.stringify(settings));
  } catch (e) {
    console.warn('Failed saving reminders', e);
  }
}

export function loadLanguage(): Language {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LANGUAGE);
    if (raw === 'vi' || raw === 'en') return raw;
  } catch (e) {
    console.warn('Failed reading language', e);
  }
  return 'vi';
}

export function saveLanguage(lang: Language): void {
  try {
    localStorage.setItem(STORAGE_KEYS.LANGUAGE, lang);
  } catch (e) {
    console.warn('Failed saving language', e);
  }
}

export function loadTheme(): ThemeMode {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.THEME);
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  } catch (e) {
    console.warn('Failed reading theme', e);
  }
  return 'light';
}

export function saveTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(STORAGE_KEYS.THEME, theme);
  } catch (e) {
    console.warn('Failed saving theme', e);
  }
}

export const INITIAL_SUBMISSIONS: DishVerificationSubmission[] = [
  {
    id: 'sub-1',
    recipeId: 'thit-kho-tau',
    recipeTitle: 'Thịt Kho Tàu Nước Dừa',
    recipeTitleEn: 'Caramelized Braised Pork with Eggs',
    photoUrl: DISH_IMAGES.thitKhoTau,
    note: 'Thịt ba chỉ kho màu cánh gián rất đẹp, nước dừa thơm lừng béo ngậy!',
    submittedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    status: 'approved',
    score: 9.6,
    chefFeedback: 'Thành phẩm xuất sắc! Thịt ba chỉ lên màu cánh gián tự nhiên, trứng thấm đều vị, nước sốt sánh bóng chuẩn phong cách Nam Bộ.',
    xpAwarded: 75,
    userId: 'user_default',
    userName: 'Đầu Bếp Gia Đình',
    userAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80',
  },
  {
    id: 'sub-2',
    recipeId: 'canh-chua-ca-loc',
    recipeTitle: 'Canh Chua Cá Lóc Nam Bộ',
    recipeTitleEn: 'Southern Sweet & Sour Fish Soup',
    photoUrl: DISH_IMAGES.canhChuaCa,
    note: 'Nước canh chua thanh của me, cá lóc ngọt thịt không bị nát!',
    submittedAt: new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString(),
    status: 'approved',
    score: 9.4,
    chefFeedback: 'Nước dùng trong vắt, cá giữ được độ dai ngọt tự nhiên, dọc mùng và đậu bắp giòn tươi. Rất đáng khen ngợi!',
    xpAwarded: 75,
    userId: 'user-mai',
    userName: 'Cô Mai Hà Nội',
    userAvatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=120&q=80',
  },
  {
    id: 'sub-3',
    recipeId: 'pho-bo-ha-noi',
    recipeTitle: 'Phở Bò Gia Truyền Hà Nội',
    recipeTitleEn: 'Hanoi Traditional Beef Pho',
    photoUrl: DISH_IMAGES.phoBo,
    note: 'Nước dùng ninh xương thơm phức mùi hoa hồi thảo quả, bánh phở mềm.',
    submittedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    status: 'approved',
    score: 9.8,
    chefFeedback: 'Đẳng cấp nước dùng chuẩn vị truyền thống! Hương hồi quế thanh nhẹ, thịt bò tái chín mềm tan. Đạt chuẩn điểm xếp hạng cao nhất!',
    xpAwarded: 80,
    userId: 'user-hoanganh',
    userName: 'Bếp Nhà Hoàng Anh',
    userAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=120&q=80',
  },
];

export function loadSubmissions(): DishVerificationSubmission[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SUBMISSIONS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((s) => ({ ...s, photoUrl: resolveLocalImage(s.photoUrl) }));
      }
    }
  } catch (e) {
    console.warn('Failed reading submissions from storage', e);
  }
  return INITIAL_SUBMISSIONS;
}

// ============================================================
// WORLD DISHES AUTO-IMPORTED FROM THEMEALDB
// ============================================================

export function loadWorldRecipes(): Recipe[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.WORLD_RECIPES);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.warn('Failed reading world recipes', e);
  }
  return [];
}

export function saveWorldRecipes(recipes: Recipe[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.WORLD_RECIPES, JSON.stringify(recipes));
  } catch (e) {
    console.warn('Failed saving world recipes', e);
  }
}

export function loadDishSyncState(): DishSyncState {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DISH_SYNC);
    if (raw) return { ...EMPTY_DISH_SYNC_STATE, ...JSON.parse(raw) };
  } catch (e) {
    console.warn('Failed reading dish sync state', e);
  }
  return EMPTY_DISH_SYNC_STATE;
}

export function saveDishSyncState(state: DishSyncState): void {
  try {
    localStorage.setItem(STORAGE_KEYS.DISH_SYNC, JSON.stringify(state));
  } catch (e) {
    console.warn('Failed saving dish sync state', e);
  }
}

export function saveSubmissions(submissions: DishVerificationSubmission[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SUBMISSIONS, JSON.stringify(submissions));
  } catch (e) {
    console.warn('Failed saving submissions', e);
  }
}

// ============================================================
// SYSTEM USERS & ROLE-BASED ACCESS CONTROL (RBAC) STORAGE
// ============================================================

const ROOT_ADMIN_EMAIL = 'admin@bepviet.vn';
const ROOT_ADMIN_NAME = 'Bếp Việt';
const LEGACY_ROOT_ADMIN_NAME = 'Quản Trị Viên';

export const INITIAL_SYSTEM_USERS: SystemUserAccount[] = [
  {
    id: 'user-admin',
    name: ROOT_ADMIN_NAME,
    email: ROOT_ADMIN_EMAIL,
    role: 'super_admin',
    avatar: '',
    joinedDate: '01/01/2026',
    status: 'active',
    dishesCooked: 0,
    xpPoints: 0,
    phone: '',
    assignedBy: 'System Root',
  },
  {
    id: 'user-member',
    name: 'Người Dùng',
    email: 'user@bepviet.vn',
    role: 'user',
    avatar: '',
    joinedDate: '01/01/2026',
    status: 'active',
    dishesCooked: 0,
    xpPoints: 0,
    phone: '',
    assignedBy: 'admin@bepviet.vn',
  },
];

const SYSTEM_USERS_SEED_VERSION = '2';

export function loadSystemUsers(): SystemUserAccount[] {
  try {
    // Bản seed mới thay toàn bộ danh sách tài khoản mẫu cũ trên máy đã dùng trước đó.
    if (localStorage.getItem(STORAGE_KEYS.SYSTEM_USERS_VERSION) !== SYSTEM_USERS_SEED_VERSION) {
      localStorage.setItem(STORAGE_KEYS.SYSTEM_USERS, JSON.stringify(INITIAL_SYSTEM_USERS));
      localStorage.setItem(STORAGE_KEYS.SYSTEM_USERS_VERSION, SYSTEM_USERS_SEED_VERSION);
      return INITIAL_SYSTEM_USERS;
    }
    const raw = localStorage.getItem(STORAGE_KEYS.SYSTEM_USERS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((account: SystemUserAccount) =>
          account.id === 'user-admin' && account.name === LEGACY_ROOT_ADMIN_NAME
            ? { ...account, name: ROOT_ADMIN_NAME }
            : account
        );
      }
    }
  } catch (e) {
    console.warn('Failed reading system users from storage', e);
  }
  return INITIAL_SYSTEM_USERS;
}

export function saveSystemUsers(users: SystemUserAccount[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SYSTEM_USERS, JSON.stringify(users));
    localStorage.setItem(STORAGE_KEYS.SYSTEM_USERS_VERSION, SYSTEM_USERS_SEED_VERSION);
  } catch (e) {
    console.warn('Failed saving system users', e);
  }
}

// ============================================================
// BÌNH LUẬN CỘNG ĐỒNG (cho cả món dựng sẵn lẫn món tự tạo)
// ============================================================

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();

export const INITIAL_POST_COMMENTS: Record<string, import('../types').RecipeComment[]> = {
  'thit-kho-tau': [
    {
      id: 'cmt-seed-1',
      userName: 'Cô Mai Hà Nội',
      userAvatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=120&q=80',
      content: 'Kho bằng nước dừa đúng chuẩn Nam Bộ, nhà mình tuần nào cũng nấu một nồi!',
      createdAt: hoursAgo(5),
      rating: 5,
    },
    {
      id: 'cmt-seed-2',
      userName: 'Bếp Nhà Hoàng Anh',
      userAvatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=120&q=80',
      content: 'Bí quyết thắng nước hàng lửa nhỏ rất đáng học, màu cánh gián đẹp quá.',
      createdAt: hoursAgo(2),
      rating: 5,
    },
  ],
  'pho-bo-ha-noi': [
    {
      id: 'cmt-seed-3',
      userName: 'Minh Kwan Masterchef',
      userAvatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=120&q=80',
      content: 'Ninh xương 6 tiếng với hồi quế nướng thơm đúng vị phố cổ Hà Nội.',
      createdAt: hoursAgo(9),
      rating: 5,
    },
  ],
  'custom-public-che-khuc-bach': [
    {
      id: 'cmt-seed-4',
      userName: 'Cô Mai Hà Nội',
      userAvatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=120&q=80',
      content: 'Khúc bạch mềm tan, nước nhãn thanh mát, cả nhà mình ai cũng thích!',
      createdAt: hoursAgo(20),
      rating: 5,
    },
  ],
};

export function loadPostComments(): Record<string, import('../types').RecipeComment[]> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.POST_COMMENTS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (e) {
    console.warn('Failed reading post comments', e);
  }
  return INITIAL_POST_COMMENTS;
}

export function savePostComments(comments: Record<string, import('../types').RecipeComment[]>): void {
  try {
    localStorage.setItem(STORAGE_KEYS.POST_COMMENTS, JSON.stringify(comments));
  } catch (e) {
    console.warn('Failed saving post comments', e);
  }
}

export function loadPostReports(): import('../types').PostReport[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.POST_REPORTS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.warn('Failed reading post reports', e);
  }
  return [];
}

export function savePostReports(reports: import('../types').PostReport[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.POST_REPORTS, JSON.stringify(reports));
  } catch (e) {
    console.warn('Failed saving post reports', e);
  }
}

