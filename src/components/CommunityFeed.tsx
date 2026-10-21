import React from 'react';
import { 
  Users, 
  Plus, 
  MessageCircle, 
  Heart, 
  ChefHat, 
  Sparkles,
  Share2
} from 'lucide-react';
import { Recipe, Language, User } from '../types';
import { RecipeCard } from './RecipeCard';
import { getTranslation } from '../utils/i18n';

interface CommunityFeedProps {
  recipes: Recipe[];
  user: User;
  onOpenCreateRecipe: () => void;
  onSelectRecipe: (recipe: Recipe) => void;
  onStartCooking: (recipe: Recipe) => void;
  onToggleFavorite: (recipeId: string) => void;
  language: Language;
}

export const CommunityFeed: React.FC<CommunityFeedProps> = ({
  recipes,
  user,
  onOpenCreateRecipe,
  onSelectRecipe,
  onStartCooking,
  onToggleFavorite,
  language,
}) => {
  const t = getTranslation(language);
  const isEn = language === 'en';

  const communityRecipes = recipes.filter((r) => (r.isCommunityShared || r.isCustom) && !r.isPrivate);

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Community Banner */}
      <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-6 sm:p-8 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="max-w-xl">
          <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-bold text-xs uppercase tracking-wider mb-2">
            <Users className="w-4 h-4" />
            <span>Mạng Lưới Người Yêu Bếp Việt</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-stone-900 dark:text-stone-100 tracking-tight">
            {t.communityTitle}
          </h2>
          <p className="mt-2 text-stone-600 dark:text-stone-300 text-xs sm:text-sm leading-relaxed">
            {t.communitySubtitle}. Đăng bài chia sẻ món ngon của chính bạn hoặc khám phá bí quyết từ các đầu bếp gia đình trên cả nước!
          </p>
        </div>

        <button
          onClick={onOpenCreateRecipe}
          className="px-5 py-3 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md transition-all flex items-center gap-2 shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{t.createRecipeBtn}</span>
        </button>
      </div>

      {/* Community Recipe Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {communityRecipes.map((recipe) => (
          <RecipeCard
            key={recipe.id}
            recipe={recipe}
            isFavorite={user.favoriteRecipeIds.includes(recipe.id)}
            onToggleFavorite={onToggleFavorite}
            onSelectRecipe={onSelectRecipe}
            onStartCooking={onStartCooking}
            language={language}
          />
        ))}
      </div>
    </div>
  );
};
