import { timeLabel } from '../utils/mealDbReview';
import React, { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { Language, Recipe, Region } from '../types';
import { buildVietnamAtlas } from '../utils/vietnamAtlas';
import { useModalA11y } from '../hooks/useModalA11y';
import { handleRecipeImageError, localImageSrcSet, resolveLocalImage } from '../assets/images';
import {
  ATLAS_CONTINENTS,
  type WorldFoodAtlasSummary,
  filterWorldFoodAtlas,
  type AtlasContinentId,
} from '../utils/worldAtlas';
import { ProgressRing } from './ui/ProgressRing';

interface WorldFoodAtlasModalProps {
  open: boolean;
  onClose: () => void;
  atlas: WorldFoodAtlasSummary;
  cookedRecipeIds: string[];
  language: Language;
  onSelectRecipe: (recipe: Recipe) => void;
  onStartCooking: (recipe: Recipe) => void;
}


/**
 * Bản đồ & Hộ chiếu Ẩm thực thế giới.
 * Thiết kế theo lối biên tập tĩnh lặng: tem mã quốc gia nét đứt (chưa nấu) -> tem mực đậm (đã mở khóa),
 * bố cục 2 cột bất đối xứng trên desktop, giữ điểm nhấn vào ảnh món WebP thật.
 */
export const WorldFoodAtlasModal: React.FC<WorldFoodAtlasModalProps> = ({
  open,
  onClose,
  atlas,
  cookedRecipeIds,
  language,
  onSelectRecipe,
  onStartCooking,
}) => {
  const isEn = language === 'en';
  const [continent, setContinent] = useState<AtlasContinentId>('all');
  const [stampFilter, setStampFilter] = useState<'all' | 'unlocked' | 'unvisited'>('all');
  const [query, setQuery] = useState('');
  const [selectedCode, setSelectedCode] = useState<string>('VN');
  const [region, setRegion] = useState<Region | null>(null);

  useModalA11y(open, onClose);

  const cookedSet = useMemo(() => new Set(cookedRecipeIds), [cookedRecipeIds]);

  const filteredCountries = useMemo(
    () => filterWorldFoodAtlas(atlas.countries, cookedSet, continent, stampFilter, query),
    [atlas.countries, cookedSet, continent, stampFilter, query],
  );

  const activeCountry = useMemo(() => {
    return (
      filteredCountries.find((c) => c.code === selectedCode) ??
      filteredCountries[0] ??
      null
    );
  }, [filteredCountries, selectedCode]);

  const regions = useMemo(
    () => activeCountry?.code === 'VN' ? buildVietnamAtlas(activeCountry.recipes, cookedSet) : [],
    [activeCountry, cookedSet],
  );
  const selectedRegion = regions.find(group => group.id === region);
  useEffect(() => setRegion(null), [open, query, continent, stampFilter, selectedCode]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setContinent('all');
      setStampFilter('all');
    }
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-6 bg-stone-950/60 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEn ? 'World Food Atlas & Passport' : 'Bản đồ và Hộ chiếu ẩm thực thế giới'}
        onClick={(e) => e.stopPropagation()}
        className="atlas-panel w-full max-w-5xl max-h-[90vh] rounded-3xl bg-white dark:bg-stone-900 border border-stone-200/90 dark:border-stone-800 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Quiet Editorial Header */}
        <div className="px-5 sm:px-7 py-5 border-b border-stone-200/80 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0">
          <div className="min-w-0 space-y-1">
            <h2 className="text-xl sm:text-2xl font-heading font-medium tracking-[-0.02em] text-stone-900 dark:text-stone-50">
              {isEn ? 'World food atlas & passport' : 'Bản đồ & Hộ chiếu ẩm thực thế giới'}
            </h2>
            <p className="text-sm text-stone-600 dark:text-stone-300 tabular-nums">
              {isEn
                ? `${atlas.totalRecipes} recipes across ${atlas.totalCountries} countries. Cook any dish to stamp its country in your passport.`
                : `${atlas.totalRecipes} công thức từ ${atlas.totalCountries} quốc gia. Nấu xong một món để đóng dấu tem quốc gia vào hộ chiếu bếp.`}
            </p>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="flex items-center gap-3 px-3.5 py-2 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/80 dark:border-stone-800">
              <ProgressRing
                value={atlas.completionPercent}
                size={48}
                strokeWidth={5}
                tone={atlas.unlockedCountries > 0 ? 'sage' : 'terracotta'}
                label={
                  isEn
                    ? `${atlas.unlockedCountries} of ${atlas.totalCountries} countries stamped`
                    : `Đã mở khóa ${atlas.unlockedCountries} trên ${atlas.totalCountries} quốc gia`
                }
              />
              <div className="text-left">
                <span className="block text-sm font-semibold text-stone-900 dark:text-stone-100 tabular-nums">
                  {atlas.unlockedCountries} / {atlas.totalCountries}
                </span>
                <span className="block text-[13px] text-stone-600 dark:text-stone-300">
                  {isEn ? 'Countries stamped' : 'Quốc gia đã nấu'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={isEn ? 'Close world food atlas' : 'Đóng bản đồ ẩm thực'}
              className="min-w-11 min-h-11 sm:min-w-9 sm:min-h-9 rounded-xl text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800 inline-flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Continent Tabs + Search + Next-Stop Suggestion */}
        <div className="px-5 sm:px-7 py-3.5 border-b border-stone-200/80 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/30 space-y-3 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              aria-label={isEn ? 'Continents' : 'Châu lục'}
              className="sm:hidden w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 px-3 py-2.5 text-sm"
              value={continent}
              onChange={e => setContinent(e.target.value as AtlasContinentId)}
            >
              {ATLAS_CONTINENTS.map(item => (
                <option key={item.id} value={item.id}>
                  {isEn ? item.labelEn : item.labelVi} ({atlas.countsByContinent[item.id]})
                </option>
              ))}
            </select>
            <div role="tablist" aria-label={isEn ? 'Continents' : 'Châu lục'} className="hidden sm:flex flex-wrap items-center gap-1.5">
              {ATLAS_CONTINENTS.map((item) => {
                const active = continent === item.id;
                const count = atlas.countsByContinent[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setContinent(item.id)}
                    className={`min-h-9 py-1.5 px-3 rounded-lg text-[13px] font-medium transition-colors tabular-nums ${
                      active
                        ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                        : 'bg-white dark:bg-stone-900 border border-stone-200/90 dark:border-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                    }`}
                  >
                    {isEn ? item.labelEn : item.labelVi} ({count})
                  </button>
                );
              })}
            </div>

            {atlas.nextSuggestedCountry && (
              <button
                type="button"
                onClick={() => {
                  setContinent('all');
                  setStampFilter('all');
                  setQuery('');
                  setSelectedCode(atlas.nextSuggestedCountry!.code);
                }}
                className="min-h-9 py-1.5 px-3 rounded-lg border border-amber-300/80 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-[13px] font-medium hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-colors"
              >
                {isEn
                  ? `Next stop: ${atlas.nextSuggestedCountry.nameEn}`
                  : `Gợi ý chặng tiếp: ${atlas.nextSuggestedCountry.nameVi}`}
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedCode('');
                }}
                aria-label={isEn ? 'Filter by country or dish name' : 'Tìm theo tên quốc gia hoặc món ăn'}
                placeholder={isEn ? 'Filter by country or dish name...' : 'Tìm theo tên quốc gia hoặc món ăn (vd: Pháp, Nhật, Phở)...'}
                className="w-full h-9 pl-9 pr-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200/90 dark:border-stone-800 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-stone-400 dark:focus:border-stone-600"
              />
            </div>

            <div className="inline-flex flex-wrap p-0.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200/90 dark:border-stone-800 self-start">
              {(
                [
                  ['all', isEn ? 'All' : 'Tất cả'],
                  ['unlocked', isEn ? 'Stamped' : 'Đã nấu'],
                  ['unvisited', isEn ? 'Unvisited' : 'Chưa thử'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={stampFilter === key}
                  onClick={() => setStampFilter(key)}
                  className={`min-h-11 sm:min-h-8 px-3 rounded-lg text-[13px] font-medium transition-colors ${
                    stampFilter === key
                      ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Asymmetric Master-Detail Split: Country Passport Stamps (5 cols) + Country Recipes (7 cols) */}
        <div className="atlas-content flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          <label className="atlas-picker hidden p-4 text-sm font-semibold text-stone-800 dark:text-stone-100">
            {isEn ? 'Country' : 'Quốc gia'} ({filteredCountries.length})
            <select
              className="mt-2 block w-full min-w-0 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 px-3 py-2.5"
              value={activeCountry?.code ?? ''}
              disabled={!filteredCountries.length}
              onChange={e => setSelectedCode(e.target.value)}
            >
              {!filteredCountries.length && <option value="">{isEn ? 'No results' : 'Không có kết quả'}</option>}
              {filteredCountries.map(country => (
                <option key={country.code} value={country.code}>
                  {isEn ? country.nameEn : country.nameVi} ({country.recipes.length})
                </option>
              ))}
            </select>
          </label>
          <div className="atlas-list lg:col-span-5 border-b lg:border-b-0 lg:border-r border-stone-200/80 dark:border-stone-800 overflow-y-auto overscroll-contain p-3 sm:p-4 max-h-56 lg:max-h-none">
            {filteredCountries.length === 0 ? (
              <p className="py-10 text-center text-xs text-stone-600 dark:text-stone-300">
                {isEn ? 'No country matches this filter.' : 'Không có quốc gia nào khớp bộ lọc hiện tại.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5">
                {filteredCountries.map((country) => {
                  const selected = activeCountry?.code === country.code;
                  return (
                    <button
                      key={country.code}
                      type="button"
                      onClick={() => setSelectedCode(country.code)}
                      aria-current={selected ? 'true' : undefined}
                      className={`w-full text-left px-3 py-2.5 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                        selected
                          ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                          : 'bg-white dark:bg-stone-900 border-stone-200/70 dark:border-stone-800 text-stone-800 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800/60'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Signature Editorial Passport Stamp */}
                        <span
                          className={`w-9 h-9 rounded-lg flex items-center justify-center text-[13px] font-semibold tracking-wider shrink-0 tabular-nums ${
                            country.unlocked
                              ? selected
                                ? 'bg-emerald-500 text-white border border-emerald-400'
                                : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                              : selected
                                ? 'bg-white/10 dark:bg-stone-900/10 text-stone-200 dark:text-stone-700 border border-dashed border-white/30 dark:border-stone-900/30'
                                : 'bg-stone-50 dark:bg-stone-800/50 text-stone-600 dark:text-stone-300 border border-dashed border-stone-300 dark:border-stone-700'
                          }`}
                        >
                          {country.code}
                        </span>

                        <div className="min-w-0">
                          <span className="block text-sm font-medium truncate">
                            {isEn ? country.nameEn : country.nameVi}
                          </span>
                          <span
                            className={`block text-[13px] tabular-nums ${
                              selected ? 'text-stone-300 dark:text-stone-600' : 'text-stone-600 dark:text-stone-300'
                            }`}
                          >
                            {stampFilter === 'unlocked'
                              ? `${country.recipes.length} ${isEn ? 'cooked' : 'món đã nấu'}`
                              : (
                                <>
                                  {country.recipes.length} {isEn ? 'dishes' : 'món'}
                                  {country.unlocked
                                    ? ` · ${isEn ? `cooked ${country.cookedCount}` : `đã nấu ${country.cookedCount}`}`
                                    : ''}
                                </>
                              )}
                          </span>
                        </div>
                      </div>

                      {country.unlocked && (
                        <span
                          className={`shrink-0 text-[10px] font-medium px-2 py-0.5 rounded-md ${
                            selected
                              ? 'bg-white/15 dark:bg-stone-900/15 text-white dark:text-stone-900'
                              : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {isEn ? 'Stamped' : 'Đã nấu'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Panel: Selected Country Editorial Detail & Dishes */}
          <div className="atlas-dishes lg:col-span-7 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-5">
            {activeCountry && filteredCountries.length > 0 ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-stone-200/80 dark:border-stone-800">
                  <div className="space-y-1 max-w-xl">
                    <div className="flex items-center gap-2.5">
                      <span className="px-2 py-0.5 rounded-md border border-stone-300 dark:border-stone-700 text-[13px] font-medium text-stone-600 dark:text-stone-300 tabular-nums">
                        {activeCountry.code}
                      </span>
                      <h3 className="text-lg sm:text-xl font-heading font-medium text-stone-900 dark:text-stone-50">
                        {isEn ? activeCountry.nameEn : activeCountry.nameVi}
                      </h3>
                    </div>
                    <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                      {isEn && 'descriptionEn' in activeCountry && typeof activeCountry.descriptionEn === 'string' && activeCountry.descriptionEn
                        ? activeCountry.descriptionEn
                        : activeCountry.descriptionVi}
                    </p>
                  </div>
                  <span className="text-xs text-stone-600 dark:text-stone-300 tabular-nums shrink-0">
                    {activeCountry.byCountry
                      ? `${stampFilter === 'unlocked' ? activeCountry.recipes.length : activeCountry.cookedCount}/${activeCountry.total} ${isEn ? 'completed' : 'món đã nấu'}`
                      : `${activeCountry.recipes.length}/${stampFilter === 'unlocked' ? activeCountry.cookedCount : activeCountry.total} ${isEn ? 'matching dishes' : 'món khớp'}`}
                  </span>
                </div>

                {regions.length > 0 && (
                  <section aria-labelledby="vn-atlas-title" className="text-stone-900 dark:text-stone-100">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
                      <h4 id="vn-atlas-title" className="font-heading font-semibold">
                        {isEn ? 'Vietnam by region' : 'Bản đồ ẩm thực Việt Nam'}
                      </h4>
                      <span className="text-sm text-stone-600 dark:text-stone-300">
                        {isEn ? 'Cooked / shown' : 'Đã nấu / đang hiển thị'}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="grid min-w-0 flex-1 grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {regions.map(group => (
                          <button key={group.id} type="button" aria-pressed={region === group.id}
                            onClick={() => setRegion(region === group.id ? null : group.id)}
                            className="flex min-h-11 flex-wrap items-center justify-between gap-1 rounded-xl border border-stone-300 px-3 py-1 text-sm dark:border-stone-700 aria-pressed:bg-stone-900 aria-pressed:text-white dark:aria-pressed:bg-stone-100 dark:aria-pressed:text-stone-900">
                            <span className="font-medium">{isEn ? group.en : group.vi}</span>
                            <span className="tabular-nums">{group.cookedCount}/{group.recipes.length}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </section>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {(selectedRegion?.recipes ?? activeCountry.recipes).map((dish) => {
                    const isCooked = cookedSet.has(dish.id);
                    const dishTitle = isEn && dish.titleEn ? dish.titleEn : dish.title;
                    return (
                      <article
                        key={dish.id}
                        className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden flex flex-col"
                      >
                        <div className="relative aspect-[16/10] bg-stone-100 dark:bg-stone-800 overflow-hidden">
                          <img
                            src={resolveLocalImage(dish.image)}
                            srcSet={localImageSrcSet(dish.image)}
                            sizes="(min-width: 1024px) 280px, 50vw"
                            alt={dishTitle}
                            loading="lazy"
                            decoding="async"
                            onError={(e) => handleRecipeImageError(e, dish)}
                            className="w-full h-full object-cover"
                          />
                          {isCooked && (
                            <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-stone-900/85 text-white text-[10px] font-medium">
                              {isEn ? 'Cooked' : 'Đã nấu'}
                            </span>
                          )}
                        </div>
                        <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                          <div>
                            <h4 className="text-sm font-medium text-stone-900 dark:text-stone-100 line-clamp-2 leading-snug">
                              {dishTitle}
                            </h4>
                            <p className="mt-1 text-[13px] text-stone-600 dark:text-stone-300 tabular-nums">
                              {dish.calories} kcal · {timeLabel(dish, isEn)} · {dish.ingredients.length}{' '}
                              {isEn ? 'ingr' : 'ng.liệu'}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onSelectRecipe(dish);
                              }}
                              className="flex-1 min-h-11 sm:min-h-8 px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 text-[13px] font-medium transition-colors"
                            >
                              {isEn ? 'Details' : 'Chi tiết'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onStartCooking(dish);
                              }}
                              className="flex-1 min-h-11 sm:min-h-8 px-2.5 rounded-lg bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 text-[13px] font-medium transition-colors"
                            >
                              {isEn ? 'Cook now' : 'Vào bếp'}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};
