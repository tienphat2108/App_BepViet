export type Language = 'vi' | 'en';
export type ThemeMode = 'light' | 'dark' | 'system';

export type FontScale = 'sm' | 'md' | 'lg' | 'xl';
export type ContrastMode = 'normal' | 'high';
export type PortionPreset = 'auto' | '100' | '150' | '200';
export type NotificationCategory = 'cooking' | 'community' | 'news';

export interface NotificationPreferences {
  cooking: boolean;
  community: boolean;
  news: boolean;
  water: boolean;
}

export interface QuietHours {
  enabled: boolean;
  from: string;
  to: string;
}

export interface AppPreferences {
  fontScale: FontScale;
  contrast: ContrastMode;
  reduceMotion: boolean;
  sound: boolean;
  portionPreset: PortionPreset;
  calorieWarnPercent: number;
  defaultServings: number;
  notifications: NotificationPreferences;
  quietHours: QuietHours;
}

export interface InAppNotice {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  tone: 'info' | 'success' | 'warning';
  action?: { label: string; onClick: () => void };
}

export type RecipeCategory = 'man' | 'canh' | 'xao' | 'chay' | 'sang' | 'trang_mieng';
export type MealTime = 'sang' | 'trua' | 'toi' | 'all';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type Region = 'bac' | 'trung' | 'nam' | 'all';
export type AisleType = 'vegetable' | 'meat' | 'seafood' | 'spice' | 'pantry';

export interface Ingredient {
  name: string;
  nameEn?: string;
  amount: string;
  unit: string;
  aisle: AisleType;
}

export interface CookingStep {
  stepNumber: number;
  instruction: string;
  instructionEn: string;
  timerSeconds?: number;
  tip?: string;
  image?: string;
}

export interface RecipeComment {
  id: string;
  userName: string;
  userAvatar: string;
  content: string;
  createdAt: string;
  rating: number;
}

export type CuisineZone = 'all' | 'vietnam' | 'western' | 'asia_east' | 'asia_southeast' | 'americas' | 'south_asia';

export interface Recipe {
  id: string;
  title: string;
  titleEn: string;
  description: string;
  descriptionEn: string;
  category: RecipeCategory;
  mealTime: MealTime;
  prepTimeMinutes: number;
  cookTimeMinutes: number;
  servings: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  difficulty: Difficulty;
  region: Region;
  country?: string; // e.g. 'Việt Nam', 'Ý', 'Pháp', 'Mỹ', 'Nhật Bản', 'Hàn Quốc', 'Thái Lan', 'Ấn Độ', 'Mexico'
  countryCode?: string; // 'VN', 'IT', 'FR', 'US', 'JP', 'KR', 'TH', 'CN', 'IN', 'MX'
  cuisineZone?: CuisineZone;
  isDownloadedOffline?: boolean;
  offlineSavedAt?: string;
  image: string;
  videoPreviewUrl?: string; // short looping MP4/video guide
  ingredients: Ingredient[];
  steps: CookingStep[];
  author: {
    id?: string;
    email?: string;
    name: string;
    avatar: string;
    isVerified?: boolean;
    badgeTitle?: string;
    verification?: VerificationKind;
  };
  likesCount: number;
  isCommunityShared?: boolean;
  isPrivate?: boolean; // true = private cookbook only, false/undefined = public
  comments: RecipeComment[];
  isCustom?: boolean;
  isApproved?: boolean;
  tags: string[];
  /** Set on dishes imported automatically by the daily world-dish sync. */
  source?: {
    provider: 'themealdb';
    id: string;
    url: string;
    addedAt: string;
    catalog?: 'shared';
    nutritionReference?: string;
  };
}

/** Nhịp độ thay đổi cân nặng: 0.25 / 0.5 / 0.75 kg mỗi tuần. */
export type WeightChangePace = 'slow' | 'steady' | 'fast';

export interface MacroTargets {
  protein: number; // gram/ngày
  carbs: number;
  fat: number;
  fiber: number;
}

