export type Language = 'vi' | 'en';
export type ThemeMode = 'light' | 'dark' | 'system';

export type FontScale = 'sm' | 'md' | 'lg' | 'xl';
export type ContrastMode = 'normal' | 'high';
export type PortionPreset = 'auto' | '100' | '150' | '200';
export type NotificationCategory = 'cooking' | 'water' | 'community' | 'news';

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
  /** Chu kỳ nhắc đổi mật khẩu liên tục: chỉ chọn 1 hoặc 2 tháng. */
  passwordReminderMonths: 1 | 2;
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
  cooksnapPhotoUrl?: string;
  variationNote?: string;
  isCooksnap?: boolean;
}

export interface RecipeCollection {
  id: string;
  name: string;
  recipeIds: string[];
  createdAt: string;
}

export type CuisineZone = 'all' | 'vietnam' | 'western' | 'asia_east' | 'asia_southeast' | 'americas' | 'south_asia';
export type CommunityPostType = 'recipe' | 'announcement' | 'status';

export interface CommunityPostMeta {
  /** Cảm xúc / hoạt động bếp núc kiểu FB (vd: "😋 Đang thèm ăn") */
  feeling?: string;
  /** Địa điểm check-in quán ăn / căn bếp (vd: "Bếp nhà mình") */
  location?: string;
  /** Chủ đề ẩm thực hoặc nhãn thông báo */
  topic?: string;
  /** Mã nền màu kiểu bài đăng chữ nổi Facebook */
  bgStyle?: string;
}

export interface Recipe {
  id: string;
  /** Phân loại bài đăng: công thức nấu ăn ('recipe'), thông báo của Admin ('announcement'), hoặc bài viết kiểu FB của người dùng ('status'). */
  postType?: CommunityPostType;
  /** Thông tin bổ sung kiểu Facebook cho bài viết/thông báo cộng đồng. */
  communityMeta?: CommunityPostMeta;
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
  /** false khi mon moi tai phan tom tat tu Catalog API, chua tai du nguyen lieu va buoc nau. */
  detailLoaded?: boolean;
  /** Tu khoa nguyen lieu da chuan hoa phuc vu loc nhanh va hien thi tom tat truoc khi tai chi tiet. */
  ingredientKeys?: string[];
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
  createdAt?: string;
  isCommunityShared?: boolean;
  serverRevision?: string;
  moderationStatus?: 'pending' | 'approved' | 'rejected';
  moderationNote?: string;
  updatedAt?: string;
  isPrivate?: boolean; // true = private cookbook only, false/undefined = public
  comments: RecipeComment[];
  isCustom?: boolean;
  isApproved?: boolean;
  /** Thông tin nguồn khi người dùng lưu bản tùy chỉnh cá nhân từ công thức gốc. */
  forkedFromId?: string;
  forkedFromTitle?: string;
  customAdjustments?: string[];
  tags: string[];
  /** Set on dishes imported automatically by the daily world-dish / GitHub / live RSS recipe sync. */
  source?: {
    provider: 'themealdb' | 'github-dummyjson' | 'github-bbc' | 'github-kodeco' | 'world-rss' | 'bepviet' | 'wikibooks' | 'open-json' | 'community';
    id: string;
    url: string;
    addedAt: string;
    catalog?: 'shared' | 'catalog_api';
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
  image?: string;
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

export type UserRole = 'admin' | 'user';

export type ReactionType = 'like' | 'love' | 'haha' | 'wow' | 'sad' | 'angry' | 'star';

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
  visibility?: 'public' | 'private';
  note?: string;
}

/** Tin nhắn trực tiếp giữa hai tài khoản đã là bạn bè. */
export interface DirectMessage {
  id: string;
  senderKey: string;
  receiverKey: string;
  text: string;
  createdAt: string;
  read?: boolean;
}

/** Bản đồ hội thoại theo khóa bạn bè (friend.key -> danh sách tin nhắn). */
export type ConversationMap = Record<string, DirectMessage[]>;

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
  birthDate?: string;
  city?: string;
  bio?: string;
  assignedBy?: string;
}

export type KitchenAppliance = 'air_fryer' | 'rice_cooker' | 'single_stove' | 'no_oven';

export interface UserDietaryProfile {
  householdSize: number;
  regionPreference: Region;
  excludedAllergens: string[];
  dislikedIngredients?: string[];
  dietGoal: MealDietPreset;
  monthlyBudgetVnd: number;
  kitchenAppliances: KitchenAppliance[];
  onboardingCompleted?: boolean;
}

export interface CookingHistoryEntry {
  id: string;
  recipeId: string;
  recipeTitle: string;
  category: RecipeCategory;
  cookedAt: string;
  servings: number;
  caloriesLogged: boolean;
}

