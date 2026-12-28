import { handleRecipeImageError, resolveLocalImage } from '../assets/images';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CustomSelect } from './ui/CustomSelect';
import { 
  X, 
  Plus, 
  Trash2, 
  ChefHat, 
  Image as ImageIcon,
  Check,
  Lock,
  Globe,
  ClipboardPaste,
  Search,
  Loader2
} from 'lucide-react';
import { Recipe, RecipeCategory, Difficulty, Region, Language, User, AisleType } from '../types';

import { useModalA11y } from '../hooks/useModalA11y';
import { defaultAvatarDataUrl, SYSTEM_LOGO_AVATAR } from '../utils/avatar';
import { isAdminRole } from '../utils/roles';
import { classifyIngredientAisle } from '../utils/shopping';
import { parseRawRecipeText } from '../utils/recipeImporter';
import { compressCooksnapImage } from '../utils/collections';
import { searchDishImages, type DishImageCandidate } from '../services/dishImageResolver';
import {
  applyTastePresetsToRecipe,
  TASTE_CUSTOMIZATION_PRESETS,
  type TastePresetId,
} from '../utils/recipeCustomization';

interface CreateRecipeModalProps {
  user: User;
  onClose: () => void;
  onSaveRecipe: (recipe: Recipe, isEdit?: boolean) => void;
  initialRecipe?: Recipe | null;
  mode?: 'create' | 'edit' | 'fork';
  isAdmin?: boolean;
  personalVault?: boolean;
  language: Language;
}

const COVER_PRESETS = [
  { label: 'Thịt kho', url: '/images/dishes/thit-kho-tau-960w.webp' },
  { label: 'Sườn xào', url: '/images/dishes/suon-xao-chua-ngot-960w.webp' },
  { label: 'Cá hấp', url: '/images/dishes/ca-hap-gung-hanh-960w.webp' },
  { label: 'Canh chua', url: '/images/dishes/canh-chua-ca-loc-960w.webp' },
  { label: 'Rau xào', url: '/images/dishes/rau-muong-xao-toi-960w.webp' },
  { label: 'Phở bò', url: '/images/dishes/pho-bo-ha-noi-960w.webp' },
  { label: 'Đậu phụ', url: '/images/dishes/dau-phu-sot-ca-chua-960w.webp' },
  { label: 'Chè ngon', url: '/images/dishes/che-khuc-bach-960w.webp' },
];

