import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { CustomSelect } from './ui/CustomSelect';
import { useModalA11y } from '../hooks/useModalA11y';
import type { Language } from '../types';
import {
  COOKING_TIMER_PRESETS,
  INGREDIENT_DENSITIES,
  KITCHEN_UNIT_LABELS,
  SPICE_SUBSTITUTIONS,
  STORAGE_GUIDES,
  convertKitchenMeasure,
  convertTemperature,
  type KitchenUnit,
} from '../utils/kitchenHandbook';

interface KitchenHandbookModalProps {
  open: boolean;
  onClose: () => void;
  onStartTimer: (label: string, seconds: number) => void;
  language: Language;
}

const UNIT_KEYS: KitchenUnit[] = ['g', 'ml', 'tsp', 'tbsp', 'bowl', 'cup', 'oz'];

export const KitchenHandbookModal: React.FC<KitchenHandbookModalProps> = ({
  open,
  onClose,
  onStartTimer,
  language,
}) => {
  const isEn = language === 'en';
  useModalA11y(open, onClose);

  const [tab, setTab] = useState<'convert' | 'timers' | 'tips'>('convert');
  const [amount, setAmount] = useState('1');
  const [fromUnit, setFromUnit] = useState<KitchenUnit>('cup');
  const [toUnit, setToUnit] = useState<KitchenUnit>('g');
  const [ingredientId, setIngredientId] = useState('flour');

  const [tempInput, setTempInput] = useState('200');
  const [tempScale, setTempScale] = useState<'C' | 'F'>('C');
  const [startedId, setStartedId] = useState<string | null>(null);

  const convertedValue = useMemo(() => {
    const parsed = Number(amount.replace(',', '.'));
    return convertKitchenMeasure(Number.isFinite(parsed) ? parsed : 0, fromUnit, toUnit, ingredientId);
  }, [amount, fromUnit, toUnit, ingredientId]);

  const tempResult = useMemo(() => {
    const parsed = Number(tempInput.replace(',', '.'));
    return convertTemperature(Number.isFinite(parsed) ? parsed : 180, tempScale);
  }, [tempInput, tempScale]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end lg:items-stretch lg:justify-end bg-stone-950/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Kitchen Handbook & Unit Converter' : 'Sổ tay mẹo bếp và quy đổi định lượng'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full lg:max-w-xl max-h-[88vh] lg:max-h-none lg:h-full flex flex-col rounded-t-3xl lg:rounded-t-none lg:rounded-l-3xl bg-[#FAF8F4] dark:bg-[#161412] border-t lg:border-t-0 lg:border-l border-stone-200 dark:border-stone-800 shadow-2xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-lg sm:text-xl font-heading font-semibold text-stone-900 dark:text-stone-50">
              {isEn ? 'Kitchen Handbook & Converter' : 'Sổ Tay Mẹo Bếp & Quy Đổi'}
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              {isEn
                ? '100% offline kitchen unit converter, air-fryer timers, substitutions and storage guide.'
                : 'Quy đổi theo tỷ trọng nguyên liệu thật, bảng bấm giờ nồi chiên/luộc và mẹo thay thế gia vị (100% ngoại tuyến).'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close handbook' : 'Đóng sổ tay mẹo bếp'}
            className="w-9 h-9 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 inline-flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="px-5 sm:px-6 pt-3 border-b border-stone-200 dark:border-stone-800 flex items-center gap-2 shrink-0" role="tablist">
          {(
            [
              { id: 'convert', vi: 'Quy đổi & Nhiệt độ', en: 'Convert & Temp' },
              { id: 'timers', vi: 'Bảng bấm giờ nhanh', en: 'Quick Timers' },
              { id: 'tips', vi: 'Thay thế & Bảo quản', en: 'Swaps & Storage' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`pb-2.5 px-2 text-xs sm:text-sm font-semibold border-b-2 transition-colors ${
                tab === item.id
                  ? 'border-stone-900 dark:border-stone-100 text-stone-900 dark:text-stone-50'
                  : 'border-transparent text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
              }`}
            >
              {isEn ? item.en : item.vi}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {tab === 'convert' && (
            <>
              <section className="rounded-2xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200 dark:border-stone-800 p-4 sm:p-5 space-y-4">
                <h3 className="text-sm font-heading font-semibold text-stone-900 dark:text-stone-100">
                  {isEn ? 'Ingredient-aware unit converter' : 'Quy đổi định lượng theo từng nguyên liệu'}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1 text-xs">
                    <span className="block font-medium text-stone-600 dark:text-stone-400">
                      {isEn ? 'Ingredient' : 'Loại nguyên liệu'}
                    </span>
                    <CustomSelect
                      ariaLabel={isEn ? 'Ingredient' : 'Loại nguyên liệu'}
                      size="sm"
                      value={ingredientId}
                      onChange={setIngredientId}
                      options={INGREDIENT_DENSITIES.map((d) => ({
                        value: d.id,
                        label: isEn ? d.labelEn : d.labelVi,
                      }))}
                      buttonClassName="h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-medium text-stone-900 dark:text-stone-100"
                    />
                  </div>

                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-stone-600 dark:text-stone-400">
                      {isEn ? 'Amount' : 'Số lượng'}
                    </span>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 tabular-nums"
                    />
                  </label>

                  <div className="space-y-1 text-xs">
                    <span className="block font-medium text-stone-600 dark:text-stone-400">
                      {isEn ? 'From unit' : 'Từ đơn vị'}
                    </span>
                    <CustomSelect<KitchenUnit>
                      ariaLabel={isEn ? 'From unit' : 'Từ đơn vị'}
                      size="sm"
                      value={fromUnit}
                      onChange={setFromUnit}
                      options={UNIT_KEYS.map((u) => ({
                        value: u,
                        label: isEn ? KITCHEN_UNIT_LABELS[u].en : KITCHEN_UNIT_LABELS[u].vi,
                      }))}
                      buttonClassName="h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-medium text-stone-900 dark:text-stone-100"
                    />
                  </div>

                  <div className="space-y-1 text-xs">
                    <span className="block font-medium text-stone-600 dark:text-stone-400">
                      {isEn ? 'To unit' : 'Sang đơn vị'}
                    </span>
                    <CustomSelect<KitchenUnit>
                      ariaLabel={isEn ? 'To unit' : 'Sang đơn vị'}
                      size="sm"
                      value={toUnit}
                      onChange={setToUnit}
                      options={UNIT_KEYS.map((u) => ({
                        value: u,
                        label: isEn ? KITCHEN_UNIT_LABELS[u].en : KITCHEN_UNIT_LABELS[u].vi,
                      }))}
                      buttonClassName="h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-medium text-stone-900 dark:text-stone-100"
                    />
                  </div>
                </div>

                <div className="rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 px-4 py-3 flex items-baseline justify-between gap-2 tabular-nums">
                  <span className="text-xs text-stone-500 dark:text-stone-400">
                    {isEn ? 'Converted result' : 'Kết quả quy đổi'}
                  </span>
                  <span className="text-xl font-heading font-semibold text-stone-900 dark:text-stone-50">
                    {convertedValue.toLocaleString('vi-VN')} {toUnit}
                  </span>
                </div>
              </section>

              <section className="rounded-2xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200 dark:border-stone-800 p-4 sm:p-5 space-y-4">
                <h3 className="text-sm font-heading font-semibold text-stone-900 dark:text-stone-100">
                  {isEn ? 'Oven & Air-Fryer temperature' : 'Nhiệt độ lò nướng & Nồi chiên không dầu'}
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    value={tempInput}
                    onChange={(e) => setTempInput(e.target.value)}
                    aria-label={isEn ? 'Temperature value' : 'Giá trị nhiệt độ'}
                    className="w-28 h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm text-stone-900 dark:text-stone-100 tabular-nums"
                  />
                  <div className="inline-flex p-1 rounded-xl bg-stone-200/70 dark:bg-stone-800">
                    {(['C', 'F'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        aria-pressed={tempScale === s}
                        onClick={() => setTempScale(s)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                          tempScale === s
                            ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                            : 'text-stone-600 dark:text-stone-300'
                        }`}
                      >
                        °{s}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2.5 text-center tabular-nums">
                  <div className="rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-3">
                    <span className="block text-[11px] text-stone-500">Độ C</span>
                    <span className="text-lg font-semibold text-stone-900 dark:text-stone-50">{tempResult.celsius}°C</span>
                  </div>
                  <div className="rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-3">
                    <span className="block text-[11px] text-stone-500">Độ F</span>
                    <span className="text-lg font-semibold text-stone-900 dark:text-stone-50">{tempResult.fahrenheit}°F</span>
                  </div>
                  <div className="rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-3">
                    <span className="block text-[11px] text-amber-700 dark:text-amber-400">Nồi chiên KD</span>
                    <span className="text-lg font-semibold text-stone-900 dark:text-stone-50">~{tempResult.airFryerCelsius}°C</span>
                  </div>
                </div>
              </section>
            </>
          )}

          {tab === 'timers' && (
            <div className="space-y-2.5">
              {COOKING_TIMER_PRESETS.map((preset) => (
                <div
                  key={preset.id}
                  className="rounded-2xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200 dark:border-stone-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                        {isEn ? preset.nameEn : preset.nameVi}
                      </span>
                      <span className="text-xs font-medium text-amber-700 dark:text-amber-400 tabular-nums">
                        {preset.minutes} {isEn ? 'mins' : 'phút'}
                        {preset.tempC ? ` · ${preset.tempC}°C` : ''}
                      </span>
                    </div>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                      {isEn ? preset.detailEn : preset.detailVi}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onStartTimer(isEn ? preset.nameEn : preset.nameVi, preset.minutes * 60);
                      setStartedId(preset.id);
                      window.setTimeout(() => setStartedId(null), 2000);
                    }}
                    className="h-8 px-3 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold hover:opacity-90 shrink-0"
                  >
                    {startedId === preset.id
                      ? (isEn ? 'Timer running' : 'Đã bấm giờ')
                      : (isEn ? 'Start timer' : 'Bấm giờ ngay')}
                  </button>
                </div>
              ))}
            </div>
          )}

          {tab === 'tips' && (
            <div className="space-y-6">
              <section className="space-y-2.5">
                <h3 className="text-sm font-heading font-semibold text-stone-900 dark:text-stone-100">
                  {isEn ? 'Quick ingredient substitutions' : 'Thay thế gia vị khi hết đột xuất'}
                </h3>
                <div className="divide-y divide-stone-200/80 dark:divide-stone-800 rounded-2xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/40">
                  {SPICE_SUBSTITUTIONS.map((item) => (
                    <div key={item.missingVi} className="p-3.5 text-xs space-y-0.5">
                      <p className="font-semibold text-stone-900 dark:text-stone-100">
                        {isEn ? item.missingEn : item.missingVi} → {isEn ? item.substituteEn : item.substituteVi}
                      </p>
                      <p className="text-stone-500 dark:text-stone-400">
                        {isEn ? item.ratioEn : item.ratioVi}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="space-y-2.5">
                <h3 className="text-sm font-heading font-semibold text-stone-900 dark:text-stone-100">
                  {isEn ? 'Freshness & storage reference' : 'Thời gian bảo quản thực phẩm chuẩn'}
                </h3>
                <div className="divide-y divide-stone-200/80 dark:divide-stone-800 rounded-2xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/40">
                  {STORAGE_GUIDES.map((g) => (
                    <div key={g.itemVi} className="p-3.5 text-xs space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-stone-900 dark:text-stone-100">
                          {isEn ? g.itemEn : g.itemVi}
                        </span>
                        <span className="text-[11px] text-stone-600 dark:text-stone-300 tabular-nums">
                          {isEn ? 'Fridge:' : 'Ngăn mát:'} {isEn ? g.fridgeEn : g.fridgeVi} · {isEn ? 'Freezer:' : 'Đông:'} {isEn ? g.freezerEn : g.freezerVi}
                        </span>
                      </div>
                      <p className="text-sm text-stone-700 dark:text-stone-200">{isEn ? g.tipEn : g.tipVi}</p>
                      {g.source && <p className="text-xs underline">
                        <a href={g.source} target="_blank" rel="noreferrer">{g.source.includes('usda') ? 'USDA' : isEn ? 'FSA · Rice' : 'FSA · Cơm'}</a>
                        {' · '}<a href="https://www.food.gov.uk/print/pdf/node/7611#page=3" target="_blank" rel="noreferrer">FSA · {isEn ? 'Leftovers' : 'Thức ăn còn dư'}</a>
                      </p>}
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
