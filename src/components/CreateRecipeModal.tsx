import React, { useState } from 'react';
import { 
  X, 
  Plus, 
  Trash2, 
  ChefHat, 
  Image as ImageIcon,
  Check,
  Lock,
  Globe
} from 'lucide-react';
import { Recipe, RecipeCategory, Difficulty, Region, Language, User } from '../types';

interface CreateRecipeModalProps {
  user: User;
  onClose: () => void;
  onSaveRecipe: (recipe: Recipe) => void;
  language: Language;
}

export const CreateRecipeModal: React.FC<CreateRecipeModalProps> = ({
  user,
  onClose,
  onSaveRecipe,
  language,
}) => {
  const isEn = language === 'en';

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<RecipeCategory>('man');
  const [isPrivate, setIsPrivate] = useState<boolean>(false);
  const [prepTime, setPrepTime] = useState(15);
  const [cookTime, setCookTime] = useState(25);
  const [servings, setServings] = useState(4);
  const [calories, setCalories] = useState(320);
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [region, setRegion] = useState<Region>('all');
  const [image, setImage] = useState('https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=800&q=80');

  // Dynamic ingredients
  const [ingredients, setIngredients] = useState([
    { name: 'Thịt ba chỉ heo', amount: '400', unit: 'g', aisle: 'meat' as const },
    { name: 'Hành tím & tỏi', amount: '3', unit: 'củ', aisle: 'vegetable' as const },
    { name: 'Nước mắm ngon', amount: '2', unit: 'muỗng', aisle: 'spice' as const },
  ]);

  // Dynamic steps
  const [steps, setSteps] = useState([
    { stepNumber: 1, instruction: 'Sơ chế sạch nguyên liệu và thái miếng vừa ăn.', instructionEn: 'Clean ingredients and cut to bite-sized pieces.', timerSeconds: 300 },
    { stepNumber: 2, instruction: 'Ướp gia vị trong 15 phút cho ngấm đều.', instructionEn: 'Marinate with spices for 15 minutes.', timerSeconds: 900 },
    { stepNumber: 3, instruction: 'Bắc nồi lên bếp nấu chín tới và nêm nếm vừa miệng.', instructionEn: 'Cook until tender and season to taste.', timerSeconds: 600 },
  ]);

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
        timerSeconds: 300,
      },
    ]);
  };

  const removeStepRow = (index: number) => {
    const next = steps.filter((_, i) => i !== index).map((s, idx) => ({ ...s, stepNumber: idx + 1 }));
    setSteps(next);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const newRecipe: Recipe = {
      id: `custom-recipe-${Date.now()}`,
      title: title.trim(),
      titleEn: title.trim(),
      description: description.trim() || 'Món ngon tự làm thơm ngon bổ dưỡng.',
      descriptionEn: description.trim() || 'Delicious homemade recipe.',
      category,
      mealTime: 'trua',
      prepTimeMinutes: Number(prepTime),
      cookTimeMinutes: Number(cookTime),
      servings: Number(servings),
      calories: Number(calories),
      protein: 20,
      carbs: 15,
      fat: 10,
      difficulty,
      region,
      image,
      ingredients: ingredients.filter((i) => i.name.trim()),
      steps: steps.filter((s) => s.instruction.trim()),
      author: {
        name: user.name,
        avatar: user.avatar,
        isVerified: true,
        badgeTitle: 'Đầu Bếp Thành Viên',
      },
      likesCount: 1,
      isPrivate,
      isCommunityShared: !isPrivate,
      comments: [],
      isCustom: true,
      tags: isPrivate ? ['tự nấu', category, 'riêng tư'] : ['tự nấu', category, 'cộng đồng'],
    };

    onSaveRecipe(newRecipe);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white dark:bg-stone-900 w-full max-w-3xl rounded-3xl shadow-2xl border border-stone-200 dark:border-stone-800 flex flex-col max-h-[92vh] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="p-4 sm:p-6 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center">
              <ChefHat className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-extrabold text-lg text-stone-900 dark:text-stone-100">
                {isEn ? 'Create New Recipe' : 'Lưu Công Thức Nấu Ăn'}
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

        <form onSubmit={handleSubmit} className="p-6 sm:p-8 flex-1 overflow-y-auto space-y-6">
          {/* Privacy Visibility Switcher */}
          <div className="p-4 bg-stone-50 dark:bg-stone-800/60 rounded-2xl border border-stone-200/80 dark:border-stone-700/80 space-y-2">
            <label className="block text-xs font-bold text-stone-700 dark:text-stone-300">
              Quyền Riêng Tư Công Thức
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setIsPrivate(false)}
                className={`p-3 rounded-xl border text-left transition-all flex items-start gap-3 ${
                  !isPrivate
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 ring-1 ring-amber-500'
                    : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700'
                }`}
              >
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  !isPrivate ? 'bg-amber-500 text-white' : 'bg-stone-100 dark:bg-stone-700 text-stone-500'
                }`}>
                  <Globe className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-bold text-stone-900 dark:text-stone-100 block">
                    Công Khai (Cộng Đồng)
                  </span>
                  <span className="text-[11px] text-stone-500 block leading-tight mt-0.5">
                    Mọi người có thể xem và nấu thử công thức của bạn.
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setIsPrivate(true)}
                className={`p-3 rounded-xl border text-left transition-all flex items-start gap-3 ${
                  isPrivate
                    ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 ring-1 ring-rose-500'
                    : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700'
                }`}
              >
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  isPrivate ? 'bg-rose-600 text-white' : 'bg-stone-100 dark:bg-stone-700 text-stone-500'
                }`}>
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-bold text-stone-900 dark:text-stone-100 block">
                    Riêng Tư (Chỉ Mình Tôi)
                  </span>
                  <span className="text-[11px] text-stone-500 block leading-tight mt-0.5">
                    Chỉ lưu cho bản thân trong sổ tay bếp, ẩn khỏi cộng đồng.
                  </span>
                </div>
              </button>
            </div>
          </div>

          {/* Privacy & Visibility Settings (Công khai / Riêng tư) */}
          <div className="bg-stone-50 dark:bg-stone-800/80 p-4 rounded-2xl border border-stone-200 dark:border-stone-700">
            <label className="block text-xs font-bold text-stone-800 dark:text-stone-200 mb-2 uppercase tracking-wider">
              {isEn ? 'Visibility & Privacy Setting' : 'Chế Độ Hiển Thị & Quyền Riêng Tư'}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Option Private */}
              <div
                onClick={() => setIsPrivate(true)}
                className={`cursor-pointer p-3.5 rounded-xl border-2 transition-all flex items-start gap-3 ${
                  isPrivate
                    ? 'bg-amber-500/10 border-amber-600 dark:border-amber-500 shadow-xs'
                    : 'bg-white dark:bg-stone-850 border-stone-200 dark:border-stone-700 hover:border-stone-300 dark:hover:border-stone-600'
                }`}
              >
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  isPrivate ? 'bg-amber-600 text-white' : 'bg-stone-100 dark:bg-stone-700 text-stone-500'
                }`}>
                  <Lock className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-stone-900 dark:text-stone-100">
                      {isEn ? 'Private (Only Me)' : 'Riêng Tư (Chỉ mình tôi)'}
                    </span>
                    {isPrivate && <Check className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
                  </div>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1 leading-snug">
                    {isEn
                      ? 'Saved only in your personal recipe vault. Hidden from public search & feeds.'
                      : 'Lưu độc quyền trong Sổ Tay Cá Nhân của bạn. Người khác không thể thấy món này.'}
                  </p>
                </div>
              </div>

              {/* Option Public */}
              <div
                onClick={() => setIsPrivate(false)}
                className={`cursor-pointer p-3.5 rounded-xl border-2 transition-all flex items-start gap-3 ${
                  !isPrivate
                    ? 'bg-emerald-500/10 border-emerald-600 dark:border-emerald-500 shadow-xs'
                    : 'bg-white dark:bg-stone-850 border-stone-200 dark:border-stone-700 hover:border-stone-300 dark:hover:border-stone-600'
                }`}
              >
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  !isPrivate ? 'bg-emerald-600 text-white' : 'bg-stone-100 dark:bg-stone-700 text-stone-500'
                }`}>
                  <Globe className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-stone-900 dark:text-stone-100">
                      {isEn ? 'Public (Community)' : 'Công Khai (Cộng đồng)'}
                    </span>
                    {!isPrivate && <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
                  </div>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1 leading-snug">
                    {isEn
                      ? 'Share with the community. Everyone can discover, cook and learn.'
                      : 'Chia sẻ công thức lên Bếp Việt để mọi người cùng học hỏi và nấu thử.'}
                  </p>
                </div>
              </div>
            </div>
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
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ví dụ: Cá Bống Kho Tiêu Cay Nồng"
                className="w-full px-3.5 py-2.5 text-sm bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30 font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                Phân Loại
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as RecipeCategory)}
                className="w-full px-3.5 py-2.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-800 dark:text-stone-200 focus:outline-none"
              >
                <option value="man">Món Mặn (Kho/Rim/Kho quẹt)</option>
                <option value="canh">Món Canh</option>
                <option value="xao">Món Xào</option>
                <option value="chay">Món Chay</option>
                <option value="sang">Ăn Sáng</option>
                <option value="trang_mieng">Tráng Miệng</option>
              </select>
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
                min="50"
                max="1200"
                value={calories}
                onChange={(e) => setCalories(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 dark:text-stone-400 mb-1">
                Độ khó
              </label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                className="w-full px-3 py-2 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-800 dark:text-stone-200"
              >
                <option value="easy">Dễ</option>
                <option value="medium">Vừa</option>
                <option value="hard">Kỳ công</option>
              </select>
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
                      const updated = [...ingredients];
                      updated[idx].name = e.target.value;
                      setIngredients(updated);
                    }}
                    placeholder="Tên nguyên liệu"
                    className="flex-1 px-3 py-1.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-stone-100"
                  />
                  <input
                    type="text"
                    value={ing.amount}
                    onChange={(e) => {
                      const updated = [...ingredients];
                      updated[idx].amount = e.target.value;
                      setIngredients(updated);
                    }}
                    placeholder="Lượng"
                    className="w-20 px-3 py-1.5 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-900 dark:text-stone-100"
                  />
                  <input
                    type="text"
                    value={ing.unit}
                    onChange={(e) => {
                      const updated = [...ingredients];
                      updated[idx].unit = e.target.value;
                      setIngredients(updated);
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
                      const updated = [...steps];
                      updated[idx].instruction = e.target.value;
                      setSteps(updated);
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

          <div className="pt-4 border-t border-stone-200 dark:border-stone-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-stone-600 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md transition-all flex items-center gap-2"
            >
              <Check className="w-4 h-4" />
              <span>Đăng Công Thức</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
