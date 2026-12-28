import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import {
  COOKING_APPLIANCES,
  convertApplianceCooking,
  filterDishRescues,
  type CookingAppliance,
  type RescueCategory,
} from '../utils/dishRescue';

interface KitchenHandbookModalProps {
  open: boolean;
  onClose: () => void;
  onStartTimer: (label: string, seconds: number) => void;
  language: Language;
}

const UNIT_KEYS: KitchenUnit[] = ['g', 'ml', 'tsp', 'tbsp', 'bowl', 'cup', 'oz'];

const HANDBOOK_TABS = [
  { id: 'convert', vi: 'Quy đổi & Nhiệt độ', en: 'Convert & Temp' },
  { id: 'timers', vi: 'Bảng bấm giờ nhanh', en: 'Quick Timers' },
  { id: 'rescue', vi: 'Cứu món & Thiết bị', en: 'Rescue & Devices' },
  { id: 'tips', vi: 'Thay thế & Bảo quản', en: 'Swaps & Storage' },
] as const;

type HandbookTabId = (typeof HANDBOOK_TABS)[number]['id'];

function parseNumericInput(raw: string): number {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized) return Number.NaN;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

export const KitchenHandbookModal: React.FC<KitchenHandbookModalProps> = ({
  open,
  onClose,
  onStartTimer,
  language,
}) => {
  const isEn = language === 'en';
  useModalA11y(open, onClose);

  const [tab, setTab] = useState<HandbookTabId>('convert');
  const [amount, setAmount] = useState('1');
  const [fromUnit, setFromUnit] = useState<KitchenUnit>('cup');
  const [toUnit, setToUnit] = useState<KitchenUnit>('g');
  const [ingredientId, setIngredientId] = useState('flour');

  const [tempInput, setTempInput] = useState('200');
  const [tempScale, setTempScale] = useState<'C' | 'F'>('C');
  const [startedTimers, setStartedTimers] = useState<Record<string, boolean>>({});
  const startedTimersRef = useRef<Record<string, number>>({});
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const timersMap = startedTimersRef.current;
    return () => {
      Object.values(timersMap).forEach((timerId) => window.clearTimeout(timerId));
    };
  }, []);

  const triggerHandbookTimer = (id: string, label: string, seconds: number) => {
    if (startedTimersRef.current[id]) return;
    onStartTimer(label, seconds);
    setStartedTimers((prev) => ({ ...prev, [id]: true }));
    startedTimersRef.current[id] = window.setTimeout(() => {
      delete startedTimersRef.current[id];
      setStartedTimers((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }, 2000);
  };

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex = -1;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % HANDBOOK_TABS.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + HANDBOOK_TABS.length) % HANDBOOK_TABS.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = HANDBOOK_TABS.length - 1;
    if (nextIndex < 0) return;
    event.preventDefault();
    setTab(HANDBOOK_TABS[nextIndex].id);
    tabRefs.current[nextIndex]?.focus();
  };

  const [fromAppliance, setFromAppliance] = useState<CookingAppliance>('oven');
  const [toAppliance, setToAppliance] = useState<CookingAppliance>('air_fryer');
  const [applianceMinutes, setApplianceMinutes] = useState('30');
  const [applianceTemp, setApplianceTemp] = useState('200');
  const [rescueQuery, setRescueQuery] = useState('');
  const [rescueCategory, setRescueCategory] = useState<RescueCategory | 'all'>('all');

  const convertedValue = useMemo(
    () => convertKitchenMeasure(parseNumericInput(amount), fromUnit, toUnit, ingredientId),
    [amount, fromUnit, toUnit, ingredientId],
  );

  const tempResult = useMemo(
    () => convertTemperature(parseNumericInput(tempInput), tempScale),
    [tempInput, tempScale],
  );

  const applianceResult = useMemo(() => {
    const mins = parseNumericInput(applianceMinutes);
    if (!Number.isFinite(mins) || mins < 1 || mins > 600) return null;
    const usesTemp = COOKING_APPLIANCES.find((a) => a.id === fromAppliance)?.usesTempC ?? false;
    const temp = parseNumericInput(applianceTemp);
    if (usesTemp && (!Number.isFinite(temp) || temp < 60 || temp > 260)) return null;
    return convertApplianceCooking({
      from: fromAppliance,
      to: toAppliance,
      minutes: mins,
      tempC: Number.isFinite(temp) ? temp : 180,
    });
  }, [fromAppliance, toAppliance, applianceMinutes, applianceTemp]);

  const fromUsesTemp = useMemo(
    () => COOKING_APPLIANCES.find((a) => a.id === fromAppliance)?.usesTempC ?? false,
    [fromAppliance]
  );

  const filteredRescues = useMemo(
    () => filterDishRescues({ query: rescueQuery, category: rescueCategory }),
    [rescueQuery, rescueCategory]
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end lg:items-stretch lg:justify-end bg-stone-950/55 backdrop-blur-xs overscroll-contain"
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
            className="min-w-11 min-h-11 sm:min-w-9 sm:min-h-9 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 inline-flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="px-5 sm:px-6 pt-2 border-b border-stone-200 dark:border-stone-800 flex items-center gap-1 overflow-x-auto shrink-0" role="tablist">
          {HANDBOOK_TABS.map((item, idx) => (
            <button
              key={item.id}
              id={`handbook-tab-${item.id}`}
              aria-controls={`handbook-panel-${item.id}`}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              tabIndex={tab === item.id ? 0 : -1}
              onClick={() => setTab(item.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`min-h-11 sm:min-h-10 px-2.5 inline-flex items-center text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap transition-colors ${
                tab === item.id
                  ? 'border-stone-900 dark:border-stone-100 text-stone-900 dark:text-stone-50'
                  : 'border-transparent text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
              }`}
            >
              {isEn ? item.en : item.vi}
            </button>
          ))}
        </div>

        <div
          id={`handbook-panel-${tab}`}
          role="tabpanel"
          aria-labelledby={`handbook-tab-${tab}`}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-6"
        >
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
                      buttonClassName="h-11 sm:h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-medium text-stone-900 dark:text-stone-100"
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
                      aria-invalid={convertedValue === null}
                      onChange={(e) => setAmount(e.target.value)}
                      className="w-full h-11 sm:h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 tabular-nums"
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
                      buttonClassName="h-11 sm:h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-medium text-stone-900 dark:text-stone-100"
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
                      buttonClassName="h-11 sm:h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-medium text-stone-900 dark:text-stone-100"
                    />
                  </div>
                </div>

                {convertedValue !== null ? (
                  <div className="rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 px-4 py-3 flex items-baseline justify-between gap-2 tabular-nums">
                    <span className="text-xs text-stone-500 dark:text-stone-400">
                      {isEn ? 'Converted result' : 'Kết quả quy đổi'}
                    </span>
                    <span className="text-xl font-heading font-semibold text-stone-900 dark:text-stone-50">
                      {convertedValue.toLocaleString(isEn ? 'en-US' : 'vi-VN')} {toUnit}
                    </span>
                  </div>
                ) : (
                  <p
                    role="alert"
                    className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
                  >
                    {isEn
                      ? 'Please enter a valid non-negative number within range to convert.'
                      : 'Vui lòng nhập số không âm hợp lệ trong giới hạn để quy đổi.'}
                  </p>
                )}
              </section>

              <section className="rounded-2xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200 dark:border-stone-800 p-4 sm:p-5 space-y-4">
                <h3 className="text-sm font-heading font-semibold text-stone-900 dark:text-stone-100">
                  {isEn ? 'Oven & Air-Fryer temperature' : 'Nhiệt độ lò nướng & Nồi chiên không dầu'}
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    value={tempInput}
                    aria-invalid={tempResult === null}
                    onChange={(e) => setTempInput(e.target.value)}
                    aria-label={isEn ? 'Temperature value' : 'Giá trị nhiệt độ'}
                    className="w-28 h-11 sm:h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm text-stone-900 dark:text-stone-100 tabular-nums"
                  />
                  <div className="inline-flex p-1 rounded-xl bg-stone-200/70 dark:bg-stone-800">
                    {(['C', 'F'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        aria-pressed={tempScale === s}
                        onClick={() => setTempScale(s)}
                        className={`min-w-11 min-h-11 sm:min-w-9 sm:min-h-8 px-3 py-1 rounded-lg text-xs font-semibold ${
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
                {tempResult !== null ? (
                  <div className="grid grid-cols-3 gap-2.5 text-center tabular-nums">
                    <div className="rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-3">
                      <span className="block text-[11px] text-stone-500">{isEn ? 'Celsius' : 'Độ C'}</span>
                      <span className="text-lg font-semibold text-stone-900 dark:text-stone-50">{tempResult.celsius}°C</span>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-3">
                      <span className="block text-[11px] text-stone-500">{isEn ? 'Fahrenheit' : 'Độ F'}</span>
                      <span className="text-lg font-semibold text-stone-900 dark:text-stone-50">{tempResult.fahrenheit}°F</span>
                    </div>
                    <div className="rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-3">
                      <span className="block text-[11px] text-amber-700 dark:text-amber-400">{isEn ? 'Air Fryer' : 'Nồi chiên KD'}</span>
                      <span className="text-lg font-semibold text-stone-900 dark:text-stone-50">~{tempResult.airFryerCelsius}°C</span>
                    </div>
                  </div>
                ) : (
                  <p
                    role="alert"
                    className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
                  >
                    {isEn
                      ? 'Please enter a valid temperature (e.g. 180 or -10).'
                      : 'Vui lòng nhập nhiệt độ hợp lệ (ví dụ: 180 hoặc -10).'}
                  </p>
                )}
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
                    disabled={Boolean(startedTimers[preset.id])}
                    onClick={() => triggerHandbookTimer(preset.id, isEn ? preset.nameEn : preset.nameVi, preset.minutes * 60)}
                    className="min-h-11 sm:min-h-8 px-3.5 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold hover:opacity-90 disabled:opacity-65 shrink-0"
                  >
                    {startedTimers[preset.id]
                      ? (isEn ? 'Timer running' : 'Đã bấm giờ')
                      : (isEn ? 'Start timer' : 'Bấm giờ ngay')}
                  </button>
                </div>
              ))}
            </div>
          )}

          {tab === 'rescue' && (
            <div className="space-y-6">
              <section className="rounded-2xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200 dark:border-stone-800 p-4 sm:p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-heading font-semibold text-stone-900 dark:text-stone-100">
                    {isEn ? 'Cooking Appliance Adapter' : 'Chuyển đổi thiết bị nấu ăn'}
                  </h3>
                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                    {isEn
                      ? 'Adapt recipe time & heat when cooking with an air fryer, pan, pressure cooker, or rice cooker.'
                      : 'Quy đổi thời gian và mức nhiệt khi bạn nấu bằng thiết bị sẵn có ở nhà thay vì thiết bị trong công thức.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1 text-xs">
                    <span className="block font-medium text-stone-600 dark:text-stone-400">
                      {isEn ? 'Recipe appliance' : 'Thiết bị công thức gốc'}
                    </span>
                    <CustomSelect<CookingAppliance>
                      ariaLabel={isEn ? 'Recipe appliance' : 'Thiết bị công thức gốc'}
                      size="sm"
                      value={fromAppliance}
                      onChange={setFromAppliance}
                      options={COOKING_APPLIANCES.map((a) => ({
                        value: a.id,
                        label: isEn ? a.labelEn : a.labelVi,
                      }))}
                      buttonClassName="h-11 sm:h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-medium text-stone-900 dark:text-stone-100"
                    />
                  </div>

                  <div className="space-y-1 text-xs">
                    <span className="block font-medium text-stone-600 dark:text-stone-400">
                      {isEn ? 'Your appliance' : 'Thiết bị nhà bạn'}
                    </span>
                    <CustomSelect<CookingAppliance>
                      ariaLabel={isEn ? 'Your appliance' : 'Thiết bị nhà bạn'}
                      size="sm"
                      value={toAppliance}
                      onChange={setToAppliance}
                      options={COOKING_APPLIANCES.map((a) => ({
                        value: a.id,
                        label: isEn ? a.labelEn : a.labelVi,
                      }))}
                      buttonClassName="h-11 sm:h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-medium text-stone-900 dark:text-stone-100"
                    />
                  </div>

                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-stone-600 dark:text-stone-400">
                      {isEn ? 'Original time (mins)' : 'Thời gian gốc (phút)'}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={600}
                      value={applianceMinutes}
                      onChange={(e) => setApplianceMinutes(e.target.value)}
                      className="w-full h-11 sm:h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 tabular-nums"
                    />
                  </label>

                  {fromUsesTemp && (
                    <label className="space-y-1 text-xs">
                      <span className="font-medium text-stone-600 dark:text-stone-400">
                        {isEn ? 'Original temp (°C)' : 'Nhiệt độ gốc (°C)'}
                      </span>
                      <input
                        type="number"
                        min={60}
                        max={260}
                        value={applianceTemp}
                        onChange={(e) => setApplianceTemp(e.target.value)}
                        className="w-full h-11 sm:h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 tabular-nums"
                      />
                    </label>
                  )}
                </div>

                {applianceResult ? (
                  <div className="rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="tabular-nums">
                        <span className="text-lg font-heading font-semibold text-stone-900 dark:text-stone-50">
                          ~{applianceResult.targetMinutes} {isEn ? 'mins' : 'phút'}
                        </span>
                        <span className="ml-2 text-xs font-semibold text-amber-700 dark:text-amber-400">
                          {isEn ? applianceResult.heatLevelEn : applianceResult.heatLevelVi}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(startedTimers['appliance-adapter'])}
                        onClick={() => {
                          const targetMeta = COOKING_APPLIANCES.find((a) => a.id === toAppliance);
                          const label = targetMeta
                            ? isEn
                              ? targetMeta.labelEn
                              : targetMeta.labelVi
                            : 'Bếp';
                          triggerHandbookTimer('appliance-adapter', label, applianceResult.targetMinutes * 60);
                        }}
                        className="min-h-11 sm:min-h-8 px-3.5 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold hover:opacity-90 disabled:opacity-65 shrink-0"
                      >
                        {startedTimers['appliance-adapter']
                          ? isEn
                            ? 'Timer running'
                            : 'Đã bấm giờ'
                          : isEn
                            ? 'Start timer'
                            : 'Bấm giờ này'}
                      </button>
                    </div>
                    <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                      {isEn ? applianceResult.noteEn : applianceResult.noteVi}
                    </p>
                  </div>
                ) : (
                  <p
                    role="alert"
                    className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
                  >
                    {isEn
                      ? 'Please enter valid time (1-600 mins) and temperature (60-260°C).'
                      : 'Vui lòng nhập thời gian hợp lệ (1-600 phút) và nhiệt độ (60-260°C).'}
                  </p>
                )}
              </section>

              <section className="space-y-3">
                <div className="space-y-2">
                  <h3 className="text-sm font-heading font-semibold text-stone-900 dark:text-stone-100">
                    {isEn ? 'Emergency Dish Rescue' : 'Bác sĩ cứu món khẩn cấp'}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="search"
                      value={rescueQuery}
                      onChange={(e) => setRescueQuery(e.target.value)}
                      placeholder={isEn ? 'Search issue: salty, spicy, sticking...' : 'Tìm lỗi: quá mặn, dính chảo, cơm nhão...'}
                      aria-label={isEn ? 'Search cooking issue' : 'Tìm lỗi nấu ăn cần cứu'}
                      className="flex-1 min-w-[180px] h-11 sm:h-9 px-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs text-stone-900 dark:text-stone-100"
                    />
                    <div className="inline-flex p-1 rounded-xl bg-stone-200/70 dark:bg-stone-800">
                      {(
                        [
                          { id: 'all', vi: 'Tất cả', en: 'All' },
                          { id: 'taste', vi: 'Lệch vị', en: 'Taste' },
                          { id: 'texture', vi: 'Lửa & kết cấu', en: 'Texture' },
                        ] as const
                      ).map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          aria-pressed={rescueCategory === cat.id}
                          onClick={() => setRescueCategory(cat.id)}
                          className={`min-h-11 sm:min-h-8 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                            rescueCategory === cat.id
                              ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                              : 'text-stone-600 dark:text-stone-300'
                          }`}
                        >
                          {isEn ? cat.en : cat.vi}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {filteredRescues.length === 0 ? (
                  <p className="text-xs text-stone-500 dark:text-stone-400 rounded-2xl border border-dashed border-stone-300 dark:border-stone-700 p-4 text-center">
                    {isEn ? 'No matching rescue tip found.' : 'Chưa tìm thấy tình huống phù hợp với từ khóa này.'}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {filteredRescues.map((guide) => (
                      <article
                        key={guide.id}
                        className="rounded-2xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200 dark:border-stone-800 p-3.5 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="font-semibold text-stone-900 dark:text-stone-100">
                            {isEn ? guide.symptomEn : guide.symptomVi}
                          </h4>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-stone-200/80 dark:bg-stone-800 text-stone-700 dark:text-stone-300 shrink-0">
                            {guide.category === 'taste'
                              ? isEn
                                ? 'Taste fix'
                                : 'Cân vị'
                              : isEn
                                ? 'Heat & texture'
                                : 'Lửa & kết cấu'}
                          </span>
                        </div>
                        <ul className="list-disc pl-4 space-y-1 text-stone-700 dark:text-stone-300">
                          {(isEn ? guide.quickFixesEn : guide.quickFixesVi).map((fix, i) => (
                            <li key={i}>{fix}</li>
                          ))}
                        </ul>
                        <p className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50/90 dark:bg-amber-950/40 rounded-lg px-2.5 py-1.5">
                          <strong>{isEn ? 'Avoid: ' : 'Tránh làm: '}</strong>
                          {isEn ? guide.avoidEn : guide.avoidVi}
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </section>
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
