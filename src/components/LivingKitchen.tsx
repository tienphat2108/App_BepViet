import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Bookmark, Shuffle } from 'lucide-react';
import { handleRecipeImageError } from '../assets/images';
import { localDateKey } from '../utils/localDate';
import { isMeatOrSeafoodRecipe, pickDailyFeaturedRecipe } from '../utils/mealRandomizer';
import { evaluateRecipePantryMatch } from '../utils/pantry';
import { estimateIngredientPriceVnd } from '../utils/shopping';
import { dinnerCost, dinnerMoods, dinnerNeeds, rankDinners, type DinnerMood } from '../utils/familyDinner';
import { scaleFactor } from '../utils/servings';
import { timeLabel } from '../utils/mealDbReview';
import type { Recipe } from '../types';
import type { DiscoverTabViewProps } from './DiscoverTabView';

const moodReasons: Record<DinnerMood, [string, string]> = {
  tired: ['Ưu tiên món dễ làm, ít bước.', 'Easy recipes with fewer steps.'],
  save: ['Ưu tiên chi phí mua thêm thấp mỗi phần.', 'Lower estimated shopping cost per serving.'],
  quick: ['Cả sơ chế và nấu trong 15 phút.', 'Prep and cooking fit in 15 minutes.'],
  pantry: ['Đủ lượng theo tủ lạnh và cài đặt gia vị.', 'Enough based on your fridge and staples setting.'],
  home: ['Món Việt cho bữa cơm nhà.', 'Vietnamese home cooking.'],
  guests: ['Gợi ý cho ít nhất 4 người.', 'Sized for at least four people.'],
  rain: ['Món nóng cho ngày mưa.', 'A warming dish for a rainy day.'],
};

