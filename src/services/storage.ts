import {
  User,
  Recipe,
  ShoppingItem,
  DailyMealPlan,
  ReminderSettings,
  Language,
  ThemeMode,
  DishVerificationSubmission,
  SystemUserAccount,
  UserRole,
} from '../types';
import { INITIAL_RECIPES } from '../data/recipes';
import { DISH_IMAGES, resolveLocalImage } from '../assets/images';
import { EMPTY_DISH_SYNC_STATE, DishSyncState } from './dishSync';
import { DEFAULT_HEALTH_PROFILE, normalizeHealthProfile } from '../utils/nutrition';
import { generateDailyMealPlan } from '../utils/mealRandomizer';

const STORAGE_KEYS = {
  USER: 'bepviet_user_v1',
  SYSTEM_USERS: 'bepviet_system_users_v1',
  CUSTOM_RECIPES: 'bepviet_custom_recipes_v1',
  SHOPPING_LIST: 'bepviet_shopping_list_v1',
  MEAL_PLAN: 'bepviet_meal_plan_v1',
  REMINDERS: 'bepviet_reminders_v1',
  LANGUAGE: 'bepviet_lang_v1',
  THEME: 'bepviet_theme_v1',
  SUBMISSIONS: 'bepviet_submissions_v1',
  WORLD_RECIPES: 'bepviet_world_recipes_v1',
  DISH_SYNC: 'bepviet_dish_sync_v1',
};

export const INITIAL_USER: User = {
  id: 'user_default',
  name: 'Đầu Bếp Gia Đình',
  email: 'roghe2021@gmail.com',
  avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80',
  provider: 'google',
  streakDays: 7,
  xpPoints: 1820,
  level: 4,
  dishesCookedCount: 22,
  favoriteRecipeIds: ['thit-kho-tau', 'canh-chua-ca-loc', 'pho-bo-ha-noi'],
  createdRecipeIds: [],
  unlockedBadgeIds: ['badge-novice', 'badge-braise-master', 'badge-streak-7'],
  healthProfile: DEFAULT_HEALTH_PROFILE,
  lastActiveDate: new Date().toISOString().split('T')[0],
  role: 'super_admin',
};

export const DEFAULT_REMINDERS: ReminderSettings = {
  enabled: true,
  breakfastTime: '07:00',
  lunchTime: '11:30',
  dinnerTime: '18:00',
};

export function loadUser(): User {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.USER);
    if (raw) {
      const parsed = JSON.parse(raw) as User;
      return { ...parsed, healthProfile: normalizeHealthProfile(parsed.healthProfile) };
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
      name: 'Đầu Bếp Gia Đình',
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
      name: 'Đầu Bếp Gia Đình',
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
        return parsed.map((r) => ({ ...r, image: resolveLocalImage(r.image) }));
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

export function loadShoppingList(): ShoppingItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SHOPPING_LIST);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.warn('Failed reading shopping list', e);
  }
  // Default sample shopping list based on favorite meals
  return [
    { id: 'shop-1', name: 'Thịt ba chỉ rút sườn', quantity: '500g', aisle: 'meat', checked: false, recipeOrigin: 'Thịt Kho Tàu Nước Dừa', estimatedPriceVnd: 75000 },
    { id: 'shop-2', name: 'Nước dừa xiêm', quantity: '1 trái', aisle: 'pantry', checked: false, recipeOrigin: 'Thịt Kho Tàu Nước Dừa', estimatedPriceVnd: 15000 },
    { id: 'shop-3', name: 'Cá lóc đồng', quantity: '1 con 500g', aisle: 'seafood', checked: true, recipeOrigin: 'Canh Chua Cá Lóc', estimatedPriceVnd: 60000 },
    { id: 'shop-4', name: 'Dọc mùng (bạc hà)', quantity: '1 bó', aisle: 'vegetable', checked: false, recipeOrigin: 'Canh Chua Cá Lóc', estimatedPriceVnd: 10000 },
    { id: 'shop-5', name: 'Rau muống non', quantity: '1 bó', aisle: 'vegetable', checked: false, recipeOrigin: 'Rau Muống Xào Tỏi', estimatedPriceVnd: 12000 },
    { id: 'shop-6', name: 'Tỏi cô đơn & ớt hiểm', quantity: '1 phần', aisle: 'spice', checked: true, recipeOrigin: 'Gia vị cơ bản', estimatedPriceVnd: 10000 },
  ];
}

