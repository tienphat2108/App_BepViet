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
  isAdmin?: boolean;
  language: Language;
}

export const CreateRecipeModal: React.FC<CreateRecipeModalProps> = ({
  user,
  onClose,
  onSaveRecipe,
  isAdmin = false,
  language,
}) => {
  const isEn = language === 'en';
  const isAdministrator = isAdmin || user.role === 'admin';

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

  const [honeypot, setHoneypot] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Item 13: Chặn bot bằng honeypot
    if (honeypot) return;

    if (!title.trim()) return;

    const finalIsPrivate = isAdministrator ? false : isPrivate;

    // Item 7 & 15: Kiểm tra input, sanitize và cắt giảm độ dài tối đa chống payload bất thường
    const cleanTitle = title.trim().slice(0, 120);
    const cleanDesc = description.trim().slice(0, 800) || 'Món ngon tự làm thơm ngon bổ dưỡng.';

    const safeIngredients = ingredients
      .map((i) => ({
        name: i.name.trim().slice(0, 80),
        amount: i.amount.trim().slice(0, 30),
        unit: i.unit.trim().slice(0, 30),
        aisle: i.aisle,
      }))
      .filter((i) => i.name.length > 0);

    const safeSteps = steps
      .map((s, idx) => ({
        stepNumber: idx + 1,
        instruction: s.instruction.trim().slice(0, 600),
        instructionEn: s.instructionEn ? s.instructionEn.trim().slice(0, 600) : '',
        timerSeconds: Math.min(Math.max(Number(s.timerSeconds) || 300, 30), 7200),
      }))
      .filter((s) => s.instruction.length > 0);

    // Item 9: Chặn sửa Field (Protected Fields: ID độc nhất, Author thông tin cố định từ session, likesCount an toàn)
    const newRecipe: Recipe = {
      id: `custom-recipe-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: cleanTitle,
      titleEn: cleanTitle,
      description: cleanDesc,
      descriptionEn: cleanDesc,
      category,
      mealTime: 'trua',
      prepTimeMinutes: Math.min(Math.max(Number(prepTime) || 15, 1), 300),
      cookTimeMinutes: Math.min(Math.max(Number(cookTime) || 20, 1), 480),
      servings: Math.min(Math.max(Number(servings) || 4, 1), 50),
      calories: Math.min(Math.max(Number(calories) || 300, 10), 3000),
      protein: 20,
      carbs: 15,
      fat: 10,
      difficulty,
      region,
      image,
      ingredients: safeIngredients,
      steps: safeSteps,
      author: {
        name: isAdministrator ? 'Ban Quản Trị Bếp Việt' : user.name,
        avatar: user.avatar,
        isVerified: true,
        badgeTitle: isAdministrator ? 'Quản Trị Viên Hệ Thống' : 'Đầu Bếp Thành Viên',
      },
      likesCount: isAdministrator ? 25 : 1,
      isPrivate: finalIsPrivate,
      isCommunityShared: !finalIsPrivate,
      comments: [],
      isCustom: true,
      tags: finalIsPrivate ? ['tự nấu', category, 'riêng tư'] : ['tự nấu', category, 'cộng đồng', 'công khai'],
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
          {/* Privacy & Visibility Settings */}
          {isAdministrator ? (
            /* Admin Mode: Always Public Status Banner - No Private Option Needed */
            <div className="p-4 bg-emerald-50/90 dark:bg-emerald-950/40 rounded-2xl border border-emerald-300 dark:border-emerald-800/80 flex items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <Globe className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs sm:text-sm font-extrabold text-emerald-950 dark:text-emerald-100">
                      {isEn ? 'Status: Public (Community & Entire Platform)' : 'Trạng Thái: Công Khai (Toàn Hệ Thống Bếp Việt)'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wider">
                      {isEn ? 'Admin Always Public' : 'Luôn Công Khai'}
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5 leading-snug">
                    {isEn
                      ? 'Recipes created in Admin are permanently public and accessible to all users.'
                      : 'Công thức tạo từ Admin luôn hiển thị trạng thái công khai cho toàn bộ người dùng, không cần để riêng tư.'}
                  </p>
                </div>
              </div>

              <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold shrink-0 shadow-xs">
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
                  className={`p-3 rounded-xl border text-left transition-all flex items-start gap-3 ${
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
                  className={`p-3 rounded-xl border text-left transition-all flex items-start gap-3 ${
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
