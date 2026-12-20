import React, { useState } from 'react';
import { X } from 'lucide-react';
import { useModalA11y } from '../hooks/useModalA11y';
import type {
  KitchenAppliance,
  Language,
  MealDietPreset,
  Region,
  UserDietaryProfile,
} from '../types';
import { DISLIKE_OPTIONS } from '../utils/cookingHelpers';
import { AnimatedDialog } from './ui/MotionPrimitives';

interface KitchenOnboardingModalProps {
  open: boolean;
  initialProfile?: UserDietaryProfile;
  language: Language;
  onComplete: (profile: UserDietaryProfile) => void;
  onClose: () => void;
}

const ALLERGEN_OPTIONS = [
  { id: 'seafood', vi: 'Hải sản (tôm, cua, cá)', en: 'Seafood' },
  { id: 'dairy', vi: 'Sữa và phô mai', en: 'Dairy' },
  { id: 'nuts', vi: 'Đậu phộng và hạt', en: 'Peanuts & nuts' },
  { id: 'eggs', vi: 'Trứng', en: 'Eggs' },
];

const APPLIANCE_OPTIONS: Array<{ id: KitchenAppliance; vi: string; en: string }> = [
  { id: 'air_fryer', vi: 'Nồi chiên không dầu', en: 'Air fryer' },
  { id: 'rice_cooker', vi: 'Nồi cơm điện', en: 'Rice cooker' },
  { id: 'single_stove', vi: 'Bếp đơn / phòng trọ', en: 'Single burner' },
  { id: 'no_oven', vi: 'Không có lò nướng', en: 'No oven' },
];

const REGION_OPTIONS: Array<{ id: Region; vi: string; en: string }> = [
  { id: 'all', vi: 'Cả 3 miền linh hoạt', en: 'All Vietnamese regions' },
  { id: 'bac', vi: 'Khẩu vị Miền Bắc (thanh đạm)', en: 'Northern palate' },
  { id: 'trung', vi: 'Khẩu vị Miền Trung (đậm đà)', en: 'Central palate' },
  { id: 'nam', vi: 'Khẩu vị Miền Nam (ngọt dịu)', en: 'Southern palate' },
];

const GOAL_OPTIONS: Array<{ id: MealDietPreset; vi: string; en: string; descVi: string; descEn: string }> = [
  {
    id: 'balanced',
    vi: 'Cơm nhà cân bằng hằng ngày',
    en: 'Balanced family meals',
    descVi: 'Đủ mặn, canh, xào phù hợp mọi thành viên.',
    descEn: 'Balanced savory, soup, and greens for the household.',
  },
  {
    id: 'budget',
    vi: 'Tiết kiệm tiền chợ mỗi tuần',
    en: 'Weekly grocery savings',
    descVi: 'Ưu tiên nguyên liệu phổ thông, hạn chế dư thừa.',
    descEn: 'Everyday value ingredients with minimal waste.',
  },
  {
    id: 'eat_clean',
    vi: 'Eat Clean & kiểm soát cân nặng',
    en: 'Eat Clean & weight control',
    descVi: 'Ít dầu mỡ, giàu đạm nạc và rau xanh.',
    descEn: 'Lean protein, gentle seasoning, high fiber.',
  },
  {
    id: 'low_carb',
    vi: 'Giảm tinh bột (Low-Carb)',
    en: 'Low-Carb focus',
    descVi: 'Tăng rau xanh và đạm, giảm tinh bột tinh chế.',
    descEn: 'Higher protein and greens, lighter starches.',
  },
  {
    id: 'vegetarian',
    vi: 'Ăn chay lành mạnh',
    en: 'Wholesome vegetarian',
    descVi: 'Ưu tiên đậu hũ, nấm và rau củ theo mùa.',
    descEn: 'Tofu, mushrooms, and seasonal produce.',
  },
  {
    id: 'kids',
    vi: 'Nhà có trẻ nhỏ',
    en: 'Kid-friendly kitchen',
    descVi: 'Món mềm dễ nhai, không cay, giàu dinh dưỡng.',
    descEn: 'Mild, tender, nutrient-dense family dishes.',
  },
];