export const CreateRecipeModal: React.FC<CreateRecipeModalProps> = ({
  user,
  onClose,
  onSaveRecipe,
  initialRecipe = null,
  mode = 'create',
  isAdmin = false,
  personalVault = false,
  language,
}) => {
  useModalA11y(true, onClose);

  const isEn = language === 'en';
  const isAdministrator = isAdmin || isAdminRole(user.role);
  const publicOnly = isAdministrator && !personalVault && mode !== 'fork' && !initialRecipe?.isPrivate;

  const [title, setTitle] = useState(() =>
    initialRecipe
      ? mode === 'fork'
        ? `${initialRecipe.title} (${isEn ? 'My version' : 'Bản nhà mình'})`
        : initialRecipe.title
      : ''
  );
  const [description, setDescription] = useState(() => initialRecipe?.description ?? '');
  const [category, setCategory] = useState<RecipeCategory>(() => initialRecipe?.category ?? 'man');
  const [isPrivate, setIsPrivate] = useState<boolean>(() =>
    mode === 'edit' ? Boolean(initialRecipe?.isPrivate) : !publicOnly
  );
  const [prepTime, setPrepTime] = useState(() => initialRecipe?.prepTimeMinutes ?? 15);
  const [cookTime, setCookTime] = useState(() => initialRecipe?.cookTimeMinutes ?? 25);
  const [servings, setServings] = useState(() => initialRecipe?.servings ?? 4);
  const [calories, setCalories] = useState(() => initialRecipe?.calories ?? 320);
  const [difficulty, setDifficulty] = useState<Difficulty>(() => initialRecipe?.difficulty ?? 'medium');
  const [region, setRegion] = useState<Region>(() => initialRecipe?.region ?? 'all');
  const [image, setImage] = useState(() => initialRecipe?.image || '/images/dishes/thit-kho-tau-960w.webp');
  const [autoImages, setAutoImages] = useState<DishImageCandidate[]>([]);
  const [searchingImages, setSearchingImages] = useState(false);
  const [imageSearchHint, setImageSearchHint] = useState<string | null>(null);
  const imageTouchedRef = useRef(mode !== 'create' && Boolean(initialRecipe?.image));
  const imageSearchAbortRef = useRef<AbortController | null>(null);
  const imageTimer = useRef<number | undefined>(undefined);
  const [showImportBox, setShowImportBox] = useState(false);
  const [rawImportText, setRawImportText] = useState('');
  const [importedVideoUrl, setImportedVideoUrl] = useState<string | undefined>(initialRecipe?.videoPreviewUrl);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [selectedTastePresets, setSelectedTastePresets] = useState<TastePresetId[]>([]);

  const baselineForkIngredients = useMemo(
    () =>
      initialRecipe && initialRecipe.ingredients.length > 0
        ? initialRecipe.ingredients.map((i) => ({
            name: i.name,
            amount: i.amount,
            unit: i.unit,
            aisle: i.aisle,
          }))
        : [],
    [initialRecipe]
  );
  const baselineForkCalories = initialRecipe?.calories ?? 320;

  // Dynamic ingredients
  const [ingredients, setIngredients] = useState<Array<{ name: string; amount: string; unit: string; aisle: AisleType }>>(() =>
    initialRecipe && initialRecipe.ingredients.length > 0
      ? initialRecipe.ingredients.map((i) => ({ ...i }))
      : [
          { name: 'Thịt ba chỉ heo', amount: '400', unit: 'g', aisle: 'meat' },
          { name: 'Hành tím và tỏi', amount: '3', unit: 'củ', aisle: 'vegetable' },
          { name: 'Nước mắm ngon', amount: '2', unit: 'muỗng', aisle: 'spice' },
        ]
  );

  // Dynamic steps
  const [steps, setSteps] = useState(() =>
    initialRecipe && initialRecipe.steps.length > 0
      ? initialRecipe.steps.map((s, idx) => ({
          stepNumber: idx + 1,
          instruction: s.instruction,
          instructionEn: s.instructionEn || '',
          timerSeconds: s.timerSeconds ?? 0,
        }))
      : [
          { stepNumber: 1, instruction: 'Sơ chế sạch nguyên liệu và thái miếng vừa ăn.', instructionEn: 'Clean ingredients and cut to bite-sized pieces.', timerSeconds: 0 },
          { stepNumber: 2, instruction: 'Ướp gia vị trong 15 phút cho ngấm đều.', instructionEn: 'Marinate with spices for 15 minutes.', timerSeconds: 900 },
          { stepNumber: 3, instruction: 'Bắc nồi lên bếp nấu chín tới và nêm nếm vừa miệng.', instructionEn: 'Cook until tender and season to taste.', timerSeconds: 600 },
        ]
  );

  const runAutoImageSearch = useCallback(
    async (rawQuery: string, applyFirstIfUntouched: boolean, showEmptyHint = false) => {
      const q = rawQuery.trim();
      if (q.length < 2) return;
      window.clearTimeout(imageTimer.current);
      imageSearchAbortRef.current?.abort();
      const controller = new AbortController();
      imageSearchAbortRef.current = controller;
      setSearchingImages(true);
      setImageSearchHint(null);
      try {
        const candidates = await searchDishImages(q, { limit: 4, signal: controller.signal });
        if (controller.signal.aborted) return;
        setAutoImages(candidates);
        if (candidates.length > 0 && applyFirstIfUntouched && !imageTouchedRef.current) {
          setImage(candidates[0].url);
        } else if (candidates.length === 0 && showEmptyHint) {
          setImageSearchHint(
            isEn
              ? 'No matching photo found. Pick a preset or upload your own.'
              : 'Chưa tìm thấy ảnh khớp tên món. Bạn có thể chọn ảnh mẫu hoặc tải ảnh lên.'
          );
        }
      } catch {
        // Bỏ qua lỗi mạng/hủy yêu cầu để không cản luồng nhập công thức.
      } finally {
        if (imageSearchAbortRef.current === controller) {
          imageSearchAbortRef.current = null;
          setSearchingImages(false);
        }
      }
    },
    [isEn]
  );

  useEffect(() => {
    return () => {
      imageSearchAbortRef.current?.abort();
    };
  }, []);

  // Tự động kiếm ảnh theo tên món mới khi người dùng chưa chọn ảnh riêng.
  useEffect(() => {
    if (mode !== 'create' || imageTouchedRef.current) return;
    const trimmed = title.trim();
    if (trimmed.length < 3) return;
    imageTimer.current = window.setTimeout(() => {
      if (!imageTouchedRef.current) void runAutoImageSearch(trimmed, true, false);
    }, 700);
    return () => window.clearTimeout(imageTimer.current);
  }, [mode, title, runAutoImageSearch]);

  const changeTitle = (next: string) => {
    if (next.trim() !== title.trim()) {
      imageSearchAbortRef.current?.abort();
      window.clearTimeout(imageTimer.current);
      setAutoImages([]);
      setImageSearchHint(null);
    }
    setTitle(next);
  };

  const handleApplyRawImport = () => {
    if (!rawImportText.trim()) return;
    const parsed = parseRawRecipeText(rawImportText);
    if (parsed.title) changeTitle(parsed.title);
    if (parsed.description) setDescription(parsed.description);
    setCategory(parsed.category);
    setServings(parsed.servings);
    setPrepTime(parsed.prepTimeMinutes);
    setCookTime(parsed.cookTimeMinutes);
    setCalories(parsed.calories);
    setDifficulty(parsed.difficulty);
    setIngredients(parsed.ingredients);
    setSteps(parsed.steps.map((s) => ({ ...s, timerSeconds: s.timerSeconds ?? 0 })));
    if (parsed.videoUrl) setImportedVideoUrl(parsed.videoUrl);
    if (parsed.image) {
      imageTouchedRef.current = true;
      setImage(parsed.image);
    } else if (parsed.title) {
      imageTouchedRef.current = false;
      if (mode !== 'create' || parsed.title.trim() === title.trim()) {
        void runAutoImageSearch(parsed.title, true, false);
      }
    }
    setShowImportBox(false);
    setRawImportText('');
    setImportFeedback(
      isEn
        ? `Imported ${parsed.ingredients.length} ingredients and ${parsed.steps.length} steps. Please review before saving.`
        : `Đã tách tự động ${parsed.ingredients.length} nguyên liệu và ${parsed.steps.length} bước nấu. Bạn hãy rà lại trước khi lưu.`
    );
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressCooksnapImage(file);
      imageTouchedRef.current = true;
      setImage(compressed);
    } catch {
      // Giữ nguyên ảnh hiện tại nếu tệp lỗi
    }
  };

  const addIngredientRow = () => {
    setIngredients([...ingredients, { name: '', amount: '1', unit: 'phần', aisle: 'vegetable' }]);
  };

  const removeIngredientRow = (index: number) => {
    setIngredients(ingredients.filter((_, i) => i !== index));
  };

  const addStepRow = () => {
    setSteps([
      ...steps,
      {
        stepNumber: steps.length + 1,
        instruction: '',
        instructionEn: '',
        timerSeconds: 0,
      },
    ]);
  };

  const removeStepRow = (index: number) => {
    const next = steps.filter((_, i) => i !== index).map((s, idx) => ({ ...s, stepNumber: idx + 1 }));
    setSteps(next);
  };

  const [honeypot, setHoneypot] = useState('');
  const [stepError, setStepError] = useState('');

  const toggleTastePreset = (presetId: TastePresetId) => {
    const nextPresets = selectedTastePresets.includes(presetId)
      ? selectedTastePresets.filter((id) => id !== presetId)
      : [...selectedTastePresets, presetId];
    setSelectedTastePresets(nextPresets);
    if (baselineForkIngredients.length > 0) {
      const customized = applyTastePresetsToRecipe(
        baselineForkIngredients,
        baselineForkCalories,
        nextPresets,
        language
      );
      setIngredients(customized.ingredients);
      setCalories(customized.calories);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Item 13: Chặn bot bằng honeypot
    if (honeypot) return;

    if (!title.trim()) return;

    const finalIsPrivate = !publicOnly && isPrivate;

    // Item 7 & 15: Kiểm tra input, sanitize và cắt giảm độ dài tối đa chống payload bất thường
    const cleanTitle = title.trim().slice(0, 120);
    const cleanDesc = description.trim().slice(0, 800) || 'Món ngon tự làm thơm ngon bổ dưỡng.';

    const safeIngredients = ingredients
      .map((i) => {
        const cleanName = i.name.trim().slice(0, 80);
        return {
          name: cleanName,
          amount: i.amount.trim().slice(0, 30),
          unit: i.unit.trim().slice(0, 30),
          aisle: cleanName ? classifyIngredientAisle(cleanName) : i.aisle,
        };
      })
      .filter((i) => i.name.length > 0);

    const safeSteps = steps
      .map((s) => {
        const rawSec = Number(s.timerSeconds) || 0;
        return {
          instruction: s.instruction.trim().slice(0, 600),
          instructionEn: s.instructionEn ? s.instructionEn.trim().slice(0, 600) : '',
          ...(rawSec >= 30 ? { timerSeconds: Math.min(rawSec, 7200) } : {}),
        };
      })
      .filter((s) => s.instruction.length > 0)
      .map((s, idx) => ({ stepNumber: idx + 1, ...s }));

    if (safeSteps.length === 0) {
      setStepError(isEn ? 'Please add at least 1 cooking step.' : 'Vui lòng nhập ít nhất 1 bước chế biến.');
      return;
    }
    setStepError('');

    const isEditing = mode === 'edit' && Boolean(initialRecipe?.id);
    // Item 9: Chặn sửa Field (Protected Fields: ID độc nhất, Author thông tin cố định từ session, likesCount an toàn)
    const newRecipe: Recipe = {
      id: isEditing && initialRecipe ? initialRecipe.id : `custom-recipe-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      postType: 'recipe',
      title: cleanTitle,
      titleEn: cleanTitle,
      description: cleanDesc,
      descriptionEn: cleanDesc,
      category,
      mealTime: initialRecipe?.mealTime ?? 'trua',
      prepTimeMinutes: Math.min(Math.max(Number(prepTime) || 15, 1), 300),
      cookTimeMinutes: Math.min(Math.max(Number(cookTime) || 20, 1), 480),
      servings: Math.min(Math.max(Number(servings) || 4, 1), 50),
      calories: Math.min(Math.max(Number(calories) || 300, 10), 3000),
      protein: initialRecipe?.protein ?? 20,
      carbs: initialRecipe?.carbs ?? 15,
      fat: initialRecipe?.fat ?? 10,
      difficulty,
      region,
      country: initialRecipe?.country,
      countryCode: initialRecipe?.countryCode,
      cuisineZone: initialRecipe?.cuisineZone,
      image,
      ...(importedVideoUrl ? { videoPreviewUrl: importedVideoUrl } : {}),
      ingredients: safeIngredients,
      steps: safeSteps,
      author: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatar: isAdministrator
          ? SYSTEM_LOGO_AVATAR
          : user.avatar || defaultAvatarDataUrl(user.avatarSeed || user.id),
        isVerified: true,
        badgeTitle: isAdministrator ? 'Quản Trị Viên' : 'Đầu Bếp Thành Viên',
      },
      likesCount: isEditing && initialRecipe ? (initialRecipe.likesCount ?? 0) : 0,
      createdAt: isEditing && initialRecipe?.createdAt ? initialRecipe.createdAt : new Date().toISOString(),
      isPrivate: finalIsPrivate,
      // Công thức của Admin chỉ hiển thị ở mục Khám Phá; công thức công khai của Người dùng hiện cả Cộng Đồng và Khám Phá.
      isCommunityShared: !isAdministrator && !finalIsPrivate,
      comments: isEditing && Array.isArray(initialRecipe?.comments) ? initialRecipe.comments : [],
      isCustom: true,
      ...(mode === 'fork' && initialRecipe
        ? {
            forkedFromId: initialRecipe.forkedFromId || initialRecipe.id,
            forkedFromTitle: initialRecipe.forkedFromTitle || initialRecipe.title,
            customAdjustments: TASTE_CUSTOMIZATION_PRESETS.filter((p) =>
              selectedTastePresets.includes(p.id)
            ).map((p) => (isEn ? p.labelEn : p.labelVi)),
          }
        : isEditing && initialRecipe?.forkedFromId
          ? {
              forkedFromId: initialRecipe.forkedFromId,
              forkedFromTitle: initialRecipe.forkedFromTitle,
              customAdjustments: initialRecipe.customAdjustments,
            }
          : {}),
      tags: finalIsPrivate
        ? ['tự nấu', category, 'riêng tư', ...(mode === 'fork' ? ['tùy chỉnh'] : [])]
        : isAdministrator
          ? ['công khai', category, 'khám phá']
          : ['tự nấu', category, 'cộng đồng', 'công khai'],
    };

    onSaveRecipe(newRecipe, isEditing);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto overscroll-contain">
      <div role="dialog" aria-modal="true" aria-label="Thêm công thức mới" className="bg-white dark:bg-stone-900 w-full max-w-3xl rounded-3xl shadow-2xl border border-stone-200 dark:border-stone-800 flex flex-col modal-panel overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="p-4 sm:p-6 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center">
              <ChefHat className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-heading font-semibold text-lg text-stone-900 dark:text-stone-100">
                {mode === 'edit'
                  ? (isEn ? 'Edit Recipe' : 'Chỉnh Sửa Công Thức')
                  : mode === 'fork'
                    ? (isEn ? 'Customize Forked Recipe' : 'Biến Tấu Công Thức Riêng')
                    : (isEn ? 'Create New Recipe' : 'Lưu Công Thức Nấu Ăn')}
              </h2>
              <span className="text-xs text-stone-500">
                Lưu vào sổ tay cá nhân hoặc chia sẻ cùng cộng đồng
              </span>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 rounded-full"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 sm:p-8 flex-1 overflow-y-auto overscroll-contain space-y-6">
          {/* Honeypot field for bot prevention */}
          <input
            type="text"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            className="hidden"
          />
          {/* Quick Taste Presets when Customizing (Fork Mode) */}
          {mode === 'fork' && initialRecipe && (
            <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 space-y-2.5">
              <div>
                <span className="text-xs font-semibold text-stone-900 dark:text-stone-100 block">
                  {isEn
                    ? `Quick taste adjustments (from "${initialRecipe.titleEn || initialRecipe.title}")`
                    : `Điều chỉnh nhanh theo vị nhà mình (từ "${initialRecipe.title}")`}
                </span>
                <span className="text-[11px] text-stone-500 dark:text-stone-400">
                  {isEn
                    ? 'Tap one or more presets to auto-adjust ingredients and calories; original recipe stays untouched.'
                    : 'Chọn nhanh 1 hoặc nhiều kiểu để tự chỉnh nguyên liệu và calo; công thức gốc không bị thay đổi.'}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {TASTE_CUSTOMIZATION_PRESETS.map((preset) => {
                  const active = selectedTastePresets.includes(preset.id);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={active}
                      title={isEn ? preset.descEn : preset.descVi}
                      onClick={() => toggleTastePreset(preset.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-[color,background-color,border-color,transform] active:scale-[0.98] ${
                        active
                          ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                          : 'bg-white dark:bg-stone-900 border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:border-stone-500'
                      }`}
                    >
                      {isEn ? preset.labelEn : preset.labelVi}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Privacy & Visibility Settings */}
          {publicOnly ? (
            /* Admin Mode: Always Public Status Banner - No Private Option Needed */
            <div className="p-4 bg-emerald-50/90 dark:bg-emerald-950/40 rounded-2xl border border-emerald-300 dark:border-emerald-800/80 flex items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <Globe className="w-5 h-5" />
                </div>
                <span className="text-xs sm:text-sm font-extrabold text-emerald-950 dark:text-emerald-100 min-w-0">
                  {isEn ? 'Status:' : 'Trạng Thái:'}
                </span>
              </div>

              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold shrink-0 shadow-xs">
                <Check className="w-4 h-4" />
                <span>{isEn ? 'Public' : 'Công Khai'}</span>
              </div>
            </div>
          ) : (
            /* Regular User Mode: Single Clean Privacy Selector for Personal Vault */
            <div className="p-4 bg-stone-50 dark:bg-stone-800/60 rounded-2xl border border-stone-200/80 dark:border-stone-700/80 space-y-2">
              <label className="block text-xs font-bold text-stone-700 dark:text-stone-300">
                {isEn ? 'Recipe Visibility' : 'Quyền Riêng Tư Công Thức'}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setIsPrivate(false)}
                  aria-pressed={!isPrivate}
                  className={`p-3 rounded-xl border text-left transition-[color,background-color,border-color,box-shadow,transform] flex items-start gap-3 ${
                    !isPrivate
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 ring-1 ring-amber-500 shadow-xs'
                      : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 hover:border-stone-300'
                  }`}
                >
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    !isPrivate ? 'bg-amber-500 text-white' : 'bg-stone-100 dark:bg-stone-700 text-stone-500'
                  }`}>
                    <Globe className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-stone-900 dark:text-stone-100 block">
                        {isEn ? 'Public (Community)' : 'Công Khai (Cộng Đồng)'}
                      </span>
                      {!isPrivate && <Check className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />}
                    </div>
                    <span className="text-[11px] text-stone-500 block leading-tight mt-0.5">
                      {isEn ? 'Everyone can discover and cook your recipe.' : 'Mọi người có thể xem và nấu thử công thức của bạn.'}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setIsPrivate(true)}
                  aria-pressed={isPrivate}
                  className={`p-3 rounded-xl border text-left transition-[color,background-color,border-color,box-shadow,transform] flex items-start gap-3 ${
                    isPrivate
                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 ring-1 ring-rose-500 shadow-xs'
                      : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 hover:border-stone-300'
                  }`}
                >
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    isPrivate ? 'bg-rose-600 text-white' : 'bg-stone-100 dark:bg-stone-700 text-stone-500'
                  }`}>
                    <Lock className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-stone-900 dark:text-stone-100 block">
                        {isEn ? 'Private (Only Me)' : 'Riêng Tư (Chỉ Mình Tôi)'}
                      </span>
                      {isPrivate && <Check className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />}
                    </div>
                    <span className="text-[11px] text-stone-500 block leading-tight mt-0.5">
                      {isEn ? 'Only saved in your personal notebook, hidden from others.' : 'Chỉ lưu cho bản thân trong sổ tay bếp, ẩn khỏi cộng đồng.'}
                    </span>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* Fast Paste-Text Recipe Importer + Cover Photo Picker */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowImportBox((v) => !v)}
                className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  showImportBox
                    ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900 hover:bg-stone-800 dark:hover:bg-white'
                    : 'bg-stone-100 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-700'
                }`}
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>{isEn ? 'Import from pasted text (FB/Zalo/Blog)' : 'Nhập nhanh từ văn bản (Facebook, Zalo, Blog)'}</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={title.trim().length < 2 || searchingImages}
                  onClick={() => {
                    imageTouchedRef.current = false;
                    void runAutoImageSearch(title, true, true);
                  }}
                  className="h-9 px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 text-xs font-medium text-stone-800 dark:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-700 disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors"
                >
                  {searchingImages ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600" />
                  ) : (
                    <Search className="w-3.5 h-3.5 text-stone-600 dark:text-stone-300" />
                  )}
                  <span>{isEn ? 'Auto-find photo' : 'Tìm ảnh theo tên'}</span>
                </button>

                <label className="h-9 px-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 text-xs font-medium text-stone-800 dark:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-700 inline-flex items-center gap-1.5 cursor-pointer transition-colors">
                  <ImageIcon className="w-3.5 h-3.5 text-stone-600 dark:text-stone-300" />
                  <span>{isEn ? 'Upload cover photo' : 'Tải ảnh món lên'}</span>
                  <input type="file" accept="image/*" onChange={handleCoverUpload} className="sr-only" />
                </label>
              </div>
            </div>

            {showImportBox && (
              <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 space-y-2">
                <textarea
                  rows={5}
                  value={rawImportText}
                  onChange={(e) => setRawImportText(e.target.value)}
                  placeholder={
                    isEn
                      ? 'Paste recipe text, YouTube/TikTok description, or schema.org JSON-LD here...'
                      : 'Dán công thức từ Facebook, Zalo, mô tả video YouTube/TikTok hoặc mã JSON-LD blog nấu ăn vào đây...'
                  }
                  className="w-full p-3 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowImportBox(false)}
                    className="h-8 px-3 rounded-lg text-xs text-stone-500 hover:bg-stone-200 dark:hover:bg-stone-700"
                  >
                    {isEn ? 'Cancel' : 'Hủy'}
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyRawImport}
                    className="h-8 px-3.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
                  >
                    {isEn ? 'Parse into form' : 'Tách tự động vào biểu mẫu'}
                  </button>
                </div>
              </div>
            )}

            {importFeedback && (
              <p className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 rounded-xl border border-emerald-200 dark:border-emerald-900/60">
                {importFeedback}
              </p>
            )}

            {/* Cover preview & quick preset strip */}
            <div className="flex items-center gap-3 overflow-x-auto pb-1">
              <img
                src={resolveLocalImage(image)}
                alt={title || 'Cover'}
                referrerPolicy="no-referrer"
                onError={(e) => handleRecipeImageError(e)}
                className="w-16 h-12 rounded-xl object-cover border border-stone-200 dark:border-stone-700 shrink-0"
              />
              <div className="flex items-center gap-1.5">
                {COVER_PRESETS.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => {
                      imageTouchedRef.current = true;
                      setImage(preset.url);
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] whitespace-nowrap transition-colors ${
                      image === preset.url
                        ? 'bg-amber-600 border-amber-600 text-white font-semibold'
                        : 'bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {autoImages.length > 0 && (
              <div className="space-y-1.5">
                <span className="block text-[11px] font-medium text-stone-500 dark:text-stone-400">
                  {isEn ? 'Suggested photos from open sources (tap to choose):' : 'Ảnh gợi ý tự động từ nguồn mở (chạm để chọn):'}
                </span>
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {autoImages.map((candidate) => {
                    const selected = image === candidate.url;
                    return (
                      <button
                        key={candidate.url}
                        type="button"
                        title={`${candidate.title} (${candidate.source})`}
                        aria-pressed={selected}
                        onClick={() => {
                          imageTouchedRef.current = true;
                          setImage(candidate.url);
                        }}
                        className={`relative w-16 h-12 rounded-xl overflow-hidden border-2 shrink-0 transition-all ${
                          selected
                            ? 'border-amber-600 ring-2 ring-amber-500/30'
                            : 'border-stone-200 dark:border-stone-700 hover:border-stone-400'
                        }`}
                      >
                        <img
                          src={candidate.url}
                          alt={candidate.title}
                          referrerPolicy="no-referrer"
                          onError={(e) => handleRecipeImageError(e)}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {imageSearchHint && (
              <p className="text-[11px] text-stone-500 dark:text-stone-400">{imageSearchHint}</p>
            )}
          </div>

          {/* Title & Category */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                Tên Món Ăn *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => changeTitle(e.target.value)}
                placeholder="Ví dụ: Cá Bống Kho Tiêu Cay Nồng"
                className="w-full px-3.5 py-2.5 text-sm bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30 font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                Phân Loại
              </label>
              <CustomSelect<RecipeCategory>
                ariaLabel="Phân loại món ăn"
                value={category}
                onChange={setCategory}
                options={[
                  { value: 'man', label: 'Món Mặn (Kho/Rim/Kho quẹt)' },
                  { value: 'canh', label: 'Món Canh' },
                  { value: 'xao', label: 'Món Xào' },
                  { value: 'chay', label: 'Món Chay' },
                  { value: 'sang', label: 'Ăn Sáng' },
                  { value: 'trang_mieng', label: 'Tráng Miệng' },
                ]}
                buttonClassName="min-h-10 px-3.5 py-2 text-xs font-medium bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-800 dark:text-stone-200"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
              Mô Tả Hương Vị & Giới Thiệu
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Chia sẻ đôi nét về món ăn, mùi vị và nguồn gốc..."
              className="w-full px-3.5 py-2.5 text-sm bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none"
            />
          </div>

          {/* Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-600 dark:text-stone-400 mb-1">
                Chuẩn bị (phút)
              </label>
              <input
                type="number"
                min="1"
                value={prepTime}
                onChange={(e) => setPrepTime(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 dark:text-stone-400 mb-1">
                Nấu (phút)
              </label>
              <input
                type="number"
                min="1"
                value={cookTime}
                onChange={(e) => setCookTime(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 dark:text-stone-400 mb-1">
                Calo (kcal)
              </label>
              <input
                type="number"
                min="10"
                max="3000"
                value={calories}
                onChange={(e) => setCalories(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 dark:text-stone-400 mb-1">
                Độ khó
              </label>
              <CustomSelect<Difficulty>
                ariaLabel="Độ khó"
                size="sm"
                value={difficulty}
                onChange={setDifficulty}
                options={[
                  { value: 'easy', label: 'Dễ' },
                  { value: 'medium', label: 'Vừa' },
                  { value: 'hard', label: 'Kỳ công' },
                ]}
                buttonClassName="h-9 px-3 text-xs font-medium bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-800 dark:text-stone-200"
              />
            </div>
          </div>

          {/* Ingredients Rows */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                Nguyên Liệu Chuẩn Bị
              </label>
              <button
                type="button"
                onClick={addIngredientRow}
                className="text-xs text-amber-600 dark:text-amber-400 font-semibold hover:underline flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm dòng</span>
              </button>
            </div>

            <div className="space-y-2">
              {ingredients.map((ing, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={ing.name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setIngredients((prev) => prev.map((item, i) => (i === idx ? { ...item, name: val } : item)));
                    }}
                    placeholder="Tên nguyên liệu"
                    className="flex-1 px-3 py-1.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-stone-100"
                  />
                  <input
                    type="text"
                    value={ing.amount}
                    onChange={(e) => {
                      const val = e.target.value;
                      setIngredients((prev) => prev.map((item, i) => (i === idx ? { ...item, amount: val } : item)));
                    }}
                    placeholder="Lượng"
                    className="w-20 px-3 py-1.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-stone-100"
                  />
                  <input
                    type="text"
                    value={ing.unit}
                    onChange={(e) => {
                      const val = e.target.value;
                      setIngredients((prev) => prev.map((item, i) => (i === idx ? { ...item, unit: val } : item)));
                    }}
                    placeholder="Đơn vị"
                    className="w-20 px-3 py-1.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-stone-100"
                  />
                  {ingredients.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeIngredientRow(idx)}
                      className="p-1.5 text-stone-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Step Rows */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                Các Bước Thực Hiện
              </label>
              <button
                type="button"
                onClick={addStepRow}
                className="text-xs text-amber-600 dark:text-amber-400 font-semibold hover:underline flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm bước</span>
              </button>
            </div>

            <div className="space-y-3">
              {steps.map((st, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <span className="w-6 h-6 rounded-md bg-stone-200 dark:bg-stone-700 text-stone-800 dark:text-stone-200 text-xs font-bold flex items-center justify-center shrink-0 mt-1">
                    {st.stepNumber}
                  </span>
                  <textarea
                    rows={2}
                    value={st.instruction}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSteps((prev) => prev.map((item, i) => (i === idx ? { ...item, instruction: val } : item)));
                    }}
                    placeholder={`Hướng dẫn chi tiết bước ${st.stepNumber}...`}
                    className="flex-1 px-3 py-2 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-stone-100"
                  />
                  {steps.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeStepRow(idx)}
                      className="p-1.5 text-stone-400 hover:text-rose-500 mt-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {stepError && (
            <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
              {stepError}
            </p>
          )}
          <div className="pt-4 border-t border-stone-200 dark:border-stone-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
            >
              {isEn ? 'Cancel' : 'Hủy'}
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 rounded-xl text-xs sm:text-sm font-semibold transition-colors"
            >
              {mode === 'fork'
                ? isEn
                  ? 'Save my version to Vault'
                  : 'Lưu bản tùy chỉnh vào Sổ tay'
                : mode === 'edit'
                  ? isEn
                    ? 'Save changes'
                    : 'Lưu thay đổi'
                  : isEn
                    ? 'Publish recipe'
                    : 'Lưu công thức'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
