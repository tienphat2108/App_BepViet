import React, { useMemo, useState } from 'react';
import { Wallet, Leaf, PiggyBank, Pencil, Check } from 'lucide-react';
import type { AisleType, Language } from '../types';
import { summarizeMonthlyFinance, type KitchenFinanceStore } from '../services/kitchenFinance';

interface KitchenBudgetPanelProps {
  store: KitchenFinanceStore;
  onUpdateBudget: (budgetVnd: number) => void;
  language: Language;
}

const AISLE_LABELS: Record<AisleType, { vi: string; en: string }> = {
  meat: { vi: 'Thịt và trứng', en: 'Meat & eggs' },
  seafood: { vi: 'Hải sản', en: 'Seafood' },
  vegetable: { vi: 'Rau củ quả', en: 'Produce' },
  spice: { vi: 'Gia vị', en: 'Spices' },
  pantry: { vi: 'Đồ khô', en: 'Pantry' },
};

export const KitchenBudgetPanel: React.FC<KitchenBudgetPanelProps> = ({
  store,
  onUpdateBudget,
  language,
}) => {
  const isEn = language === 'en';
  const summary = useMemo(() => summarizeMonthlyFinance(store), [store]);
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState(String(store.monthlyBudgetVnd));

  const saveBudget = () => {
    const val = Math.min(50000000, Math.max(500000, Number(budgetDraft) || store.monthlyBudgetVnd));
    onUpdateBudget(val);
    setEditingBudget(false);
  };

  const overBudget = summary.remainingBudgetVnd < 0;

  return (
    <section
      aria-label={isEn ? 'Monthly kitchen budget and waste savings' : 'Ngân sách bếp và tiết kiệm chống lãng phí'}
      className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wallet className="w-4 h-4 text-amber-600" />
          <h3 className="text-sm font-heading font-semibold text-stone-900 dark:text-stone-50">
            {isEn ? `Kitchen budget (${summary.monthKey})` : `Ngân sách bếp tháng ${summary.monthKey}`}
          </h3>
        </div>

        {editingBudget ? (
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min={500000}
              step={100000}
              value={budgetDraft}
              onChange={(e) => setBudgetDraft(e.target.value)}
              className="w-32 h-8 px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs tabular-nums"
            />
            <button
              type="button"
              onClick={saveBudget}
              className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isEn ? 'Save' : 'Lưu'}</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setBudgetDraft(String(store.monthlyBudgetVnd));
              setEditingBudget(true);
            }}
            className="text-xs font-medium text-stone-600 dark:text-stone-300 hover:text-amber-700 dark:hover:text-amber-300 inline-flex items-center gap-1 transition-colors tabular-nums"
          >
            <span>
              {isEn ? 'Cap: ' : 'Hạn mức: '}
              {summary.monthlyBudgetVnd.toLocaleString('vi-VN')} đ
            </span>
            <Pencil className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Progress bar */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs tabular-nums">
          <span className="font-semibold text-stone-800 dark:text-stone-100">
            {isEn ? 'Spent: ' : 'Đã chi đi chợ: '}
            {summary.totalSpentVnd.toLocaleString('vi-VN')} đ
          </span>
          <span className={overBudget ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-stone-500 dark:text-stone-400'}>
            {overBudget
              ? `${isEn ? 'Over by' : 'Vượt'} ${Math.abs(summary.remainingBudgetVnd).toLocaleString('vi-VN')} đ`
              : `${isEn ? 'Left' : 'Còn lại'} ${summary.remainingBudgetVnd.toLocaleString('vi-VN')} đ`}
          </span>
        </div>
        <div className="h-2 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${
              overBudget ? 'bg-rose-600' : summary.spentPercent >= 80 ? 'bg-amber-500' : 'bg-emerald-600'
            }`}
            style={{ width: `${Math.min(100, summary.spentPercent)}%` }}
          />
        </div>
      </div>

      {/* 2 tangible financial value highlights */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60">
          <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-200">
            <Leaf className="w-3.5 h-3.5" />
            <span>{isEn ? 'Zero-waste food rescued' : 'Giải cứu thực phẩm sắp hết hạn'}</span>
          </div>
          <p className="mt-1 text-base font-semibold text-stone-900 dark:text-stone-50 tabular-nums">
            {summary.rescuedSavingsVnd.toLocaleString('vi-VN')} đ
          </p>
          <p className="text-[11px] text-stone-600 dark:text-stone-400 tabular-nums">
            {isEn
              ? `${summary.rescuedCount} expiring items cooked in time this month`
              : `${summary.rescuedCount} nguyên liệu được nấu kịp trong tháng`}
          </p>
        </div>

        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60">
          <div className="flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-200">
            <PiggyBank className="w-3.5 h-3.5" />
            <span>{isEn ? 'Estimated home-cooking savings' : 'Ước tính tiết kiệm nhờ nấu cơm nhà'}</span>
          </div>
          <p className="mt-1 text-base font-semibold text-stone-900 dark:text-stone-50 tabular-nums">
            {summary.estimatedEatingOutSavingsVnd.toLocaleString('vi-VN')} đ
          </p>
          <p className="text-[11px] text-stone-600 dark:text-stone-400 tabular-nums">
            {isEn
              ? `${summary.homeMealsCount} home meals logged vs ordering out`
              : `${summary.homeMealsCount} bữa cơm nhà đã hoàn tất trong tháng`}
          </p>
        </div>
      </div>

      {/* Aisle spend breakdown when spend > 0 */}
      {summary.totalSpentVnd > 0 && (
        <div className="pt-2 border-t border-stone-100 dark:border-stone-800 flex flex-wrap gap-2">
          {(Object.keys(AISLE_LABELS) as AisleType[])
            .filter((aisle) => summary.byAisle[aisle] > 0)
            .map((aisle) => (
              <span
                key={aisle}
                className="px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 text-[11px] text-stone-700 dark:text-stone-300 tabular-nums"
              >
                {isEn ? AISLE_LABELS[aisle].en : AISLE_LABELS[aisle].vi}:{' '}
                <strong>{summary.byAisle[aisle].toLocaleString('vi-VN')} đ</strong>
              </span>
            ))}
        </div>
      )}
    </section>
  );
};