export const KitchenOnboardingModal: React.FC<KitchenOnboardingModalProps> = ({
  open,
  initialProfile,
  language,
  onComplete,
  onClose,
}) => {
  const isEn = language === 'en';
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [householdSize, setHouseholdSize] = useState(initialProfile?.householdSize ?? 3);
  const [monthlyBudgetVnd, setMonthlyBudgetVnd] = useState(
    initialProfile?.monthlyBudgetVnd ?? 4500000
  );
  const [regionPreference, setRegionPreference] = useState<Region>(
    initialProfile?.regionPreference ?? 'all'
  );
  const [excludedAllergens, setExcludedAllergens] = useState<string[]>(
    initialProfile?.excludedAllergens ?? []
  );
  const [dislikedIngredients, setDislikedIngredients] = useState<string[]>(
    initialProfile?.dislikedIngredients ?? []
  );
  const [kitchenAppliances, setKitchenAppliances] = useState<KitchenAppliance[]>(
    initialProfile?.kitchenAppliances ?? ['rice_cooker']
  );
  const [dietGoal, setDietGoal] = useState<MealDietPreset>(
    initialProfile?.dietGoal ?? 'balanced'
  );

  useModalA11y(open, onClose);
  const titleRef = React.useRef<HTMLHeadingElement>(null);
  const previousStep = React.useRef(step);
  React.useLayoutEffect(() => {
    if (step !== previousStep.current) titleRef.current?.focus({ preventScroll: true });
    previousStep.current = step;
  }, [step]);
  const heading = isEn
    ? ['Household & budget', 'Food preferences', 'Your cooking goal']
    : ['Gia đình và ngân sách', 'Khẩu vị và dị ứng', 'Mục tiêu nấu ăn'];
  const avoided = ALLERGEN_OPTIONS.filter(item => excludedAllergens.includes(item.id))
    .map(item => isEn ? item.en : item.vi).join(', ');


  const toggleAllergen = (id: string) => {
    setExcludedAllergens((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleDislike = (id: string) => {
    setDislikedIngredients((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleAppliance = (id: KitchenAppliance) => {
    setKitchenAppliances((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleFinish = () => {
    onComplete({
      householdSize,
      monthlyBudgetVnd,
      regionPreference,
      excludedAllergens,
      dislikedIngredients,
      kitchenAppliances,
      dietGoal,
      onboardingCompleted: true,
    });
  };

  return (
    <AnimatedDialog
      open={open}
      onClose={onClose}
      ariaLabel={isEn ? 'Personalize your kitchen' : 'Thiết lập nhanh căn bếp của bạn'}
      maxWidthClass="max-w-lg kitchen-setup"
    >
      <div className="kitchen-shell">
        <div className="flex items-start justify-between gap-2 px-5 pt-4">
          <div>
            <h2 ref={titleRef} tabIndex={-1} className="outline-none text-xl font-heading font-semibold text-stone-900 dark:text-stone-50">
              {heading[step - 1]}
            </h2>
            <p className="text-sm text-stone-600 dark:text-stone-300 tabular-nums" aria-live="polite">
              {isEn ? 'Step ' + step + ' of 3' : 'Bước ' + step + ' trong 3'} · {isEn ? 'Kitchen setup' : 'Thiết lập bếp'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'Đóng'}
            className="w-11 h-11 shrink-0 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 inline-flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Progress Bar */}
        <div className="grid grid-cols-3 gap-2 px-5 py-3">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`h-1.5 rounded-full transition-colors ${
                idx <= step ? 'bg-amber-700 dark:bg-amber-400' : 'bg-stone-200 dark:bg-stone-800'
              }`}
            />
          ))}
        </div>

        {/* Step 1: Household & Budget */}
        <div key={step} className="kitchen-step min-h-0 overflow-y-auto overscroll-contain px-5 pt-1 pb-5">
          {step === 1 && (
            <div className="space-y-5">
              <div className="space-y-2.5">
                <label className="block text-sm font-medium text-stone-800 dark:text-stone-200">
                  {isEn ? 'How many people do you usually cook for?' : 'Nhà bạn thường nấu cho mấy người ăn?'}
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={householdSize === n}
                      onClick={() => setHouseholdSize(n)}
                      className={`min-h-11 rounded-xl border text-sm font-semibold tabular-nums transition-colors ${
                        householdSize === n
                          ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 border-stone-900 dark:border-stone-100'
                          : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 border-stone-200 dark:border-stone-700 hover:border-stone-400'
                      }`}
                    >
                      {n} {isEn ? (n === 1 ? 'person' : 'ppl') : 'người'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-wrap gap-x-3 items-center justify-between text-sm">
                  <span className="font-medium text-stone-800 dark:text-stone-200">
                    {isEn ? 'Monthly grocery budget' : 'Ngân sách đi chợ dự kiến / tháng'}
                  </span>
                  <span className="font-semibold text-stone-900 dark:text-stone-100 tabular-nums">
                    {monthlyBudgetVnd.toLocaleString('vi-VN')} đ
                  </span>
                </div>
                <input
                  type="range"
                  aria-label={isEn ? 'Monthly grocery budget' : 'Ngân sách đi chợ mỗi tháng'}
                  aria-valuetext={monthlyBudgetVnd.toLocaleString(isEn ? 'en-US' : 'vi-VN') + ' ₫'}
                  min={1500000}
                  max={15000000}
                  step={500000}
                  value={monthlyBudgetVnd}
                  onChange={(e) => setMonthlyBudgetVnd(Number(e.target.value))}
                  className="w-full h-10 accent-amber-700 dark:accent-amber-400"
                />
                <div className="flex flex-wrap justify-between gap-1 text-xs text-stone-600 dark:text-stone-300 tabular-nums">
                  <span>1.500.000 đ</span>
                  <span>~{Math.round(monthlyBudgetVnd / 30).toLocaleString('vi-VN')} đ/ngày</span>
                  <span>15.000.000 đ</span>
                </div>
              </div>
            </div>
          )}

          {/* Step 2: Regional Palate, Allergens & Appliances */}
          {step === 2 && (
            <div className="space-y-5">
              <div className="space-y-2">
                <span className="block text-sm font-medium text-stone-800 dark:text-stone-200">
                  {isEn ? 'Preferred regional flavor' : 'Khẩu vị vùng miền ưu tiên'}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {REGION_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={regionPreference === opt.id}
                      onClick={() => setRegionPreference(opt.id)}
                      className={`px-3.5 py-2.5 rounded-xl border text-left text-sm font-medium transition-colors ${
                        regionPreference === opt.id
                          ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                          : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-stone-400'
                      }`}
                    >
                      {isEn ? opt.en : opt.vi}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-sm font-medium text-stone-800 dark:text-stone-200">
                  {isEn ? 'Allergies or ingredients to avoid' : 'Dị ứng hoặc nguyên liệu cần tránh'}
                </span>
                <div className="flex flex-wrap gap-2">
                  {ALLERGEN_OPTIONS.map((item) => {
                    const active = excludedAllergens.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleAllergen(item.id)}
                        className={`min-h-11 px-3 py-2 rounded-xl border text-sm font-medium transition-colors ${
                          active
                            ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                            : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-stone-400'
                        }`}
                      >
                        {isEn ? item.en : item.vi}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-sm font-medium text-stone-800 dark:text-stone-200">
                  {isEn ? 'Disliked ingredients (optional)' : 'Không thích ăn (tách riêng dị ứng)'}
                </span>
                <div className="flex flex-wrap gap-2">
                  {DISLIKE_OPTIONS.map((item) => {
                    const active = dislikedIngredients.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleDislike(item.id)}
                        className={`min-h-11 px-3 py-2 rounded-xl border text-sm font-medium transition-colors ${
                          active
                            ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                            : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-stone-400'
                        }`}
                      >
                        {isEn ? item.labelEn : item.labelVi}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-sm font-medium text-stone-800 dark:text-stone-200">
                  {isEn ? 'Kitchen appliances on hand' : 'Dụng cụ bếp sẵn có'}
                </span>
                <div className="flex flex-wrap gap-2">
                  {APPLIANCE_OPTIONS.map((item) => {
                    const active = kitchenAppliances.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleAppliance(item.id)}
                        className={`min-h-11 px-3 py-2 rounded-xl border text-sm font-medium transition-colors ${
                          active
                            ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                            : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-stone-400'
                        }`}
                      >
                        {isEn ? item.en : item.vi}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Step 3: Main Kitchen Goal */}
          {step === 3 && (
            <div className="space-y-2.5">
              <div className="mb-4 border-b border-stone-200 dark:border-stone-700 pb-3 text-sm leading-6 text-stone-700 dark:text-stone-200">
                <p className="font-semibold">{householdSize} {isEn ? (householdSize === 1 ? 'person' : 'people') : 'người'} · {monthlyBudgetVnd.toLocaleString(isEn ? 'en-US' : 'vi-VN')} ₫/{isEn ? 'month' : 'tháng'}</p>
                <p>{avoided ? (isEn ? 'Avoid ' : 'Cần tránh ') + avoided : (isEn ? 'No allergy filters selected.' : 'Chưa chọn bộ lọc dị ứng.')}</p>
              </div>
              <p className="text-sm font-medium text-stone-800 dark:text-stone-200">
                {isEn ? 'What is your main goal with Bếp Việt?' : 'Mục tiêu chính khi dùng Bếp Việt của bạn là gì?'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {GOAL_OPTIONS.map((goal) => {
                  const active = dietGoal === goal.id;
                  return (
                    <button
                      key={goal.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setDietGoal(goal.id)}
                      className={`p-3 rounded-xl border text-left transition-colors ${
                        active
                          ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                          : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 hover:border-stone-400'
                      }`}
                    >
                      <p className="text-sm font-semibold">
                        {isEn ? goal.en : goal.vi}
                      </p>
                      <p className={`mt-0.5 text-[13px] ${active ? 'opacity-80' : 'text-stone-600 dark:text-stone-300'}`}>
                        {isEn ? goal.descEn : goal.descVi}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Footer Actions */}
        </div>
        <div className="kitchen-actions flex items-center justify-between gap-3 px-5 pt-3 border-t border-stone-200 dark:border-stone-800">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((prev) => (prev === 3 ? 2 : 1))}
              className="min-h-11 px-4 rounded-xl border border-stone-300 dark:border-stone-700 text-sm font-semibold text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
            >
              {isEn ? 'Back' : 'Quay lại'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 px-3 rounded-xl text-sm font-medium text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200 transition-colors"
            >
              {isEn ? 'Skip for now' : 'Để sau'}
            </button>
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((prev) => (prev === 1 ? 2 : 3))}
              className="min-h-11 px-5 rounded-xl bg-amber-700 dark:bg-amber-400 hover:bg-amber-800 dark:hover:bg-amber-300 text-white dark:text-stone-900 text-sm font-semibold transition-colors"
            >
              {isEn ? 'Continue' : 'Tiếp tục'}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="min-h-11 px-5 rounded-xl bg-amber-700 dark:bg-amber-400 hover:bg-amber-800 dark:hover:bg-amber-300 text-white dark:text-stone-900 text-sm font-semibold transition-colors"
            >
              {isEn ? 'Save kitchen profile' : 'Lưu hồ sơ bếp'}
            </button>
          )}
        </div>
      </div>
    </AnimatedDialog>
  );
};