export function saveShoppingList(items: ShoppingItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SHOPPING_LIST, JSON.stringify(items));
  } catch (e) {
    console.warn('Failed saving shopping list', e);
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

export const INITIAL_SYSTEM_USERS: SystemUserAccount[] = [
  {
    id: 'user-superadmin',
    name: 'Quản Trị Viên Tối Cao (Super Admin)',
    email: 'admin@bepviet.vn',
    role: 'super_admin', // Quyền tối cao: Có toàn quyền + xem và quản lý tab Phân Quyền
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80',
    joinedDate: '01/01/2026',
    status: 'active',
    dishesCooked: 52,
    xpPoints: 4850,
    phone: '0901 888 999',
    assignedBy: 'System Root',
  },
  {
    id: 'user-mod',
    name: 'Bếp Trưởng Kiểm Duyệt (Admin Nhỏ)',
    email: 'mod@bepviet.vn',
    role: 'admin', // Admin nhỏ: Chỉ được quản lý công thức & duyệt ảnh, KHÔNG thấy tab Phân quyền
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=120&q=80',
    joinedDate: '15/01/2026',
    status: 'active',
    dishesCooked: 38,
    xpPoints: 3120,
    phone: '0903 555 777',
    assignedBy: 'admin@bepviet.vn',
  },
  {
    id: 'user_default',
    name: 'Đầu Bếp Gia Đình',
    email: 'roghe2021@gmail.com',
    role: 'super_admin', // Default active user set to super_admin so user can test all features right away
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80',
    joinedDate: '10/02/2026',
    status: 'active',
    dishesCooked: 22,
    xpPoints: 1820,
    phone: '0912 345 678',
    assignedBy: 'admin@bepviet.vn',
  },
  {
    id: 'user-chef',
    name: 'Bếp Trưởng Gia Đình',
    email: 'chef@bepviet.vn',
    role: 'user', // Người dùng tiêu chuẩn
    avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=120&q=80',
    joinedDate: '18/02/2026',
    status: 'active',
    dishesCooked: 14,
    xpPoints: 950,
    phone: '0988 123 456',
    assignedBy: 'admin@bepviet.vn',
  },
  {
    id: 'user-mai',
    name: 'Cô Mai Hà Nội',
    email: 'mai.cuisine@gmail.com',
    role: 'user',
    avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=120&q=80',
    joinedDate: '25/02/2026',
    status: 'active',
    dishesCooked: 29,
    xpPoints: 2450,
    phone: '0934 666 888',
    assignedBy: 'admin@bepviet.vn',
  },
  {
    id: 'user-hoanganh',
    name: 'Bếp Nhà Hoàng Anh',
    email: 'hoanganh@bepviet.vn',
    role: 'admin', // Admin nhỏ thứ 2
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=120&q=80',
    joinedDate: '01/03/2026',
    status: 'active',
    dishesCooked: 31,
    xpPoints: 2680,
    phone: '0977 444 222',
    assignedBy: 'admin@bepviet.vn',
  },
  {
    id: 'user-minhkwan',
    name: 'Minh Kwan Masterchef',
    email: 'minhkwan@bepviet.vn',
    role: 'user',
    avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=120&q=80',
    joinedDate: '15/03/2026',
    status: 'active',
    dishesCooked: 19,
    xpPoints: 1530,
    phone: '0918 999 111',
    assignedBy: 'admin@bepviet.vn',
  },
];

export function loadSystemUsers(): SystemUserAccount[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SYSTEM_USERS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (e) {
    console.warn('Failed reading system users from storage', e);
  }
  return INITIAL_SYSTEM_USERS;
}

export function saveSystemUsers(users: SystemUserAccount[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SYSTEM_USERS, JSON.stringify(users));
  } catch (e) {
    console.warn('Failed saving system users', e);
  }
}