export interface SavedQuickMeal {
  id: string;
  name: string;
  meal: MealSlot;
  items: Array<{
    foodId: string;
    name: string;
    nameEn?: string;
    amount: number;
    unit: 'g' | 'serving';
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
    source: FoodSource;
  }>;
  createdAt: string;
}

export interface KitchenTimer {
  reminders?: { atSeconds: number; action: string }[];
  firedReminderMarks?: number[];
  id: string;
  label: string;
  recipeTitle?: string;
  totalSeconds: number;
  remainingSeconds: number;
  endsAt?: number;
  isRunning: boolean;
  completed?: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  avatar: string;
  provider: 'google' | 'facebook' | 'zalo' | 'x' | 'instagram' | 'apple' | 'guest' | 'email';
  streakDays: number;
  streakFreezeAvailable?: number;
  streakFreezeWeek?: string;
  streakLastDate?: string;
  xpPoints: number;
  level: number;
  dishesCookedCount: number;
  shoppingTripsCompleted?: number;
  favoriteRecipeIds: string[];
  likedRecipeIds?: string[];
  postReactions?: Record<string, ReactionType>;
  sharedPosts?: SharedPost[];
  avatarSeed?: string;
  createdRecipeIds: string[];
  downloadedRecipeIds?: string[];
  hiddenPostIds?: string[];
  unlockedBadgeIds: string[];
  claimedChallengeIds?: string[];
  claimedChallengeWeek?: string;
  recipeCollections?: RecipeCollection[];
  recipeNotes?: Record<string, string>;
  cookingHistory?: CookingHistoryEntry[];
  pantryCookingDays?: string[];
  cookingDays?: string[];
  dietaryProfile?: UserDietaryProfile;
  healthProfile: UserHealthProfile;
  lastActiveDate: string;
  role?: UserRole;
  status?: 'active' | 'suspended';
  joinedDate?: string;
  phone?: string;
  birthDate?: string;
  city?: string;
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
  actualPriceVnd?: number;
}

export type PantryZone = 'fridge' | 'freezer' | 'pantry';

export interface PantryItem {
  id: string;
  name: string;
  nameEn?: string;
  quantity: string;
  aisle: AisleType;
  zone: PantryZone;
  /** Ngày hết hạn tùy chọn theo định dạng YYYY-MM-DD. */
  expiresAt?: string;
  addedAt: string;
  /** Đánh dấu đồ ăn nấu dư (leftover) để ưu tiên ăn trước khi hỏng. */
  isLeftover?: boolean;
  leftoverServings?: number;
}

export type PantryExpiryState = 'none' | 'fresh' | 'soon' | 'expired';

export interface RecipeIngredientMatch {
  ingredient: Ingredient;
  status: 'pantry' | 'staple' | 'missing';
  matchedPantryItem?: PantryItem;
  isExpiring?: boolean;
}

export interface RecipePantryMatch {
  totalCount: number;
  matchedCount: number;
  pantryMatchedCount: number;
  stapleCount: number;
  matchPercent: number;
  usesExpiringItems: boolean;
  expiringItemNames: string[];
  missingIngredients: Ingredient[];
  matchedPantryItemIds: string[];
  ingredientStatuses: RecipeIngredientMatch[];
}

export type MealCuisinePreference = 'vietnam' | 'all';

export type MealDietPreset = 'balanced' | 'eat_clean' | 'low_carb' | 'vegetarian' | 'kids' | 'budget';

export type MealSlotKey =
  | 'breakfast'
  | 'lunch.man'
  | 'lunch.canh'
  | 'lunch.xao'
  | 'dinner.man'
  | 'dinner.canh'
  | 'dinner.xao';

export type WeekdayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export type MealSlotStatus = 'normal' | 'skip' | 'leftover';

export interface DailyMealPlan {
  date: string;
  cuisine?: MealCuisinePreference;
  diet?: MealDietPreset;
  householdSize?: number;
  dailyBudgetVnd?: number;
  pinnedSlots?: MealSlotKey[];
  slotStates?: Partial<Record<MealSlotKey, MealSlotStatus>>;
  plannerVersion?: number;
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

export interface WeeklyMealPlan {
  weekStartDate: string;
  cuisine: MealCuisinePreference;
  diet: MealDietPreset;
  plannerVersion: number;
  days: Record<WeekdayKey, DailyMealPlan>;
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

export interface SharedRecipeCard {
  recipeId: string;
  title: string;
  titleEn?: string;
  image?: string;
  calories: number;
  cookTimeMinutes?: number;
}

export interface GroupChatMessage {
  id: string;
  senderKey: string;
  senderName: string;
  text: string;
  createdAt: string;
  sharedRecipe?: SharedRecipeCard;
}

export interface ChatGroupMember {
  key: string;
  name: string;
  avatar?: string;
}

export interface ChatGroup {
  id: string;
  name: string;
  createdAt: string;
  members: ChatGroupMember[];
  messages: GroupChatMessage[];
}
