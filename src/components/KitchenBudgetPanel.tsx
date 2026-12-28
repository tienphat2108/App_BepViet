import React, { useMemo, useState } from 'react';
import { formatVnd } from '../utils/i18n';
import { Pencil } from 'lucide-react';
import type { AisleType, Language } from '../types';
import { summarizeMonthlyFinance, type KitchenFinanceStore } from '../services/kitchenFinance';

interface KitchenBudgetPanelProps {
  store: KitchenFinanceStore;
  onToggleSpend: (id: string) => void;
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

const MIN_MONTHLY_BUDGET_VND = 500_000;
const MAX_MONTHLY_BUDGET_VND = 50_000_000;

export const KitchenBudgetPanel: React.FC<KitchenBudgetPanelProps> = ({
  store,
  onToggleSpend,
  onUpdateBudget,
  language,
}) => {
  const isEn = language === 'en';
  const summary = useMemo(() => summarizeMonthlyFinance(store), [store]);
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState(String(store.monthlyBudgetVnd));
  const [budgetError, setBudgetError] = useState<string | null>(null);

  const rangeText = `${formatVnd(MIN_MONTHLY_BUDGET_VND, language)} - ${formatVnd(MAX_MONTHLY_BUDGET_VND, language)}`;

  const validateBudget = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) return null;
    if (parsed < MIN_MONTHLY_BUDGET_VND || parsed > MAX_MONTHLY_BUDGET_VND) return null;
    return parsed;
  };

  const saveBudget = (e?: React.FormEvent) => {
    e?.preventDefault();
    const valid = validateBudget(budgetDraft);
    if (valid === null) {
      setBudgetError(
        isEn
          ? `Enter a whole number between ${rangeText}.`
          : `Vui lòng nhập số nguyên trong khoảng ${rangeText}.`
      );
      return;
    }
    setBudgetError(null);
    onUpdateBudget(valid);
    setEditingBudget(false);
  };

  const cancelEditBudget = () => {
    setBudgetDraft(String(store.monthlyBudgetVnd));
    setBudgetError(null);
    setEditingBudget(false);
  };

  const overBudget = summary.remainingBudgetVnd < 0;

  return (
    <section
      aria-label={isEn ? 'Monthly kitchen budget and waste savings' : 'Ngân sách bếp và tiết kiệm chống lãng phí'}
      className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-heading font-semibold text-stone-900 dark:text-stone-50">
          {isEn ? `Kitchen budget (${summary.monthKey})` : `Ngân sách bếp tháng ${summary.monthKey}`}
        </h3>

        {editingBudget ? (
          <form onSubmit={saveBudget} noValidate className="w-full sm:w-auto space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="number"
                min={MIN_MONTHLY_BUDGET_VND}
                max={MAX_MONTHLY_BUDGET_VND}
                step={100000}
                aria-label={isEn ? 'Monthly budget cap (VND)' : 'Hạn mức ngân sách tháng (VND)'}
                aria-describedby="monthly-budget-range-hint"
                aria-invalid={Boolean(budgetError)}
                value={budgetDraft}
                onChange={(e) => {
                  setBudgetDraft(e.target.value);
                  if (budgetError) setBudgetError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    cancelEditBudget();
                  }
                }}
                className={`w-36 min-h-11 sm:min-h-8 px-2.5 rounded-lg border bg-stone-50 dark:bg-stone-800 text-xs tabular-nums focus:outline-none ${
                  budgetError
                    ? 'border-rose-500 dark:border-rose-500 focus:ring-2 focus:ring-rose-500/30'
                    : 'border-stone-300 dark:border-stone-700'
                }`}
              />
              <button
                type="submit"
                className="min-h-11 sm:min-h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center"
              >
                {isEn ? 'Save' : 'Lưu'}
              </button>
              <button
                type="button"
                onClick={cancelEditBudget}
                className="min-h-11 sm:min-h-8 px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-200 text-xs font-medium inline-flex items-center justify-center"
              >
                {isEn ? 'Cancel' : 'Hủy'}
              </button>
            </div>
            <p id="monthly-budget-range-hint" className="text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
              {isEn ? `Valid range: ${rangeText}` : `Khoảng hợp lệ: ${rangeText}`}
            </p>
            {budgetError && (
              <p role="alert" className="text-[11px] font-medium text-rose-600 dark:text-rose-400 tabular-nums">
                {budgetError}
              </p>
            )}
          </form>
        ) : (
          <button
            type="button"
            onClick={() => {
              setBudgetDraft(String(store.monthlyBudgetVnd));
              setBudgetError(null);
              setEditingBudget(true);
            }}
            className="min-h-11 sm:min-h-8 px-2 -mx-2 rounded-lg text-xs font-medium text-stone-600 dark:text-stone-300 hover:text-amber-700 dark:hover:text-amber-300 hover:bg-stone-100/70 dark:hover:bg-stone-800/70 inline-flex items-center gap-1 transition-colors tabular-nums"
          >
            <span>
              {isEn ? 'Cap: ' : 'Hạn mức: '}
              {formatVnd(summary.monthlyBudgetVnd, language)}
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
            {formatVnd(summary.totalSpentVnd, language)}
          </span>
          <span className={overBudget ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-stone-500 dark:text-stone-400'}>
            {overBudget
              ? `${isEn ? 'Over by' : 'Vượt'} ${formatVnd(Math.abs(summary.remainingBudgetVnd), language)}`
              : `${isEn ? 'Left' : 'Còn lại'} ${formatVnd(summary.remainingBudgetVnd, language)}`}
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

      {store.spendRecords.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer py-3 font-semibold">{isEn ? 'Spending history' : 'Lịch sử chi tiêu'}</summary>
          {store.spendRecords.map(record => (
            <div key={record.id} className="flex items-center justify-between gap-3 border-t py-2">
              <div className="min-w-0 break-words">
                <p className={record.voided ? 'line-through' : ''}>{record.date} · {formatVnd(record.amountVnd, language)} · {record.itemCount} {isEn ? 'items' : 'món'}</p>
                <p>{record.note || (isEn ? 'No item details' : 'Không lưu tên món')}</p>
                <small>{record.id}</small>
              </div>
              <button
                type="button"
                className="min-h-11 shrink-0 font-semibold underline"
                onClick={() => onToggleSpend(record.id)}
              >
                {record.voided ? (isEn ? 'Restore' : 'Khôi phục') : (isEn ? 'Void expense' : 'Hủy khoản chi')}
                <span className="sr-only"> {record.note} {record.id}</span>
              </button>
            </div>
          ))}
        </details>
      )}

      {/* 2 tangible financial value highlights */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60">
          <p className="text-xs font-medium text-emerald-800 dark:text-emerald-200">
            {isEn ? 'Zero-waste food rescued' : 'Giải cứu thực phẩm sắp hết hạn'}
          </p>
          <p className="mt-1 text-base font-semibold text-stone-900 dark:text-stone-50 tabular-nums">
            {formatVnd(summary.rescuedSavingsVnd, language)}
          </p>
          <p className="text-[11px] text-stone-600 dark:text-stone-400 tabular-nums">
            {isEn
              ? `${summary.rescuedCount} expiring items cooked in time this month`
              : `${summary.rescuedCount} nguyên liệu được nấu kịp trong tháng`}
          </p>
        </div>

        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60">
          <p className="text-xs font-medium text-amber-800 dark:text-amber-200">
            {isEn ? 'Estimated home-cooking savings' : 'Ước tính tiết kiệm nhờ nấu cơm nhà'}
          </p>
          <p className="mt-1 text-base font-semibold text-stone-900 dark:text-stone-50 tabular-nums">
            {formatVnd(summary.estimatedEatingOutSavingsVnd, language)}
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
                <strong>{formatVnd(summary.byAisle[aisle], language)}</strong>
              </span>
            ))}
        </div>
      )}
    </section>
  );
};