export interface UserHealthProfile {
  gender: 'male' | 'female';
  age: number;
  weight: number; // kg
  height: number; // cm
  activityLevel: 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
  goal: 'lose' | 'maintain' | 'gain';
  targetDailyCalories: number;
  bmi: number;
  bmr: number;
  tdee: number;
  pace?: WeightChangePace;
  targetWeight?: number; // kg
  macroTargets?: MacroTargets;
}

export type FoodCategory =
  | 'tinh-bot'
  | 'dam'
  | 'rau-cu'
  | 'trai-cay'
  | 'sua-trung'
  | 'do-uong'
  | 'an-vat'
  | 'gia-vi';

export type FoodSource = 'local' | 'openfoodfacts' | 'recipe' | 'ai';

export type MealSlot = 'sang' | 'trua' | 'toi' | 'phu';

/**
 * Món ăn thực tế. `basis = '100g'` nghĩa là dinh dưỡng tính trên 100 g/ml;
 * `basis = 'serving'` dùng cho món nấu trong app, dinh dưỡng tính trên 1 phần ăn.
 */
export interface FoodItem {
  id: string;
  name: string;
  nameEn?: string;
  brand?: string;
  category: FoodCategory;
  basis: '100g' | 'serving';
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  servingGrams: number;
  servingLabelVi: string;
  servingLabelEn?: string;
  image?: string;
  source: FoodSource;
  barcode?: string;
}

export interface FoodLogEntry {
  id: string;
  foodId: string;
  name: string;
  nameEn?: string;
  meal: MealSlot;
  amount: number;
  unit: 'g' | 'serving';
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  loggedAt: string;
  source: FoodSource;
}

export type FoodLogByDate = Record<string, FoodLogEntry[]>;

export interface ExerciseAdvice {
  dailyStepGoal: number;
  calorieBurnGoal: number;
  weeklyMinutesGoal: number;
  isLowImpact: boolean;
  workoutSummaryVi: string;
  workoutSummaryEn: string;
  weeklySchedule: {
    dayVi: string;
    dayShortVi: string;
    dayEn: string;
    activityVi: string;
    activityEn: string;
    durationVi: string;
    durationEn: string;
    type: 'cardio' | 'strength' | 'recovery';
  }[];
  lifestyleTips: {
    titleVi: string;
    titleEn: string;
    bodyVi: string;
    bodyEn: string;
  }[];
}

export interface MealCombo {
  id: string;
  titleVi: string;
  titleEn: string;
  descriptionVi: string;
  descriptionEn: string;
  totalCalories: number;
  breakfastDishId: string;
  lunchManDishId: string;
  lunchCanhDishId: string;
  lunchXaoDishId: string;
  dinnerManDishId: string;
  dinnerCanhDishId: string;
  dinnerXaoDishId: string;
  highlightVi: string;
  highlightEn: string;
}

export interface Badge {
  id: string;
  title: string;
  titleEn: string;
  description: string;
  descriptionEn: string;
  icon: string;
  unlockedAt?: string;
}

export interface Challenge {
  id: string;
  title: string;
  titleEn: string;
  description: string;
  descriptionEn: string;
  badgeId: string;
  targetCount: number;
  currentCount: number;
  rewardXP: number;
  isCompleted: boolean;
  daysRemaining: number;
}

export type UserRole = 'super_admin' | 'admin' | 'user';

export type VerificationKind = 'chef' | 'restaurant';
export type VerificationStatus = 'pending' | 'approved' | 'rejected';

export interface VerificationProfile {
  fullName: string;
  phone: string;
  birthDate: string;
  specialty?: string;
  bio?: string;
  restaurantName?: string;
  address?: string;
  openingDate?: string;
  cuisine?: string;
  description?: string;
}

export interface VerificationRecord {
  kind: VerificationKind;
  status: VerificationStatus;
  profile: VerificationProfile;
  consentAt: string;
  /** Phiên bản chính sách riêng tư tại thời điểm đồng ý. */
  policyVersion?: string;
  submittedAt: string;
  reviewedAt?: string;
  reviewNote?: string;
  /** Ngày hết hạn gói tháng (mô phỏng) do quản trị viên kích hoạt hoặc gia hạn. */
  planActiveUntil?: string;
}

