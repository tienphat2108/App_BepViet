import { timeLabel } from '../utils/mealDbReview';
import { getFallbackDishImage, handleRecipeImageError, resolveLocalImage } from '../assets/images';
import React, { useState, useMemo } from 'react';
import { 
  Lock, 
  Globe, 
  Plus, 
  Search, 
  Heart, 
  Download, 
  Trash2, 
  Check, 
  X,
  Pencil
} from 'lucide-react';
import { Recipe, RecipeCategory, RecipeCollection, Language, User } from '../types';
import { useModalA11y } from '../hooks/useModalA11y';
import { ADMIN_AUTHOR_NAME } from '../utils/recipeOwnership';
import { normalizeIngredientName } from '../utils/shopping';
import { countAvailableRecipes, SUGGESTED_COLLECTION_NAMES } from '../utils/collections';

interface MyRecipeVaultProps {
  user: User;
  isAdmin?: boolean;
  customRecipes: Recipe[];
  allRecipes: Recipe[];
  downloadedRecipeIds: string[];
  favoriteRecipeIds: string[];
  collections?: RecipeCollection[];
  onCreateCollection?: (name: string, initialRecipeId?: string) => void;
  onDeleteCollection?: (collectionId: string) => void;
  onToggleRecipeInCollection?: (collectionId: string, recipeId: string) => void;
  onOpenCreateRecipe: () => void;
  onEditRecipe?: (recipe: Recipe) => void;
  onTogglePrivacy: (recipeId: string) => Promise<boolean>;
  onDeleteRecipe: (recipeId: string) => void;
  onToggleFavorite: (recipeId: string) => void;
  onToggleDownload: (recipeId: string) => void;
  onSelectRecipe: (recipe: Recipe) => void;
  onStartCooking: (recipe: Recipe) => void;
  language: Language;
}

type VaultFilterTab = 'all' | 'private' | 'public' | 'favorites' | 'notes' | 'collections' | 'offline';

