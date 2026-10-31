export type Language = 'vi' | 'en';
export type ThemeMode = 'light' | 'dark' | 'system';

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
    name: string;
    avatar: string;
    isVerified?: boolean;
    badgeTitle?: string;
  };
  likesCount: number;
  isCommunityShared?: boolean;
  isPrivate?: boolean; // true = private cookbook only, false/undefined = public
  comments: RecipeComment[];
  isCustom?: boolean;
  isApproved?: boolean;
  tags: string[];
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
}

export interface WeightLossExerciseAdvice {
  dailyStepGoal: number;
  calorieBurnGoal: number;
  workoutSummaryVi: string;
  workoutSummaryEn: string;
  weeklySchedule: {
    dayVi: string;
    dayEn: string;
    activityVi: string;
    activityEn: string;
    duration: string;
    type: 'cardio' | 'strength' | 'recovery';
  }[];
  lifestyleTipsVi: string[];
  lifestyleTipsEn: string[];
}

export interface WeightLossMealCombo {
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
  provider: 'google' | 'facebook' | 'zalo' | 'apple' | 'guest';
  streakDays: number;
  xpPoints: number;
  level: number;
  dishesCookedCount: number;
  favoriteRecipeIds: string[];
  createdRecipeIds: string[];
  downloadedRecipeIds?: string[];
  unlockedBadgeIds: string[];
  healthProfile: UserHealthProfile;
  lastActiveDate: string;
  role?: UserRole;
  status?: 'active' | 'suspended';
  joinedDate?: string;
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
  userName: string;
  userAvatar: string;
}

export interface ReminderSettings {
  enabled: boolean;
  breakfastTime: string;
  lunchTime: string;
  dinnerTime: string;
}
