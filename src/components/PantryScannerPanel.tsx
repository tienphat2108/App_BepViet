import React, { useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { FoodItem, Language, PantryItem, ShoppingItem } from '../types';
import { formatVnd } from '../utils/i18n';
import { analyzeFoodPhoto, FoodVisionError, prepareFoodImage } from '../services/foodVision';
import { updateConsentPurposes } from '../data/privacy';
import { normalizeIngredientName, validShoppingQuantity } from '../utils/shopping';
import {
  draftsToPantryAndSpend,
  extractDeclaredReceiptTotalVnd,
  foodItemToScanDraft,
  parseReceiptOrFridgeText,
  visionAnalysisToScanDrafts,
  type ScannedPantryDraft,
} from '../utils/pantryScan';
import { BarcodeScannerModal } from './BarcodeScannerModal';

interface PantryScannerPanelProps {
  language: Language;
  onImportPantryItems: (items: PantryItem[]) => void;
  onRecordReceiptSpend?: (items: ShoppingItem[]) => void;
}

export const PantryScannerPanel: React.FC<PantryScannerPanelProps> = ({
  language,
  onImportPantryItems,
  onRecordReceiptSpend,
}) => {
  const isEn = language === 'en';
  const [open, setOpen] = useState(false);
  const [barcodeModalOpen, setBarcodeModalOpen] = useState(false);
  const [inputMode, setInputMode] = useState<'photo' | 'text'>('text');
  const [photoKind, setPhotoKind] = useState<'pantry' | 'receipt'>('receipt');
  const [consent, setConsent] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [rawText, setRawText] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<ScannedPantryDraft[]>([]);
  const [declaredTotalVnd, setDeclaredTotalVnd] = useState<number | null>(null);
  const [parsedSource, setParsedSource] = useState<
    { mode: 'text'; rawText: string } | { mode: 'photo'; fileSig: string } | null
  >(null);
  const [recordSpend, setRecordSpend] = useState(true);

  const currentPhotoSig = selectedFile
    ? `${selectedFile.name}:${selectedFile.size}:${selectedFile.lastModified}:${photoKind}`
    : null;
  const isSourceStale = Boolean(
    drafts.length > 0 &&
      parsedSource &&
      ((parsedSource.mode === 'text' && (inputMode !== 'text' || rawText !== parsedSource.rawText)) ||
        (parsedSource.mode === 'photo' && (inputMode !== 'photo' || currentPhotoSig !== parsedSource.fileSig))),
  );

  const selectedCount = useMemo(() => drafts.filter((d) => d.selected).length, [drafts]);
  const invalidRow = drafts.findIndex(d => d.selected && (!d.name.trim() || !validShoppingQuantity(d.quantity)));
  const totalSpendVnd = useMemo(
    () => drafts.filter((d) => d.selected).reduce((sum, d) => sum + (d.priceVnd || 0), 0),
    [drafts],
  );
  const totalDiffVnd = declaredTotalVnd !== null ? totalSpendVnd - declaredTotalVnd : 0;

  const handleAnalyzePhoto = async () => {
    setErrorMsg(null);
    setNoticeMsg(null);
    if (!selectedFile) {
      setErrorMsg(isEn ? 'Select a fridge or receipt photo first.' : 'Hãy chọn ảnh tủ lạnh hoặc hóa đơn trước.');
      return;
    }
    if (!consent) {
      setErrorMsg(
        isEn
          ? 'Please confirm consent before sending the photo to AI.'
          : 'Vui lòng tích đồng ý gửi ảnh (đã gỡ EXIF/GPS) tới dịch vụ AI.',
      );
      return;
    }
    setBusy(true);
    try {
      updateConsentPurposes({ aiPhotoAnalysis: true });
      const dataUrl = await prepareFoodImage(selectedFile);
      const analysis = await analyzeFoodPhoto(dataUrl, true, photoKind);
      const parsed = visionAnalysisToScanDrafts(analysis);
      if (parsed.length === 0) {
        setDrafts([]);
        setDeclaredTotalVnd(null);
        setParsedSource(null);
        setErrorMsg(
          isEn
            ? 'No food ingredients were clearly detected. Try a clearer photo or paste text.'
            : 'Không nhận diện rõ nguyên liệu nào trong ảnh. Thử ảnh sáng hơn hoặc chuyển sang dán hóa đơn.',
        );
      } else {
        setDrafts(parsed);
        setDeclaredTotalVnd(null);
        setParsedSource(currentPhotoSig ? { mode: 'photo', fileSig: currentPhotoSig } : null);
      }
    } catch (err) {
      setDrafts([]);
      setDeclaredTotalVnd(null);
      setParsedSource(null);
      if (err instanceof FoodVisionError && err.code === 'not_configured') {
        setErrorMsg(
          isEn
            ? 'AI photo scan is not enabled on this server yet. Switch to "Paste receipt / list" to import instantly offline.'
            : 'Quét ảnh AI chưa bật khóa máy chủ. Bạn có thể chuyển sang tab "Dán hóa đơn / ghi chú" để nhập nhanh ngoại tuyến.',
        );
      } else {
        setErrorMsg((err as Error).message || (isEn ? 'Failed to analyze photo.' : 'Không phân tích được ảnh.'));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleParseText = () => {
    setErrorMsg(null);
    setNoticeMsg(null);
    const parsed = parseReceiptOrFridgeText(rawText);
    if (parsed.length === 0) {
      setDrafts([]);
      setDeclaredTotalVnd(null);
      setParsedSource(null);
      setErrorMsg(
        isEn
          ? 'Could not find any ingredients. Enter one item per line, e.g. "Pork belly 500g 85000".'
          : 'Chưa tách được nguyên liệu nào. Nhập mỗi món một dòng, ví dụ: "Thịt ba chỉ 500g 85.000đ".',
      );
      return;
    }
    setDrafts(parsed);
    setDeclaredTotalVnd(extractDeclaredReceiptTotalVnd(rawText));
    setParsedSource({ mode: 'text', rawText });
  };

  const handleBarcodeFound = (food: FoodItem) => {
    setBarcodeModalOpen(false);
    setOpen(true);
    setErrorMsg(null);
    const nextDraft = foodItemToScanDraft(food);
    setDrafts((prev) => {
      const nextKey = normalizeIngredientName(nextDraft.name);
      if (prev.some((d) => normalizeIngredientName(d.name) === nextKey)) return prev;
      return [nextDraft, ...prev];
    });
    setNoticeMsg(
      isEn
        ? `Scanned "${nextDraft.name}". Review or scan more items, then import to Fridge.`
        : `Đã quét mã vạch "${nextDraft.name}". Bạn có thể quét thêm món khác rồi bấm Nhập vào Tủ lạnh.`,
    );
  };

  const handleConfirmImport = () => {
    if (invalidRow >= 0 || isSourceStale) return;
    const { pantryItems, spendItems, totalSpendVnd: spend } = draftsToPantryAndSpend(drafts);
    if (pantryItems.length === 0) return;

    onImportPantryItems(pantryItems);
    if (recordSpend && spendItems.length > 0 && onRecordReceiptSpend) {
      onRecordReceiptSpend(spendItems);
    }

    setNoticeMsg(
      isEn
        ? `Imported ${pantryItems.length} items to Virtual Fridge${recordSpend && spend > 0 ? ` and logged ${formatVnd(spend, language)} to Kitchen Spend.` : '.'}`
        : `Đã nhập ${pantryItems.length} món vào Tủ Lạnh Ảo${recordSpend && spend > 0 ? ` và ghi ${formatVnd(spend, language)} vào Sổ chi tiêu.` : '.'}`,
    );
    setDrafts([]);
    setDeclaredTotalVnd(null);
    setParsedSource(null);
    setRawText('');
    setSelectedFile(null);
  };

  return (
    <section
      aria-label={isEn ? 'Scan fridge or supermarket receipt' : 'Quét ảnh tủ lạnh hoặc hóa đơn siêu thị'}
      className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 sm:p-5 space-y-4 max-sm:[&_button]:min-h-[44px] max-sm:[&_button]:min-w-[44px]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-heading font-semibold text-stone-900 dark:text-stone-100">
            {isEn ? 'Scan barcode, fridge photo, or receipt' : 'Quét mã vạch / ảnh tủ lạnh / hóa đơn'}
          </h3>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
            {isEn
              ? 'Scan packaged barcodes without AI, paste receipt text, or analyze photos into Fridge & Spend.'
              : 'Quét mã vạch siêu thị không cần AI, dán nhanh hóa đơn hoặc dùng ảnh AI để tự nhập Tủ lạnh & Sổ chi tiêu.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setBarcodeModalOpen(true)}
            className="h-9 px-3.5 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold hover:opacity-90 transition-opacity"
          >
            {isEn ? 'Scan barcode' : 'Quét mã vạch'}
          </button>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="h-9 px-3.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 text-xs font-semibold text-stone-900 dark:text-stone-100 transition-colors"
          >
            {open
              ? (isEn ? 'Close panel' : 'Thu gọn')
              : (isEn ? 'Receipt / AI photo' : 'Hóa đơn / Ảnh AI')}
          </button>
        </div>
      </div>

      {noticeMsg && (
        <div
          role="status"
          className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 px-3.5 py-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-200"
        >
          {noticeMsg}
        </div>
      )}

      {open && (
        <div className="pt-3 border-t border-stone-200 dark:border-stone-800 space-y-4">
          <div className="inline-flex p-1 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-200/80 dark:border-stone-700">
            <button
              type="button"
              aria-pressed={inputMode === 'photo'}
              onClick={() => {
                setInputMode('photo');
                setErrorMsg(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                inputMode === 'photo'
                  ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                  : 'text-stone-600 dark:text-stone-400'
              }`}
            >
              {isEn ? 'AI Photo Scan' : 'Quét ảnh AI'}
            </button>
            <button
              type="button"
              aria-pressed={inputMode === 'text'}
              onClick={() => {
                setInputMode('text');
                setErrorMsg(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                inputMode === 'text'
                  ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900'
                  : 'text-stone-600 dark:text-stone-400'
              }`}
            >
              {isEn ? 'Paste receipt / list' : 'Dán hóa đơn / ghi chú'}
            </button>
          </div>

          {inputMode === 'photo' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-pressed={photoKind === 'receipt'}
                  onClick={() => setPhotoKind('receipt')}
                  className={`h-8 px-3 rounded-lg text-xs font-medium border transition-colors ${
                    photoKind === 'receipt'
                      ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                      : 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                  }`}
                >
                  {isEn ? 'Supermarket receipt' : 'Ảnh hóa đơn siêu thị'}
                </button>
                <button
                  type="button"
                  aria-pressed={photoKind === 'pantry'}
                  onClick={() => setPhotoKind('pantry')}
                  className={`h-8 px-3 rounded-lg text-xs font-medium border transition-colors ${
                    photoKind === 'pantry'
                      ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                      : 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                  }`}
                >
                  {isEn ? 'Open fridge / basket' : 'Ảnh tủ lạnh / rổ nguyên liệu'}
                </button>
              </div>

              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label={isEn ? 'Upload fridge or receipt photo' : 'Chọn ảnh tủ lạnh hoặc hóa đơn'}
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="block w-full text-xs text-stone-600 dark:text-stone-300 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border file:border-stone-300 dark:file:border-stone-700 file:bg-stone-50 dark:file:bg-stone-800 file:text-xs file:font-semibold file:text-stone-800 dark:file:text-stone-100"
              />

              <label className="flex items-start gap-2 text-xs text-stone-600 dark:text-stone-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 rounded border-stone-300 dark:border-stone-600"
                />
                <span>
                  {isEn
                    ? 'I consent to sending this photo (EXIF/GPS stripped) to the AI vision service to extract ingredients and receipt prices.'
                    : 'Tôi đồng ý gửi ảnh này (đã xóa EXIF/GPS) tới dịch vụ AI để nhận diện nguyên liệu và giá tiền. Kết quả chỉ mang tính tham khảo.'}
                </span>
              </label>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAnalyzePhoto()}
                className="h-9 px-4 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50"
              >
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{busy ? (isEn ? 'Analyzing photo...' : 'Đang phân tích ảnh...') : (isEn ? 'Analyze photo' : 'Phân tích ảnh')}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <label htmlFor="pantry-receipt-text" className="block text-xs font-medium text-stone-600 dark:text-stone-400">
                {isEn
                  ? 'Paste receipt lines or ingredient list (one per line)'
                  : 'Dán nội dung hóa đơn hoặc danh sách nguyên liệu (mỗi dòng 1 món)'}
              </label>
              <textarea
                id="pantry-receipt-text"
                rows={4}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={
                  isEn
                    ? 'Pork belly 500g 85.000đ\nTomato 1kg 25k\nChicken eggs 10 quả 35000'
                    : 'Thịt ba chỉ 500g 85.000đ\nCà chua 1kg 25k\nTrứng gà 10 quả 35000'
                }
                className="w-full rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950/60 px-3 py-2 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-600/30"
              />
              <button
                type="button"
                onClick={handleParseText}
                className="h-9 px-4 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold"
              >
                {isEn ? 'Extract ingredients & prices' : 'Tách nguyên liệu & giá'}
              </button>
            </div>
          )}

          {errorMsg && (
            <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 font-medium">
              {errorMsg}
            </p>
          )}

          {drafts.length > 0 && (
            <div className="rounded-2xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200 dark:border-stone-800 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-stone-900 dark:text-stone-100">
                    {isEn ? `Detected items (${selectedCount}/${drafts.length})` : `Nguyên liệu nhận diện (${selectedCount}/${drafts.length})`}
                  </span>
                  {parsedSource?.mode === 'photo' && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                      {isEn ? 'AI estimate - review before importing' : 'Kết quả do AI ước tính - kiểm tra trước khi nhập'}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDrafts([]);
                    setDeclaredTotalVnd(null);
                    setParsedSource(null);
                  }}
                  className="text-stone-500 hover:text-stone-800 dark:hover:text-stone-200"
                >
                  {isEn ? 'Discard' : 'Hủy'}
                </button>
              </div>

              <div className="rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 px-3 py-2.5 space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums">
                  <span className="font-semibold text-stone-800 dark:text-stone-100">
                    {isEn ? 'Selected total: ' : 'Tổng tiền đã chọn: '}
                    {formatVnd(totalSpendVnd, language)}
                  </span>
                  {!isSourceStale && declaredTotalVnd !== null && (
                    <span className="text-stone-600 dark:text-stone-300">
                      {isEn ? 'Receipt total: ' : 'Tổng hóa đơn: '}
                      <strong>{formatVnd(declaredTotalVnd, language)}</strong>
                    </span>
                  )}
                </div>
                {isSourceStale ? (
                  <p
                    role="status"
                    className="rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 px-2.5 py-1.5 text-[11px] font-medium text-amber-900 dark:text-amber-200"
                  >
                    {isEn
                      ? 'Input changed since the last extraction. Re-extract or re-analyze to refresh this preview before importing.'
                      : 'Nội dung hóa đơn đã thay đổi. Hãy bấm tách lại để cập nhật bản xem trước trước khi nhập.'}
                  </p>
                ) : declaredTotalVnd !== null && totalDiffVnd !== 0 ? (
                  <p
                    role="status"
                    className="rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 px-2.5 py-1.5 text-[11px] font-medium text-amber-900 dark:text-amber-200 tabular-nums"
                  >
                    {isEn
                      ? `Receipt total mismatch: Selected ${formatVnd(totalSpendVnd, language)} vs receipt ${formatVnd(declaredTotalVnd, language)} (${totalDiffVnd > 0 ? '+' : '-'}${formatVnd(Math.abs(totalDiffVnd), language)}). Review before importing.`
                      : `Lệch tổng hóa đơn: Đã chọn ${formatVnd(totalSpendVnd, language)} so với tổng hóa đơn ${formatVnd(declaredTotalVnd, language)} (${totalDiffVnd > 0 ? '+' : '-'}${formatVnd(Math.abs(totalDiffVnd), language)}). Kiểm tra lại trước khi nhập.`}
                  </p>
                ) : declaredTotalVnd !== null && totalDiffVnd === 0 ? (
                  <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 tabular-nums">
                    {isEn
                      ? `Matches receipt total (${formatVnd(declaredTotalVnd, language)}).`
                      : `Khớp tổng hóa đơn (${formatVnd(declaredTotalVnd, language)}).`}
                  </p>
                ) : null}
              </div>

              <div className="divide-y divide-stone-200/70 dark:divide-stone-800">
                {drafts.map((item, index) => (
                  <div key={item.id} className="py-2 flex flex-wrap items-center gap-2 text-xs max-sm:[&>input]:min-h-[44px]">
                    <label className="inline-grid place-items-center cursor-pointer max-sm:size-11">
                    <input
                      type="checkbox"
                      checked={item.selected}
                      onChange={(e) =>
                        setDrafts((prev) =>
                          prev.map((d) => (d.id === item.id ? { ...d, selected: e.target.checked } : d)),
                        )
                      }
                      aria-label={`${isEn ? 'Select row' : 'Chọn dòng'} ${index + 1}: ${item.name}`}
                      className="rounded border-stone-300 dark:border-stone-600"
                    />
                    </label>
                    <input
                      type="text"
                      aria-label={`${isEn ? 'Ingredient, row' : 'Nguyên liệu dòng'} ${index + 1}`}
                      aria-invalid={item.selected && !item.name.trim()}
                      value={item.name}
                      onChange={(e) =>
                        setDrafts((prev) =>
                          prev.map((d) => (d.id === item.id ? { ...d, name: e.target.value } : d)),
                        )
                      }
                      className="flex-1 min-w-[120px] h-8 px-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100"
                    />
                    <input
                      type="text"
                      aria-label={`${isEn ? 'Quantity, row' : 'Số lượng dòng'} ${index + 1}`}
                      aria-invalid={item.selected && !validShoppingQuantity(item.quantity)}
                      value={item.quantity}
                      onChange={(e) =>
                        setDrafts((prev) =>
                          prev.map((d) => (d.id === item.id ? { ...d, quantity: e.target.value } : d)),
                        )
                      }
                      className="w-24 h-8 px-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 tabular-nums"
                    />
                    <input
                      type="number"
                      min={0}
                      step={1}
                      aria-label={`${isEn ? 'Price in VND, row' : 'Giá bằng đồng dòng'} ${index + 1}`}
                      placeholder={isEn ? 'VND' : 'Giá (đ)'}
                      value={item.priceVnd ?? ''}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setDrafts((prev) =>
                          prev.map((d) =>
                            d.id === item.id
                              ? { ...d, priceVnd: Number.isFinite(val) && val > 0 ? Math.round(val) : undefined }
                              : d,
                          ),
                        );
                      }}
                      className="w-28 h-8 px-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 tabular-nums"
                    />
                  </div>
                ))}
              </div>

              {invalidRow >= 0 && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
                {isEn ? `Row ${invalidRow + 1}: check the name and quantity.` : `Kiểm tra tên và số lượng ở dòng ${invalidRow + 1}.`}
              </p>}
              <div className="pt-2 flex flex-wrap items-center justify-between gap-2 max-sm:[&_label]:min-h-[44px]">
                {totalSpendVnd > 0 && onRecordReceiptSpend ? (
                  <label className="inline-flex items-center gap-2 text-xs text-stone-700 dark:text-stone-300 tabular-nums cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recordSpend}
                      onChange={(e) => setRecordSpend(e.target.checked)}
                      className="rounded border-stone-300 dark:border-stone-600"
                    />
                    <span>
                      {isEn
                        ? `Log ${formatVnd(totalSpendVnd, language)} to Kitchen Spend`
                        : `Ghi ${formatVnd(totalSpendVnd, language)} vào Sổ chi tiêu`}
                    </span>
                  </label>
                ) : (
                  <span />
                )}

                <button
                  type="button"
                  disabled={selectedCount === 0 || invalidRow >= 0 || isSourceStale}
                  onClick={handleConfirmImport}
                  className="h-9 px-4 rounded-xl bg-amber-700 hover:bg-amber-600 text-white text-xs font-semibold disabled:opacity-40 transition-colors"
                >
                  {isEn
                    ? `Import ${selectedCount} items to Fridge`
                    : `Nhập ${selectedCount} món vào Tủ lạnh`}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {barcodeModalOpen && (
        <BarcodeScannerModal
          language={language}
          onFound={handleBarcodeFound}
          onClose={() => setBarcodeModalOpen(false)}
        />
      )}
    </section>
  );
};