export const MyRecipeVault: React.FC<MyRecipeVaultProps> = ({
  user,
  isAdmin = false,
  customRecipes,
  allRecipes,
  downloadedRecipeIds,
  favoriteRecipeIds,
  collections = [],
  onCreateCollection,
  onDeleteCollection,
  onToggleRecipeInCollection,
  onOpenCreateRecipe,
  onEditRecipe,
  onTogglePrivacy,
  onDeleteRecipe,
  onToggleFavorite,
  onToggleDownload,
  onSelectRecipe,
  onStartCooking,
  language,
}) => {
  const isEn = language === 'en';

  const [activeTab, setActiveTab] = useState<VaultFilterTab>('all');
  // Quản trị viên không có món Riêng tư: bỏ ngăn này khỏi bộ lọc.
  const effectiveTab: VaultFilterTab = activeTab;
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>('all');
  const [newCollectionName, setNewCollectionName] = useState('');
  const [recipeToDelete, setRecipeToDelete] = useState<Recipe | null>(null);
  const [privacyToast, setPrivacyToast] = useState<string | null>(null);
  const [togglingPrivacyId, setTogglingPrivacyId] = useState<string | null>(null);

  useModalA11y(!!recipeToDelete, () => setRecipeToDelete(null));

  // Trigger feedback toast
  const notifyPrivacyChange = (title: string, willBePrivate: boolean) => {
    const msg = willBePrivate
      ? (isEn ? `"${title}" is now Private (Only you can view)` : `"${title}" đã chuyển sang Riêng tư (Chỉ mình bạn xem)`)
      : !isAdmin
        ? (isEn ? `"${title}" set to Public and submitted for admin review` : `"${title}" đã gửi chờ Admin duyệt hiển thị công khai`)
        : (isEn ? `"${title}" is now Public (Shared to community)` : `"${title}" đã chuyển sang Công khai (Cộng đồng có thể tìm thấy)`);
    setPrivacyToast(msg);
    setTimeout(() => {
      setPrivacyToast(null);
    }, 3500);
  };

  // Derive counts
  const privateCount = customRecipes.filter((r) => r.isPrivate).length;
  const publicCount = customRecipes.filter((r) => !r.isPrivate).length;
  const favoriteRecipes = allRecipes.filter((r) => favoriteRecipeIds.includes(r.id));
  const notedRecipes = useMemo(
    () => allRecipes.filter((r) => Boolean(user.recipeNotes?.[r.id]?.trim())),
    [allRecipes, user.recipeNotes],
  );
  const offlineRecipes = allRecipes.filter((r) => downloadedRecipeIds.includes(r.id));
  const availableIds = useMemo(() => new Set(allRecipes.map(r => r.id)), [allRecipes]);
  const collectionRecipeIds = useMemo(() => {
    if (selectedCollectionId === 'all') {
      return new Set(collections.flatMap((c) => c.recipeIds));
    }
    const found = collections.find((c) => c.id === selectedCollectionId);
    return new Set(found ? found.recipeIds : []);
  }, [collections, selectedCollectionId]);
  const collectionRecipes = useMemo(
    () => allRecipes.filter((r) => collectionRecipeIds.has(r.id)),
    [allRecipes, collectionRecipeIds]
  );

  // Determine current list to display based on active tab
  const baseList = useMemo(() => {
    switch (effectiveTab) {
      case 'private':
        return customRecipes.filter((r) => r.isPrivate);
      case 'public':
        return customRecipes.filter((r) => !r.isPrivate);
      case 'favorites':
        return favoriteRecipes;
      case 'notes':
        return notedRecipes;
      case 'collections':
        return collectionRecipes;
      case 'offline':
        return offlineRecipes;
      case 'all':
      default:
        return customRecipes;
    }
  }, [effectiveTab, customRecipes, favoriteRecipes, notedRecipes, collectionRecipes, offlineRecipes]);

  // Apply search term and category filters
  const filteredList = useMemo(() => {
    return baseList.filter((r) => {
      // Search text match (không phân biệt dấu tiếng Việt)
      if (searchTerm.trim()) {
        const query = normalizeIngredientName(searchTerm);
        const matchTitle =
          normalizeIngredientName(r.title || '').includes(query) ||
          normalizeIngredientName(r.titleEn || '').includes(query);
        const matchDesc = normalizeIngredientName(r.description || '').includes(query);
        const matchIng = r.ingredients.some((i) => normalizeIngredientName(i.name).includes(query));
        const matchTag = (r.tags || []).some((t) => normalizeIngredientName(t).includes(query));
        if (!matchTitle && !matchDesc && !matchIng && !matchTag) return false;
      }

      // Category match
      if (selectedCategory !== 'all') {
        if (selectedCategory === 'chay_dessert') {
          if (r.category !== 'chay' && r.category !== 'trang_mieng') return false;
        } else if (r.category !== selectedCategory) {
          return false;
        }
      }

      return true;
    });
  }, [baseList, searchTerm, selectedCategory]);

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {privacyToast && (
        <div className="fixed bottom-24 right-4 left-4 sm:left-auto sm:right-6 lg:bottom-6 z-50 bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 px-4 py-3 rounded-2xl shadow-xl border border-stone-700 dark:border-stone-200 flex items-center gap-3">
          <Check className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="text-xs font-semibold">{privacyToast}</span>
        </div>
      )}

      {/* Hero Banner for Personal Recipe Vault */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-amber-700 via-stone-800 to-stone-900 text-white shadow-xl p-6 sm:p-8">
        <div className="absolute right-0 bottom-0 translate-x-10 translate-y-10 w-72 h-72 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 mb-3">
              <span className="px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[11px] font-bold uppercase tracking-wider backdrop-blur-md">
                {isEn ? 'Personal Cookbook' : 'Sổ Tay Công Thức Cá Nhân'}
              </span>
              <span className="text-xs text-stone-300">
                {user.name}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-heading font-semibold tracking-tight leading-tight">
              {isEn ? 'My Recipes & Culinary Vault' : 'Nơi Lưu Giữ Công Thức Của Bạn'}
            </h1>

            <p className="mt-2 text-stone-300 text-xs sm:text-sm leading-relaxed max-w-xl">
              {isEn ? 'New recipes are private by default. Choose Public to share.' : 'Công thức mới mặc định là riêng tư. Chọn Công khai nếu bạn muốn chia sẻ.'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <button
              onClick={onOpenCreateRecipe}
              className="px-5 py-3 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white rounded-2xl text-xs sm:text-sm font-bold shadow-lg shadow-amber-500/25 transition-[color,background-color,border-color,box-shadow,transform] flex items-center justify-center gap-2 active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>{isEn ? 'Create New Recipe' : 'Thêm Công Thức Mới'}</span>
            </button>
          </div>
        </div>

        {/* Quick Stats Strip */}
        <div className="mt-6 pt-6 border-t border-white/10 grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="bg-white/5 backdrop-blur-sm rounded-xl p-3 border border-white/10">
            <span className="text-[11px] text-stone-400 block font-medium">
              {isEn ? 'Created Recipes' : 'Món Tự Nấu'}
            </span>
            <span className="text-xl font-black text-amber-400 mt-0.5 block">
              {customRecipes.length}
            </span>
          </div>

          <div className="bg-white/5 backdrop-blur-sm rounded-xl p-3 border border-white/10">
            <span className="text-[11px] text-stone-400 block font-medium">
              {isEn ? 'Private (Only Me)' : 'Riêng Tư'}
            </span>
            <span className="text-xl font-black text-white mt-0.5 block">
              {privateCount}
            </span>
          </div>

          <div className="bg-white/5 backdrop-blur-sm rounded-xl p-3 border border-white/10">
            <span className="text-[11px] text-stone-400 block font-medium">
              {isEn ? 'Public' : 'Công Khai'}
            </span>
            <span className="text-xl font-black text-emerald-400 mt-0.5 block">
              {publicCount}
            </span>
          </div>

          <div className="bg-white/5 backdrop-blur-sm rounded-xl p-3 border border-white/10">
            <span className="text-[11px] text-stone-400 block font-medium">
              {isEn ? 'Favorites' : 'Yêu Thích'}
            </span>
            <span className="text-xl font-black text-rose-400 mt-0.5 block">
              {favoriteRecipeIds.length}
            </span>
          </div>

          <div className="bg-white/5 backdrop-blur-sm rounded-xl p-3 border border-white/10 col-span-2 sm:col-span-1">
            <span className="text-[11px] text-stone-400 block font-medium">
              {isEn ? 'Offline Saved' : 'Ngoại Tuyến'}
            </span>
            <span className="text-xl font-black text-sky-400 mt-0.5 block">
              {downloadedRecipeIds.length}
            </span>
          </div>
        </div>
      </div>

      {/* Vault Navigation Tabs & Filters */}
      <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Main Vault Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs max-sm:[&_button]:min-h-11">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              aria-pressed={effectiveTab === 'all'}
              className={`px-3 py-2 rounded-xl font-bold whitespace-nowrap transition-[color,background-color,border-color,box-shadow,transform] ${
                effectiveTab === 'all'
                  ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 shadow-xs'
                  : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
              }`}
            >
              {isEn ? 'All' : 'Tất cả'} ({customRecipes.length})
            </button>

            {(
              <button
                type="button"
                onClick={() => setActiveTab('private')}
                aria-pressed={effectiveTab === 'private'}
                title={isEn ? 'Private recipes visible only to you' : 'Công thức riêng tư chỉ mình bạn xem'}
                className={`px-3 py-2 rounded-xl font-bold whitespace-nowrap transition-[color,background-color,border-color,box-shadow,transform] ${
                  effectiveTab === 'private'
                    ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 shadow-xs'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
                }`}
              >
                {isEn ? 'Private' : 'Riêng tư'} ({privateCount})
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('public')}
              aria-pressed={effectiveTab === 'public'}
              title={isEn ? 'Public recipes shared with the community' : 'Công thức công khai chia sẻ với cộng đồng'}
              className={`px-3 py-2 rounded-xl font-bold whitespace-nowrap transition-[color,background-color,border-color,box-shadow,transform] ${
                effectiveTab === 'public'
                  ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 shadow-xs'
                  : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
              }`}
            >
              {isEn ? 'Public' : 'Công khai'} ({publicCount})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('favorites')}
              aria-pressed={effectiveTab === 'favorites'}
              className={`px-3 py-2 rounded-xl font-bold whitespace-nowrap transition-[color,background-color,border-color,box-shadow,transform] ${
                effectiveTab === 'favorites'
                  ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 shadow-xs'
                  : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
              }`}
            >
              {isEn ? 'Favorites' : 'Yêu thích'} ({favoriteRecipes.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('notes')}
              aria-pressed={effectiveTab === 'notes'}
              className={`px-3 py-2 rounded-xl font-bold whitespace-nowrap transition-[color,background-color,border-color,box-shadow,transform] ${
                effectiveTab === 'notes'
                  ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 shadow-xs'
                  : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
              }`}
            >
              {isEn ? 'Family notes' : 'Bản nêm nhà mình'} ({notedRecipes.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('collections')}
              aria-pressed={effectiveTab === 'collections'}
              className={`px-3 py-2 rounded-xl font-bold whitespace-nowrap transition-[color,background-color,border-color,box-shadow,transform] ${
                effectiveTab === 'collections'
                  ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 shadow-xs'
                  : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
              }`}
            >
              {isEn ? 'Folders' : 'Bộ sưu tập'} ({collections.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('offline')}
              aria-pressed={effectiveTab === 'offline'}
              className={`px-3 py-2 rounded-xl font-bold whitespace-nowrap transition-[color,background-color,border-color,box-shadow,transform] ${
                effectiveTab === 'offline'
                  ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 shadow-xs'
                  : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
              }`}
            >
              {isEn ? 'Offline' : 'Ngoại tuyến'} ({offlineRecipes.length})
            </button>
          </div>

          {/* Quick Search inside vault */}
          <div className="relative min-w-[220px] lg:w-64 shrink-0">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label={isEn ? 'Search my cookbook' : 'Tìm trong sổ tay món ăn'}
              placeholder={isEn ? 'Search my cookbook...' : 'Tìm trong sổ tay món ăn...'}
              className="w-full pl-9 pr-3 py-2 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            />
          </div>
        </div>

        {/* Personal Collections Folder Bar */}
        {effectiveTab === 'collections' && (
          <div className="pt-3 border-t border-stone-100 dark:border-stone-800 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={selectedCollectionId === 'all'}
                onClick={() => setSelectedCollectionId('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                  selectedCollectionId === 'all'
                    ? 'bg-indigo-600 border-indigo-600 text-white'
                    : 'bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200'
                }`}
              >
                {isEn ? 'All saved folders' : 'Tất cả thư mục'}
              </button>

              {collections.map((col) => {
                const active = selectedCollectionId === col.id;
                return (
                  <div
                    key={col.id}
                    className={`inline-flex items-center rounded-xl border text-xs font-bold overflow-hidden ${
                      active
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedCollectionId(col.id)}
                      className="px-3 py-1.5 inline-flex items-center gap-1.5"
                    >
                      <span>{col.name}</span>
                      <span className="text-[10px] opacity-80 tabular-nums">({countAvailableRecipes(col, availableIds)})</span>
                    </button>
                    {onDeleteCollection && (
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteCollection(col.id);
                          if (selectedCollectionId === col.id) setSelectedCollectionId('all');
                        }}
                        aria-label={isEn ? `Delete folder ${col.name}` : `Xóa thư mục ${col.name}`}
                        title={isEn ? 'Delete folder' : 'Xóa thư mục'}
                        className="px-2 py-1.5 hover:bg-black/15 transition-colors"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {onCreateCollection && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newCollectionName.trim()) return;
                    onCreateCollection(newCollectionName.trim());
                    setNewCollectionName('');
                  }}
                  className="flex items-center gap-2 flex-1 max-w-md"
                >
                  <input
                    type="text"
                    value={newCollectionName}
                    onChange={(e) => setNewCollectionName(e.target.value)}
                    placeholder={
                      isEn
                        ? 'Create new folder (e.g. Guest Dinners, Weekend)...'
                        : 'Tạo thư mục mới (vd: Mâm cơm đãi khách, Món cuối tuần)...'
                    }
                    className="flex-1 px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                  <button
                    type="submit"
                    disabled={!newCollectionName.trim()}
                    className="px-3.5 py-2 rounded-xl bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white disabled:opacity-50 text-white dark:text-stone-900 text-xs font-bold inline-flex items-center transition-colors shrink-0"
                  >
                    <span>{isEn ? 'Create' : 'Tạo thư mục'}</span>
                  </button>
                </form>

                {collections.length === 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {SUGGESTED_COLLECTION_NAMES.slice(0, 3).map((preset) => (
                      <button
                        key={preset.vi}
                        type="button"
                        onClick={() => onCreateCollection(isEn ? preset.en : preset.vi)}
                        className="px-2.5 py-1.5 rounded-lg border border-dashed border-indigo-300 dark:border-indigo-700 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors"
                      >
                        + {isEn ? preset.en : preset.vi}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {selectedCollectionId !== 'all' && onToggleRecipeInCollection && (
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                {isEn
                  ? 'Tip: Open any recipe and click the folder icon at top-right to add or remove it from this collection.'
                  : 'Mẹo: Mở bất kỳ món ăn nào và nhấn nút thư mục ở góc trên phải để thêm hoặc gỡ món khỏi bộ sưu tập này.'}
              </p>
            )}
          </div>
        )}

        {/* Category Pills inside vault */}
        <div className="pt-3 border-t border-stone-100 dark:border-stone-800 flex items-center gap-1.5 overflow-x-auto custom-scrollbar pb-1 text-xs max-sm:[&_button]:min-h-11">
          <span className="text-[11px] font-bold text-stone-400 uppercase tracking-wider pl-1 pr-1 shrink-0">
            {isEn ? 'Category:' : 'Danh mục:'}
          </span>
          {[
            { id: 'all', label: isEn ? 'All Categories' : 'Tất Cả' },
            { id: 'man', label: isEn ? 'Savory Dishes' : 'Món Mặn' },
            { id: 'canh', label: isEn ? 'Soups' : 'Món Canh' },
            { id: 'xao', label: isEn ? 'Stir-fried' : 'Món Xào' },
            { id: 'chay_dessert', label: isEn ? 'Vegetarian / Dessert' : 'Món Chay / Tráng Miệng' },
            { id: 'sang', label: isEn ? 'Breakfast' : 'Ăn Sáng' },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                selectedCategory === cat.id
                  ? 'bg-amber-600 text-white font-bold shadow-xs'
                  : 'bg-stone-50 dark:bg-stone-800/60 text-stone-700 dark:text-stone-300 border border-stone-200/80 dark:border-stone-700/60 hover:bg-stone-100 dark:hover:bg-stone-700'
              }`}
            >
              <span>{cat.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Recipe Grid */}
      {filteredList.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {filteredList.map((recipe) => {
            const isFav = favoriteRecipeIds.includes(recipe.id);
            const isDown = downloadedRecipeIds.includes(recipe.id);
            const isCreatedByUser = customRecipes.some((c) => c.id === recipe.id);
            // Bài của Quản trị viên luôn Công khai, kể cả khi thành viên xem trên máy chung.
            const lockedPublic = !recipe.isPrivate && (isAdmin || recipe.author?.name === ADMIN_AUTHOR_NAME);
            const isPriv = Boolean(recipe.isPrivate) && !lockedPublic;

            return (
              <div
                key={recipe.id}
                className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 overflow-hidden shadow-xs hover:shadow-xl transition-[color,background-color,border-color,box-shadow,transform] duration-300 flex flex-col group"
              >
                {/* Image and Top Badges */}
                <div className="relative aspect-[4/3] overflow-hidden bg-stone-100 dark:bg-stone-800">
                  <img loading="lazy" decoding="async"
                    src={resolveLocalImage(recipe.image) || getFallbackDishImage(recipe)}
                    alt={recipe.title}
                    referrerPolicy="no-referrer"
                    onError={(e) => handleRecipeImageError(e, recipe)}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />

                  {/* Privacy Badge on Image */}
                  <div className="absolute top-3 left-3 flex flex-col gap-1.5 items-start">
                    {isCreatedByUser ? (
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold backdrop-blur-md shadow-xs flex items-center gap-1.5 ${
                          isPriv
                            ? 'bg-stone-900/90 text-amber-300 border border-amber-500/40'
                            : 'bg-emerald-900/90 text-emerald-300 border border-emerald-500/40'
                        }`}
                      >
                        {isPriv ? <Lock className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                        <span>{isPriv ? (isEn ? 'Private' : 'Riêng Tư') : (isEn ? 'Public' : 'Công Khai')}</span>
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-black/60 text-white backdrop-blur-md border border-white/20">
                        {isEn ? 'Catalog Recipe' : 'Món Bếp Việt'}
                      </span>
                    )}

                    {isCreatedByUser && !isPriv && recipe.moderationStatus === 'pending' && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/95 text-stone-950 backdrop-blur-md shadow-xs">
                        {isEn ? 'Pending admin review' : 'Chờ Admin duyệt'}
                      </span>
                    )}

                    {isCreatedByUser && !isPriv && recipe.moderationStatus === 'rejected' && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-600/95 text-white backdrop-blur-md shadow-xs">
                        {isEn ? 'Rejected' : 'Bị từ chối'}
                      </span>
                    )}

                    {isDown && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-600/90 text-white backdrop-blur-md flex items-center gap-1">
                        <Download className="w-3 h-3" />
                        <span>{isEn ? 'Offline Ready' : 'Đã Tải'}</span>
                      </span>
                    )}
                  </div>

                  {/* Actions (Heart & Offline Download) */}
                  <div className="absolute top-3 right-3 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleDownload(recipe.id)}
                      aria-pressed={isDown}
                      aria-label={
                        isDown
                          ? isEn ? `Remove ${recipe.titleEn || recipe.title} from offline` : `Bỏ lưu ngoại tuyến ${recipe.title}`
                          : isEn ? `Save ${recipe.titleEn || recipe.title} for offline` : `Lưu ngoại tuyến ${recipe.title}`
                      }
                      title={isDown ? (isEn ? 'Saved offline' : 'Đã tải ngoại tuyến') : (isEn ? 'Save for offline reading' : 'Tải xuống để xem khi không có mạng')}
                      className={`w-8 h-8 rounded-full backdrop-blur-md flex items-center justify-center transition-[color,background-color,border-color,box-shadow,transform] ${
                        isDown
                          ? 'bg-emerald-600 text-white shadow-md'
                          : 'bg-black/50 text-white hover:bg-black/70'
                      }`}
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleFavorite(recipe.id)}
                      aria-pressed={isFav}
                      aria-label={
                        isFav
                          ? isEn ? `Remove ${recipe.titleEn || recipe.title} from favorites` : `Bỏ yêu thích ${recipe.title}`
                          : isEn ? `Add ${recipe.titleEn || recipe.title} to favorites` : `Thêm ${recipe.title} vào yêu thích`
                      }
                      title={isFav ? (isEn ? 'Remove from favorites' : 'Bỏ yêu thích') : (isEn ? 'Add to favorites' : 'Lưu vào yêu thích')}
                      className={`w-8 h-8 rounded-full backdrop-blur-md flex items-center justify-center transition-[color,background-color,border-color,box-shadow,transform] ${
                        isFav
                          ? 'bg-rose-500 text-white shadow-md'
                          : 'bg-black/50 text-white hover:bg-black/70'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  {/* Title on lower edge of image */}
                  <div className="absolute bottom-3 left-3 right-3 text-white">
                    <h3 className="font-heading font-semibold text-sm sm:text-base leading-snug line-clamp-1 drop-shadow-md">
                      {isEn && recipe.titleEn ? recipe.titleEn : recipe.title}
                    </h3>
                    <div className="flex items-center gap-2 text-[11px] text-stone-200 mt-1 tabular-nums">
                      <span>{timeLabel(recipe, isEn)}</span>
                      <span>·</span>
                      <span>{recipe.calories} kcal</span>
                      <span>·</span>
                      <span>{recipe.ingredients.length} {isEn ? 'ingr' : 'ng.liệu'}</span>
                    </div>
                  </div>
                </div>

                {/* Body Details */}
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <p className="text-xs text-stone-600 dark:text-stone-400 line-clamp-2 leading-relaxed">
                    {isEn && recipe.descriptionEn ? recipe.descriptionEn : recipe.description}
                  </p>

                  {user.recipeNotes?.[recipe.id]?.trim() && (
                    <p className="px-2.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] font-medium text-amber-900 dark:text-amber-200 line-clamp-2">
                      {user.recipeNotes[recipe.id]}
                    </p>
                  )}

                  {isCreatedByUser && !isPriv && recipe.moderationStatus === 'pending' && (
                    <p className="px-2.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] font-medium text-amber-900 dark:text-amber-200">
                      {isEn ? 'Pending admin review before appearing publicly.' : 'Đang chờ Admin duyệt trước khi hiển thị công khai.'}
                    </p>
                  )}

                  {isCreatedByUser && !isPriv && recipe.moderationStatus === 'rejected' && (
                    <p className="px-2.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-[11px] text-rose-800 dark:text-rose-200">
                      <span className="font-bold">{isEn ? 'Rejected:' : 'Bị từ chối:'}</span>{' '}
                      {recipe.moderationNote || (isEn ? 'Please review and update your recipe.' : 'Vui lòng chỉnh sửa lại nội dung công thức.')}
                    </p>
                  )}

                  {/* Privacy Toggle Bar for Custom Dishes */}
                  {isCreatedByUser && (
                    <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/80 border border-stone-200 dark:border-stone-700/80 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs text-stone-700 dark:text-stone-300 font-semibold truncate">
                        {isPriv ? (
                          <>
                            <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            <span className="truncate">{isEn ? 'Private Mode' : 'Chế độ Riêng tư'}</span>
                          </>
                        ) : (
                          <>
                            <Globe className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            <span className="truncate">{isEn ? 'Public Mode' : 'Chế độ Công khai'}</span>
                          </>
                        )}
                      </div>

                      {lockedPublic ? (
                        <span
                          className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 flex items-center gap-1 shrink-0"
                          title={isEn ? 'Public recipe' : 'Công khai'}
                        >
                          <Globe className="w-3 h-3" />
                          <span>{isEn ? 'Public' : 'Công khai'}</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={togglingPrivacyId === recipe.id}
                          onClick={async () => {
                            if (togglingPrivacyId === recipe.id) return;
                            setTogglingPrivacyId(recipe.id);
                            try {
                              if (!await onTogglePrivacy(recipe.id)) return;
                              notifyPrivacyChange(recipe.title, !isPriv);
                            } finally {
                              setTogglingPrivacyId(null);
                            }
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold disabled:opacity-50 transition-[color,background-color,border-color,box-shadow,transform] shrink-0 ${
                            isPriv
                              ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-xs'
                              : 'bg-stone-200 dark:bg-stone-700 hover:bg-stone-300 dark:hover:bg-stone-600 text-stone-800 dark:text-stone-200'
                          }`}
                          title={isPriv ? 'Mở quyền công khai cho cộng đồng xem' : 'Chuyển về chỉ mình tôi xem'}
                        >
                          {isPriv ? (isEn ? 'Make Public' : 'Đổi Công Khai') : (isEn ? 'Make Private' : 'Đổi Riêng Tư')}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Bottom Actions */}
                  <div className="pt-2 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between gap-2">
                    <button
                      onClick={() => onSelectRecipe(recipe)}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                    >
                      {isEn ? 'Detail' : 'Chi Tiết'}
                    </button>

                    <div className="flex items-center gap-1.5">
                      {isCreatedByUser && onEditRecipe && (
                        <button
                          type="button"
                          onClick={() => onEditRecipe(recipe)}
                          aria-label={isEn ? `Edit ${recipe.titleEn || recipe.title}` : `Chỉnh sửa món ${recipe.title}`}
                          className="p-1.5 rounded-xl text-stone-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors"
                          title={isEn ? 'Edit recipe' : 'Chỉnh sửa công thức'}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {isCreatedByUser && (
                        <button
                          type="button"
                          onClick={() => setRecipeToDelete(recipe)}
                          aria-label={isEn ? `Delete ${recipe.titleEn || recipe.title}` : `Xóa món ${recipe.title} khỏi sổ tay`}
                          className="p-1.5 rounded-xl text-stone-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                          title={isEn ? 'Delete from cookbook' : 'Xóa món này khỏi sổ tay'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        onClick={() => onStartCooking(recipe)}
                        className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold shadow-xs transition-colors"
                      >
                        {isEn ? 'Cook' : 'Vào Bếp'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        baseList.length > 0 ? (
          <div role="status" className="rounded-3xl border border-stone-200 dark:border-stone-800 p-8 text-center">
            <h3 className="text-base font-semibold">{isEn ? 'No matching recipes' : 'Không tìm thấy công thức phù hợp'}</h3>
            <p className="my-3 text-sm text-stone-600 dark:text-stone-300">
              {isEn ? 'Try another search or clear the filters.' : 'Hãy thử từ khóa khác hoặc xóa bộ lọc trong mục này.'}
            </p>
            <button type="button" className="rounded-xl px-4 py-2 bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900"
              onClick={() => { setSearchTerm(''); setSelectedCategory('all'); }}>
              {isEn ? 'Clear search and filters' : 'Xóa tìm kiếm và bộ lọc'}
            </button>
          </div>
        ) :
        <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-10 text-center max-w-xl mx-auto shadow-xs">
          <h3 className="text-base font-bold text-stone-800 dark:text-stone-200">
            {effectiveTab === 'private'
              ? (isEn ? 'No private recipes found' : 'Chưa có món ăn Riêng tư nào')
              : effectiveTab === 'public'
              ? (isEn ? 'No public recipes found' : 'Chưa có món ăn Công khai nào')
              : effectiveTab === 'favorites'
              ? (isEn ? 'No favorite recipes bookmarked' : 'Bạn chưa lưu món ăn yêu thích nào')
              : effectiveTab === 'offline'
              ? (isEn ? 'No offline recipes downloaded' : 'Chưa có món ăn nào được tải ngoại tuyến')
              : effectiveTab === 'collections'
              ? (isEn ? 'No recipes in this collection' : 'Bộ sưu tập này chưa có công thức')
              : (isEn ? 'Your cookbook is empty' : 'Sổ tay công thức của bạn đang trống')}
          </h3>

          <p className="text-xs text-stone-500 dark:text-stone-400 mt-2 leading-relaxed">
            {effectiveTab === 'private'
              ? (isEn ? 'Save your private family recipes so only you can view and practice them.' : 'Lưu lại những món gia truyền độc quyền của bạn để chỉ mình bạn xem và thực hành.')
              : effectiveTab === 'public'
              ? (isEn ? 'Share your favorite recipes with the Bếp Việt community.' : 'Chia sẻ công thức nấu nướng của bạn với cộng đồng Bếp Việt.')
              : (isEn ? 'Save your own signature dishes or bookmark recipes you love across the app.' : 'Hãy lưu giữ món ăn tâm đắc của bản thân hoặc bấm yêu thích các món ngon trên ứng dụng.')}
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={onOpenCreateRecipe}
              className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow-md transition-[color,background-color,border-color,box-shadow,transform] flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>{isEn ? 'Add Recipe Now' : 'Thêm Công Thức Ngay'}</span>
            </button>
            {effectiveTab !== 'all' && (
              <button
                onClick={() => {
                  setActiveTab('all');
                  setSearchTerm('');
                  setSelectedCategory('all');
                }}
                className="px-4 py-2.5 bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700 rounded-xl text-xs font-semibold transition-colors"
              >
                {isEn ? 'View All Recipes' : 'Xem Tất Cả'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {recipeToDelete && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overscroll-contain">
          <div role="dialog" aria-modal="true" aria-label="Xóa công thức" className="bg-white dark:bg-stone-900 rounded-3xl p-6 max-w-sm w-full border border-stone-200 dark:border-stone-800 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center mb-4">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="font-heading font-semibold text-base text-stone-900 dark:text-stone-100">
              {isEn ? 'Delete Recipe from Vault?' : 'Xóa Món Khỏi Sổ Tay?'}
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-2 leading-relaxed">
              Bạn có chắc chắn muốn xóa <span className="font-bold text-stone-700 dark:text-stone-200">"{recipeToDelete.title}"</span>? Thao tác này không thể hoàn tác.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                onClick={() => setRecipeToDelete(null)}
                className="px-4 py-2 text-xs font-semibold text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-xl transition-colors"
              >
                Hủy
              </button>
              <button
                onClick={() => {
                  onDeleteRecipe(recipeToDelete.id);
                  setRecipeToDelete(null);
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition-colors"
              >
                Xác Nhận Xóa
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