export function LivingKitchen({
  language, user, authed, todayKey: todayKeyProp, cookingDays, cookingStreakDays = 0, suggestedRecipes, catalogPending, pantryMatchMap, pantryItems,
  assumeBasicStaples, dinnerBudget, onRequireAuth, onOpenCase, onOpenOnboarding, onOpenPantry, onAddMissing,
  onSelectTab, onSelectRecipe, onToggleFavorite, onStartCooking, cookFromPantryOnly,
}: DiscoverTabViewProps) {
  const [phone, setPhone] = useState(() => window.matchMedia('(max-width: 480px)').matches);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 480px)');
    const update = () => setPhone(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const en = language === 'en';
  const vegetarian = user.dietaryProfile?.dietGoal === 'vegetarian';
  const todayKey = todayKeyProp ?? localDateKey();
  const [selection, setSelection] = useState<{ date: string; mood: DinnerMood | null; skipped: string[] }>({ date: todayKey, mood: null, skipped: [] });
  const mood = selection.date === todayKey ? selection.mood : null;
  const choose = (next: DinnerMood | null) => setSelection({ date: todayKey, mood: next, skipped: [] });
  const pool = useMemo(() => suggestedRecipes.filter(r =>
    r.image?.startsWith('/images/dishes/') && r.ingredients.length &&
    (!vegetarian || !isMeatOrSeafoodRecipe(r)) &&
    (!authed || !cookFromPantryOnly || !pantryItems.length || pantryMatchMap.get(r.id)?.pantryMatchedCount)
  ), [suggestedRecipes, vegetarian, authed, cookFromPantryOnly, pantryItems.length, pantryMatchMap]);
  const ranked = useMemo(() => rankDinners(pool, mood, authed ? user : null, pantryMatchMap,
    pantryItems, todayKey, dinnerBudget), [pool, mood, authed, user, pantryMatchMap, pantryItems, todayKey, dinnerBudget]);
  const mains = ranked.filter(({ recipe: r }) => r.category === 'man' || r.category === 'chay');
  const savory = ranked.filter(c => c.recipe.category !== 'trang_mieng');
  const candidates = !mood && mains.length ? mains : savory.length ? savory : ranked;
  const skipped = selection.date === todayKey ? selection.skipped : [];
  const unseen = candidates.filter(c => !skipped.includes(c.recipe.id));
  const available = unseen.length ? unseen : candidates;
  const leaders = available.filter(c => c.score === available[0].score);
  const rotation = !mood && leaders.length === 1 ? available.slice(0, 2) : leaders;
  const recipe = pickDailyFeaturedRecipe(rotation.map(c => c.recipe), todayKey);
  const title = (r: Recipe) => en && r.titleEn || r.title;
  const minutes = (r: Recipe) => r.prepTimeMinutes + r.cookTimeMinutes > 0
    ? timeLabel(r, en) : (en ? 'Time unknown' : 'Chưa rõ thời gian');
  const search = () => {
    const input = document.getElementById('discover-recipe-search');
    input?.focus({ preventScroll: true });
    input?.scrollIntoView({ block: 'start', behavior: 'instant' });
  };
  const header = <div className="flex flex-wrap items-center justify-between gap-2">
    <div className="min-w-0">
      <p className="font-semibold truncate">{en ? 'Hello' : 'Chào'} {authed ? user.name : en ? 'there' : 'bạn'}!</p>
      <h1 className="font-sans! text-[clamp(22px,4vw,42px)] tracking-tight leading-tight font-extrabold">{en ? 'What’s for dinner?' : 'Tối nay nấu gì?'}</h1>
    </div>
    <button type="button" onClick={onOpenCase} aria-label={en ? 'Surprise me' : 'Chọn ngẫu nhiên, gợi ý món'}
      className="rounded-full bg-amber-700 hover:bg-amber-800 text-white px-3 sm:px-5 min-h-11 text-sm sm:text-base font-bold max-[359px]:w-full">
      {en ? 'Surprise me' : 'Chọn ngẫu nhiên'}
    </button>
    <div className="flex w-full items-center justify-between text-sm font-semibold gap-2 lg:justify-end">
      <button type="button" className="flex items-center gap-2 min-h-11 lg:hidden" onClick={search}>{en ? 'Search recipes or ingredients' : 'Tìm món hoặc nguyên liệu'}</button>
      <button type="button" className="underline underline-offset-4 min-h-11" onClick={onOpenOnboarding}>
        {user.dietaryProfile ? (en ? 'Edit kitchen' : 'Sửa hồ sơ bếp') : (en ? 'Kitchen setup' : 'Thiết lập bếp')}
      </button>
    </div>
    <div role="group" aria-label={en ? 'Today I…' : 'Hôm nay tôi…'} className="flex items-center gap-2 w-full overflow-x-auto md:flex-wrap pb-1 text-sm whitespace-nowrap">
      <span className="font-bold mr-1">{en ? 'Today I…' : 'Hôm nay tôi…'}</span>
      {(Object.keys(dinnerMoods) as DinnerMood[]).map(key => (
        <button key={key} type="button" aria-pressed={mood === key}
          onClick={() => {
            if (key === 'pantry' && !authed) return onRequireAuth?.('Đăng nhập để chọn món từ tủ lạnh.', 'Sign in to use your fridge.');
            choose(mood === key ? null : key);
          }}
          className="shrink-0 rounded-full min-h-11 px-4 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-semibold aria-pressed:border-amber-700 aria-pressed:bg-amber-700 dark:aria-pressed:bg-amber-700 aria-pressed:text-white">
          {dinnerMoods[key][en ? 1 : 0]}
        </button>
      ))}
    </div>
  </div>;
  if (catalogPending || !recipe) return <section className="space-y-4 text-stone-900 dark:text-stone-100">{header}{catalogPending ? <div className="h-96 rounded-3xl bg-stone-500/10"/> :
    <div role="status" className="py-4">
      {mood === 'pantry' ? (en ? 'No recipe with enough verified stock.' : 'Chưa tìm được món có đủ lượng nguyên liệu trong tủ.')
        : (en ? 'No matching recipe.' : 'Chưa tìm được món phù hợp.')}
      {mood && <button type="button" className="min-h-11 px-3 underline" onClick={() => choose(null)}>{en ? 'Clear choice' : 'Bỏ lựa chọn'}</button>}
    </div>}</section>;

  const match = !authed ? null : pantryMatchMap.get(recipe.id) ?? evaluateRecipePantryMatch(recipe, pantryItems, { assumeBasicStaples });
  const saved = user.favoriteRecipeIds.includes(recipe.id);
  const servings = available.find(c => c.recipe === recipe)!.servings;
  const factor = scaleFactor(servings, recipe.servings);
  const needs = match && dinnerNeeds(match, pantryItems, factor, new Date(todayKey + 'T12:00:00'));
  const money = (amount: number) => Math.round(amount).toLocaleString('vi-VN') + 'đ';

  const dayLabels = en ? ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] : ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  const baseDate = new Date(`${todayKey}T12:00:00`);
  const week = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(baseDate);
    day.setDate(baseDate.getDate() - (baseDate.getDay() + 6) % 7 + i);
    const key = localDateKey(day);
    const status: 'cooked' | 'missed' | 'pending' = !authed
      ? 'pending'
      : key <= todayKey && cookingDays.has(key)
        ? 'cooked'
        : key < todayKey
          ? 'missed'
          : 'pending';
    return { key, label: dayLabels[i], status, isToday: key === todayKey };
  });
  const cookedThisWeek = week.filter((d) => d.status === 'cooked').length;
  const sides = mood === 'pantry' ? [] : ['canh', 'xao', 'trang_mieng']
    .filter(category => category !== recipe.category)
    .map(category => ranked.find(c => c.recipe.category === category && !skipped.includes(c.recipe.id))?.recipe)
    .filter((r): r is Recipe => !!r);
  function addMissing() {
    if (!needs || !recipe) {
      onRequireAuth?.('Đăng nhập để thêm nguyên liệu vào Đi chợ.', 'Sign in to add groceries.');
      return;
    }
    onAddMissing(needs.missing.map(({ ingredient: { name, nameEn, aisle }, quantity }, i) => {
      return { id: recipe.id + '-' + Date.now() + '-' + i, name, nameEn, quantity, aisle, checked: false,
        recipeOrigin: recipe.title, estimatedPriceVnd: estimateIngredientPriceVnd(name, quantity, aisle) };
    }));
    onSelectTab('shopping');
  }
  return <section className="space-y-4 text-stone-900 dark:text-stone-100 [overflow-wrap:anywhere]">
    {header}
    <div className="grid lg:grid-cols-[1.78fr_minmax(300px,1fr)] gap-4">
      <div className="relative rounded-3xl bg-white dark:bg-stone-900 overflow-hidden shadow-sm flex flex-col">
        <button type="button" onClick={() => onSelectRecipe(recipe)} className="relative grow h-44 sm:h-72">
          <img key={recipe.image} className="hero-settle absolute inset-0 size-full object-cover" alt={title(recipe)}
            src={phone ? recipe.image.replace('-960w.webp', '-480w.webp') : recipe.image}
            fetchPriority="high" onError={e => handleRecipeImageError(e, recipe)}/>
          <span className="absolute left-4 top-4 rounded-full px-4 py-2 text-sm font-bold bg-amber-50 text-amber-950">{match?.pantryMatchedCount ? (en ? 'Pantry match' : 'Hợp tủ lạnh') : authed && saved ? (en ? 'A favorite' : 'Món bạn yêu thích') : (en ? 'Today’s pick' : 'Gợi ý hôm nay')}</span>
        </button>
        <button type="button" className="absolute top-3 right-3 size-11 bg-white text-stone-900 rounded-full grid place-items-center" aria-label={en ? 'Save recipe' : 'Lưu món yêu thích'} aria-pressed={saved} onClick={() => onToggleFavorite(recipe.id)}>
          <Bookmark fill={saved ? 'currentColor' : 'none'}/>
        </button>
        <div className="p-5 flex flex-wrap items-center gap-4 justify-between">
          <div><button type="button" className="text-left text-xl sm:text-2xl font-extrabold min-h-11" onClick={() => onSelectRecipe(recipe)}>{title(recipe)}</button>
            <p className="mt-2 text-sm">{minutes(recipe)} · {servings} {en ? 'servings' : 'người'} · ~{money(dinnerCost(recipe, factor))}</p>
            {mood && <p role="status" className="mt-1 text-sm font-semibold">{moodReasons[mood][en ? 1 : 0]}</p>}
          </div>
          <div className="flex gap-2 w-full xl:w-auto">
            <button type="button" className="rounded-full bg-amber-700 hover:bg-amber-800 text-white px-5 flex-1 h-12 inline-flex justify-center items-center gap-2 font-bold" onClick={() => onStartCooking(recipe, servings)}>{en ? 'Start cooking' : 'Bắt đầu nấu'}</button>
            {candidates.length > 1 && <button type="button" aria-label={en ? 'Another recipe' : 'Đổi món gợi ý'} className="size-12 border rounded-full grid place-items-center" onClick={() => {
              setSelection({ date: todayKey, mood, skipped: unseen.length > 1 ? [...skipped, recipe.id] : [recipe.id] });
            }}><Shuffle size={19}/></button>}
          </div>
        </div>
      </div>
      <div className="grid gap-4">
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5 space-y-3">
          <button type="button" onClick={onOpenPantry} className="flex items-center gap-2 font-bold text-xl w-full min-h-11">{en ? 'Your fridge' : 'Tủ lạnh của bạn'}<ArrowRight className="ml-auto"/></button>
          {!match ? (
            <p>{en ? 'Sign in to compare this recipe with your fridge.' : 'Đăng nhập để xem bạn đã có những nguyên liệu nào cho món này.'}</p>
          ) : <>
            <p className="font-bold">{en ? 'In your fridge' : 'Trong tủ có'} {match.pantryMatchedCount}/{match.totalCount} {en ? 'ingredients' : 'nguyên liệu'}</p>
            <progress className="block w-full h-2 appearance-none rounded-full overflow-hidden [&::-webkit-progress-bar]:bg-stone-200 dark:[&::-webkit-progress-bar]:bg-stone-700 [&::-webkit-progress-value]:bg-amber-700" value={match.pantryMatchedCount} max={match.totalCount} aria-label={en ? 'Ingredients' : 'Nguyên liệu'}/>
            {!!match.stapleCount && <p className="text-sm">{en ? `Shopping excludes ${match.stapleCount} assumed staples.` : `Theo cài đặt, danh sách đi chợ bỏ qua ${match.stapleCount} loại gia vị cơ bản.`}</p>}
            {match.usesExpiringItems && <p className="font-semibold">{en ? 'Use soon: ' : 'Ưu tiên dùng sớm: '}{match.expiringItemNames.join(', ')}</p>}
            {needs?.uncertain && <p>{en ? 'Check quantities in your fridge.' : 'Có nguyên liệu chưa đối chiếu được số lượng. Bạn kiểm tra lại tủ nhé.'}</p>}
            {!!needs?.missing.length && <p className="text-sm">{en ? 'To buy' : 'Cần mua thêm'} (~{money(needs.cost)}) · {needs.missing.slice(0,2).map(({ ingredient: i }) => en && i.nameEn || i.name).join(', ')}{needs.missing.length > 2 && '…'}</p>}
            {dinnerBudget != null && <p className="text-sm">{en ? 'Monthly budget left' : 'Ngân sách tháng còn'} {money(Math.max(0, dinnerBudget))}</p>}
          </>}
          {(!needs || needs.missing.length > 0) && (
            <button type="button" onClick={addMissing} className="rounded-full bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 font-bold w-full min-h-11 py-3">{en ? 'Add missing to groceries' : 'Thêm vào Đi chợ'}</button>
          )}
        </div>
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-sans! font-bold text-lg">{cookedThisWeek} {en ? 'days cooked this week' : 'ngày vào bếp tuần này'}</h2>
            {authed && (
              <span
                data-cooking-streak={cookingStreakDays}
                className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-800 dark:text-amber-300 tabular-nums"
              >
                {en ? `Streak: ${cookingStreakDays}d` : `Chuỗi: ${cookingStreakDays} ngày`}
              </span>
            )}
          </div>
          <div className="flex justify-between mt-4">{week.map(({ key, label, status, isToday }) => (
            <div className="text-center text-xs font-semibold" key={key}>
              <div
                data-day-key={key}
                data-day-status={status}
                aria-label={
                  status === 'cooked'
                    ? `${label}: ${en ? 'cooked' : 'đã nấu'}`
                    : status === 'missed'
                      ? `${label}: ${en ? 'missed' : 'không nấu'}`
                      : `${label}: ${en ? 'pending' : 'chưa tới hoặc hôm nay'}`
                }
                className={
                  'rounded-full mb-2 size-7 grid place-items-center ' +
                  (status === 'cooked'
                    ? 'bg-amber-700 text-white'
                    : status === 'missed'
                      ? 'bg-rose-500/15 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400 border border-rose-500/40 font-bold'
                      : isToday
                        ? 'bg-stone-100 dark:bg-stone-800 ring-1 ring-amber-600/50'
                        : 'bg-stone-100 dark:bg-stone-800')
                }
              >
                {status === 'cooked' ? '✓' : status === 'missed' ? '✕' : '·'}
              </div>
              {label}
            </div>
          ))}</div>
        </div>
      </div>
    </div>
    {!!sides.length && <>
      <div className="flex items-center justify-between gap-3 pt-3"><h2 className="font-sans! text-xl sm:text-2xl font-extrabold">{en ? 'Complete your meal' : 'Thêm món cho đủ mâm'}</h2><button type="button" className="text-sm font-bold shrink-0 min-h-11 px-1" onClick={search}>{en ? 'View all' : 'Xem tất cả'}</button></div>
      <div className="flex gap-4 overflow-x-auto pb-2">{sides.map(r => <button type="button" key={r.id} onClick={() => onSelectRecipe(r)} className="flex flex-col flex-1 min-w-[78%] md:min-w-0 rounded-2xl overflow-hidden bg-white dark:bg-stone-900 text-left shadow-sm">
        <img loading="lazy" src={r.image.replace('-960w.webp','-480w.webp')} onError={e => handleRecipeImageError(e,r)} alt="" className="h-36 w-full object-cover"/>
        <strong className="block px-4 pt-3">{title(r)}</strong><span className="block px-4 pb-4 text-sm">{minutes(r)}</span>
      </button>)}</div>
    </>}
  </section>;
}
