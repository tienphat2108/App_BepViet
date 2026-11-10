import React, { useState, useMemo } from 'react';
import { 
  BookMarked, 
  Lock, 
  Globe, 
  Plus, 
  Trash2, 
  Clock, 
  Flame, 
  ChefHat, 
  Heart, 
  Download, 
  Check, 
  Search, 
  Eye, 
  ShieldCheck,
  Sparkles,
  Layers,
  ArrowRight
} from 'lucide-react';
import { Recipe, Language, User } from '../types';
import { RecipeCard } from './RecipeCard';

interface MyCookbookViewProps {
  user: User;
  customRecipes: Recipe[];
  allRecipes: Recipe[];
  downloadedRecipeIds: string[];
  onTogglePrivacy: (recipeId: string) => void;
  onDeleteRecipe: (recipeId: string) => void;
  onOpenCreateRecipe: () => void;
  onSelectRecipe: (recipe: Recipe) => void;
  onStartCooking: (recipe: Recipe) => void;
  onToggleFavorite: (recipeId: string) => void;
  onToggleDownloadOffline: (recipe: Recipe) => void;
  language: Language;
}

export const MyCookbookView: React.FC<MyCookbookViewProps> = ({
  user,
  customRecipes,
  allRecipes,
  downloadedRecipeIds,
  onTogglePrivacy,
  onDeleteRecipe,
  onOpenCreateRecipe,
  onSelectRecipe,
  onStartCooking,
  onToggleFavorite,
  onToggleDownloadOffline,
  language,
}) => {
  const isEn = language === 'en';

  const [activeCookbookFilter, setActiveCookbookFilter] = useState<'all' | 'private' | 'public' | 'favorites' | 'offline'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // User's own recipes
  const myCreatedRecipes = useMemo(() => {
    return customRecipes;
  }, [customRecipes]);

  // Favorite recipes
  const favoriteRecipes = useMemo(() => {
    return allRecipes.filter((r) => user.favoriteRecipeIds.includes(r.id));
  }, [allRecipes, user.favoriteRecipeIds]);

  // Offline downloaded recipes
  const offlineRecipes = useMemo(() => {
    return allRecipes.filter((r) => downloadedRecipeIds.includes(r.id));
  }, [allRecipes, downloadedRecipeIds]);

  // Counts
  const privateCount = myCreatedRecipes.filter((r) => r.isPrivate).length;
  const publicCount = myCreatedRecipes.filter((r) => !r.isPrivate).length;

  // Filtered list based on active sub-tab
  const displayedRecipes = useMemo(() => {
    let list: Recipe[] = [];

    if (activeCookbookFilter === 'all') {
      list = myCreatedRecipes;
    } else if (activeCookbookFilter === 'private') {
      list = myCreatedRecipes.filter((r) => r.isPrivate);
    } else if (activeCookbookFilter === 'public') {
      list = myCreatedRecipes.filter((r) => !r.isPrivate);
    } else if (activeCookbookFilter === 'favorites') {
      list = favoriteRecipes;
    } else if (activeCookbookFilter === 'offline') {
      list = offlineRecipes;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter((r) =>
        r.title.toLowerCase().includes(q) ||
        (r.titleEn && r.titleEn.toLowerCase().includes(q)) ||
        r.ingredients.some((i) => i.name.toLowerCase().includes(q))
      );
    }

    return list;
  }, [activeCookbookFilter, myCreatedRecipes, favoriteRecipes, offlineRecipes, searchQuery]);

  const handleToggle = (recipe: Recipe) => {
    onTogglePrivacy(recipe.id);
    const willBePrivate = !recipe.isPrivate;
    setActionNotice(
      willBePrivate
        ? `Công thức "${recipe.title}" đã được chuyển sang chế độ Riêng tư (chỉ mình bạn có thể thấy).`
        : `Công thức "${recipe.title}" đã được chuyển sang chế độ Công khai (chia sẻ cùng cộng đồng Bếp Việt).`
    );
    setTimeout(() => setActionNotice(null), 3500);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto animate-in fade-in duration-300">
      {/* Top Banner: My Personal Cookbook */}
      <div className="bg-gradient-to-r from-stone-900 via-stone-850 to-amber-950 rounded-3xl p-6 sm:p-8 text-white shadow-xl border border-stone-800 relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0 shadow-inner">
              <BookMarked className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500 text-stone-950 text-[10px] font-black uppercase tracking-wider">
                  {isEn ? 'Personal Recipe Box' : 'Sổ Tay Bếp Cá Nhân'}
                </span>
                <span className="text-xs text-stone-300">
                  {isEn ? 'Author' : 'Đầu Bếp'}: <strong className="text-white">{user.name}</strong>
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                {isEn ? 'My Private & Public Recipes' : 'Kho Bí Quyết Nấu Ăn Của Tôi'}
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-stone-300 max-w-2xl leading-relaxed">
                {isEn
                  ? 'Keep personal cooking formulas, secret family recipes, and decide whether to publish them to the community or keep them strictly private.'
                  : 'Nơi lưu giữ công thức nấu ăn của riêng bạn. Bạn có thể chọn giữ riêng tư cho bản thân hoặc công khai để chia sẻ cho mọi người cùng học hỏi.'}
              </p>
            </div>
          </div>

          <button
            onClick={onOpenCreateRecipe}
            className="px-5 py-3 bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold rounded-2xl text-xs sm:text-sm shadow-md transition-all flex items-center gap-2 shrink-0 self-start md:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? 'Write New Recipe' : 'Thêm Công Thức Mới'}</span>
          </button>
        </div>

        {/* Stats Row */}
        <div className="mt-6 pt-6 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="p-3 bg-white/5 rounded-2xl border border-white/10">
            <span className="text-[11px] font-bold text-stone-400 block uppercase tracking-wider">
              {isEn ? 'Total Personal' : 'Tổng Công Thức Của Tôi'}
            </span>
            <span className="text-xl sm:text-2xl font-black text-amber-400 mt-1 block tabular-nums">
              {myCreatedRecipes.length}
            </span>
          </div>

          <div className="p-3 bg-white/5 rounded-2xl border border-white/10">
            <span className="text-[11px] font-bold text-stone-400 block uppercase tracking-wider">
              {isEn ? 'Private Recipes' : 'Món Riêng Tư (Chỉ Tôi)'}
            </span>
            <span className="text-xl sm:text-2xl font-black text-rose-400 mt-1 block tabular-nums">
              {privateCount}
            </span>
          </div>

          <div className="p-3 bg-white/5 rounded-2xl border border-white/10">
            <span className="text-[11px] font-bold text-stone-400 block uppercase tracking-wider">
              {isEn ? 'Public Recipes' : 'Món Đã Công Khai'}
            </span>
            <span className="text-xl sm:text-2xl font-black text-emerald-400 mt-1 block tabular-nums">
              {publicCount}
            </span>
          </div>

          <div className="p-3 bg-white/5 rounded-2xl border border-white/10">
            <span className="text-[11px] font-bold text-stone-400 block uppercase tracking-wider">
              {isEn ? 'Saved Favorites' : 'Món Yêu Thích Đã Lưu'}
            </span>
            <span className="text-xl sm:text-2xl font-black text-sky-400 mt-1 block tabular-nums">
              {favoriteRecipes.length}
            </span>
          </div>
        </div>
      </div>

      {/* Action Notification Banner */}
      {actionNotice && (
        <div className="p-4 bg-emerald-600 text-white rounded-2xl shadow-md text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <Check className="w-5 h-5 shrink-0" />
            <span>{actionNotice}</span>
          </div>
          <button
            onClick={() => setActionNotice(null)}
            className="p-1 hover:bg-white/20 rounded-lg text-xs"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Filter Tabs & Search Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800">
        <div className="flex items-center gap-2 overflow-x-auto custom-scrollbar pb-1">
          <button
            onClick={() => setActiveCookbookFilter('all')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
              activeCookbookFilter === 'all'
                ? 'bg-stone-900 dark:bg-white text-white dark:text-stone-900 shadow-sm'
                : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
            }`}
          >
            {isEn ? 'All My Recipes' : 'Tất Cả Công Thức'} ({myCreatedRecipes.length})
          </button>

          <button
            onClick={() => setActiveCookbookFilter('private')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
              activeCookbookFilter === 'private'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>{isEn ? 'Private (Only Me)' : 'Riêng Tư (Chỉ Tôi)'}</span>
            <span className="text-[11px] opacity-90">({privateCount})</span>
          </button>

          <button
            onClick={() => setActiveCookbookFilter('public')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
              activeCookbookFilter === 'public'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{isEn ? 'Public (Community)' : 'Công Khai (Cộng Đồng)'}</span>
            <span className="text-[11px] opacity-90">({publicCount})</span>
          </button>

          <button
            onClick={() => setActiveCookbookFilter('favorites')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
              activeCookbookFilter === 'favorites'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
            }`}
          >
            <Heart className="w-3.5 h-3.5" />
            <span>{isEn ? 'Favorites' : 'Yêu Thích'}</span>
            <span className="text-[11px] opacity-90">({favoriteRecipes.length})</span>
          </button>

          <button
            onClick={() => setActiveCookbookFilter('offline')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
              activeCookbookFilter === 'offline'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isEn ? 'Offline Saved' : 'Đã Tải Ngoại Tuyến'}</span>
            <span className="text-[11px] opacity-90">({offlineRecipes.length})</span>
          </button>
        </div>

        {/* Local Search Input */}
        <div className="relative w-full sm:w-64 shrink-0">
          <Search className="absolute left-3.5 top-2.5 w-4 h-4 text-stone-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isEn ? 'Search my cookbook...' : 'Tìm trong sổ tay...'}
            className="w-full pl-9 pr-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
          />
        </div>
      </div>

      {/* Recipes Display Area */}
      {displayedRecipes.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800">
          <BookMarked className="w-12 h-12 text-stone-300 dark:text-stone-700 mx-auto mb-3" />
          <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">
            {activeCookbookFilter === 'private'
              ? 'Chưa có công thức riêng tư nào'
              : activeCookbookFilter === 'public'
              ? 'Chưa có công thức công khai nào'
              : 'Sổ tay hiện chưa có công thức nào phù hợp'}
          </h3>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 max-w-md mx-auto leading-relaxed">
            {activeCookbookFilter === 'private'
              ? 'Khi bạn muốn ghi lại bí quyết gia truyền chỉ lưu cho riêng bản thân, hãy tạo công thức và chọn quyền riêng tư.'
              : 'Hãy nhấn nút dưới đây để tạo và lưu công thức đầu tiên vào sổ tay của bạn!'}
          </p>

          <button
            onClick={onOpenCreateRecipe}
            className="mt-5 px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold rounded-xl text-xs inline-flex items-center gap-2 shadow-sm transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm Công Thức Vào Sổ Tay</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {displayedRecipes.map((recipe) => {
            const isMyOwn = myCreatedRecipes.some((r) => r.id === recipe.id);
            const isPrivate = Boolean(recipe.isPrivate);
            const isDownloaded = downloadedRecipeIds.includes(recipe.id);
            const isFav = user.favoriteRecipeIds.includes(recipe.id);

            return (
              <div
                key={recipe.id}
                className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 overflow-hidden shadow-sm flex flex-col justify-between group hover:shadow-md transition-all"
              >
                <div>
                  {/* Recipe Image & Floating Badges */}
                  <div className="relative aspect-[16/10] bg-stone-100 dark:bg-stone-800 overflow-hidden cursor-pointer" onClick={() => onSelectRecipe(recipe)}>
                    <img loading="lazy" decoding="async"
                      src={recipe.image}
                      alt={recipe.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />

                    {/* Top Status Badges */}
                    <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap">
                      {isMyOwn && (
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-sm ${
                            isPrivate
                              ? 'bg-rose-600 text-white'
                              : 'bg-emerald-600 text-white'
                          }`}
                        >
                          {isPrivate ? <Lock className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                          <span>{isPrivate ? 'Riêng Tư (Chỉ Tôi)' : 'Công Khai'}</span>
                        </span>
                      )}

                      <span className="px-2 py-0.5 rounded-md bg-stone-900/80 text-amber-300 text-[10px] font-bold backdrop-blur-sm">
                        {recipe.country || 'Việt Nam'}
                      </span>
                    </div>

                    {/* Top Right Actions */}
                    <div className="absolute top-3 right-3 flex items-center gap-1.5">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(recipe.id);
                        }}
                        className={`p-2 rounded-full backdrop-blur-md transition-colors ${
                          isFav ? 'bg-rose-500 text-white shadow-sm' : 'bg-black/40 hover:bg-black/60 text-white'
                        }`}
                        title={isFav ? 'Bỏ thích' : 'Yêu thích'}
                      >
                        <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                      </button>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleDownloadOffline(recipe);
                        }}
                        className={`p-2 rounded-full backdrop-blur-md transition-colors ${
                          isDownloaded ? 'bg-emerald-600 text-white shadow-sm' : 'bg-black/40 hover:bg-black/60 text-white'
                        }`}
                        title={isDownloaded ? 'Đã lưu ngoại tuyến' : 'Tải xuống ngoại tuyến'}
                      >
                        {isDownloaded ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    {/* Bottom Metadata */}
                    <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-white text-xs backdrop-blur-md bg-black/50 p-1.5 px-3 rounded-xl">
                      <div className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-amber-400" />
                        <span>{recipe.prepTimeMinutes + recipe.cookTimeMinutes} phút</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Flame className="w-3.5 h-3.5 text-orange-400" />
                        <span>{recipe.calories} kcal</span>
                      </div>
                    </div>
                  </div>

                  {/* Recipe Body Info */}
                  <div className="p-5 space-y-3">
                    <h3
                      onClick={() => onSelectRecipe(recipe)}
                      className="text-base font-bold text-stone-900 dark:text-stone-100 hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer line-clamp-1"
                    >
                      {isEn && recipe.titleEn ? recipe.titleEn : recipe.title}
                    </h3>

                    <p className="text-xs text-stone-600 dark:text-stone-400 line-clamp-2 leading-relaxed">
                      {isEn && recipe.descriptionEn ? recipe.descriptionEn : recipe.description}
                    </p>

                    {/* Ingredients summary count */}
                    <div className="text-xs text-stone-500 pt-1 flex items-center justify-between border-t border-stone-100 dark:border-stone-800">
                      <span>{recipe.ingredients.length} nguyên liệu</span>
                      <span>{recipe.steps.length} bước thực hiện</span>
                    </div>
                  </div>
                </div>

                {/* Bottom Actions Toolbar */}
                <div className="p-5 pt-0 space-y-2">
                  {/* Privacy Toggle Button for User's Own Recipe */}
                  {isMyOwn && (
                    <button
                      onClick={() => handleToggle(recipe)}
                      className={`w-full py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 border ${
                        isPrivate
                          ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900 hover:bg-rose-100'
                          : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900 hover:bg-emerald-100'
                      }`}
                      title={isPrivate ? 'Nhấn để chuyển sang Công Khai' : 'Nhấn để chuyển sang Riêng Tư'}
                    >
                      {isPrivate ? (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>Riêng Tư: Nhấn Để Đăng Công Khai</span>
                        </>
                      ) : (
                        <>
                          <Globe className="w-3.5 h-3.5" />
                          <span>Công Khai: Nhấn Để Chuyển Riêng Tư</span>
                        </>
                      )}
                    </button>
                  )}

                  {/* Primary Action Buttons */}
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onStartCooking(recipe)}
                      className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-600 text-stone-950 rounded-xl text-xs font-bold shadow-xs transition-colors flex items-center justify-center gap-1.5"
                    >
                      <ChefHat className="w-3.5 h-3.5" />
                      <span>Bắt Đầu Nấu</span>
                    </button>

                    <button
                      onClick={() => onSelectRecipe(recipe)}
                      className="py-2.5 px-3 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1"
                      title="Xem chi tiết"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>

                    {isMyOwn && (
                      <button
                        onClick={() => {
                          if (confirm(`Bạn có chắc muốn xóa công thức "${recipe.title}" khỏi sổ tay cá nhân?`)) {
                            onDeleteRecipe(recipe.id);
                          }
                        }}
                        className="py-2.5 px-3 text-stone-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition-colors"
                        title="Xóa công thức"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