export interface RestaurantPageInfo {
  name: string;
  ownerName: string;
  address?: string;
  openingDate?: string;
  cuisine?: string;
  description?: string;
}

/** Bài viết được chia sẻ lại về trang cá nhân (kiểu Facebook). */
export interface SharedPost {
  id: string;
  recipeId: string;
  sharedAt: string;
  note?: string;
}

export interface PostReport {
  id: string;
  recipeId: string;
  recipeTitle: string;
  reason: string;
  note?: string;
  reporterName: string;
  createdAt: string;
  status: 'pending' | 'reviewed';
}

export interface SystemUserAccount {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar: string;
  joinedDate: string;
  status: 'active' | 'suspended';
  dishesCooked: number;
  xpPoints: number;
  phone?: string;
  assignedBy?: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  avatar: string;
  provider: 'google' | 'facebook' | 'zalo' | 'apple' | 'guest' | 'email';
  streakDays: number;
  xpPoints: number;
  level: number;
  dishesCookedCount: number;
  favoriteRecipeIds: string[];
  likedRecipeIds?: string[];
  sharedPosts?: SharedPost[];
  avatarSeed?: string;
  createdRecipeIds: string[];
  downloadedRecipeIds?: string[];
  hiddenPostIds?: string[];
  unlockedBadgeIds: string[];
  healthProfile: UserHealthProfile;
  lastActiveDate: string;
  role?: UserRole;
  status?: 'active' | 'suspended';
  joinedDate?: string;
  bio?: string;
}

export interface ShoppingItem {
  id: string;
  name: string;
  nameEn?: string;
  quantity: string;
  aisle: AisleType;
  checked: boolean;
  recipeOrigin?: string;
  estimatedPriceVnd?: number;
}

export interface DailyMealPlan {
  date: string;
  breakfast: Recipe | null;
  lunch: {
    man: Recipe | null;
    canh: Recipe | null;
    xao: Recipe | null;
  };
  dinner: {
    man: Recipe | null;
    canh: Recipe | null;
    xao: Recipe | null;
  };
}

export interface LeaderboardUser {
  rank: number;
  name: string;
  avatar: string;
  xp: number;
  streakDays: number;
  dishesCooked: number;
  badgeTitle: string;
  isCurrentUser?: boolean;
}

export interface DishVerificationSubmission {
  id: string;
  recipeId: string;
  recipeTitle: string;
  recipeTitleEn?: string;
  photoUrl: string;
  note: string;
  submittedAt: string;
  status: 'pending' | 'approved' | 'rejected';
  score: number;
  chefFeedback: string;
  xpAwarded: number;
  userId: string;
  /** Email chủ ảnh, có từ phiên bản duyệt chờ quản trị viên; ảnh cũ có thể không có. */
  userEmail?: string;
  userName: string;
  userAvatar: string;
}

export interface ReminderSettings {
  enabled: boolean;
  breakfastTime: string;
  lunchTime: string;
  dinnerTime: string;
}

/** Bạn bè lưu cục bộ theo từng tài khoản; key là email hoặc tên của người kia. */
export interface FriendLink {
  key: string;
  name: string;
  avatar: string;
  since: string;
}

export interface FriendRequest {
  id: string;
  key: string;
  name: string;
  avatar: string;
  sentAt: string;
}

export interface FriendState {
  friends: FriendLink[];
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
}

export type FriendStatus = 'self' | 'friends' | 'outgoing' | 'incoming' | 'none';

export interface PublicPerson {
  key: string;
  name: string;
  avatar: string;
  badgeTitle?: string;
  isVerified?: boolean;
  verification?: VerificationKind;
  restaurant?: RestaurantPageInfo;
  bio?: string;
  joinedLabel?: string;
  xp?: number;
  streakDays?: number;
  dishesCooked?: number;
  role?: UserRole;
}
