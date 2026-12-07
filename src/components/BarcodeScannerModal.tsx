import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, Loader2, ScanBarcode, Search, X } from 'lucide-react';
import type { FoodItem, Language } from '../types';
import { lookupFoodByBarcode } from '../services/foodApi';
import { useModalA11y } from '../hooks/useModalA11y';

interface BarcodeScannerModalProps {
  language: Language;
  onFound: (food: FoodItem) => void;
  onClose: () => void;
}

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

const SAMPLE_BARCODES: { code: string; labelVi: string; labelEn: string }[] = [
  { code: '8935217400058', labelVi: 'Sữa TH True Milk', labelEn: 'TH True Milk' },
  { code: '8934563138165', labelVi: 'Mì Hảo Hảo', labelEn: 'Hao Hao Noodles' },
  { code: '8934804025766', labelVi: 'Sữa Milo', labelEn: 'Milo Drink' },
  { code: '8935049501503', labelVi: 'Coca-Cola', labelEn: 'Coca-Cola' },
];

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  language,
  onFound,
  onClose,
}) => {
  const isEn = language === 'en';
  useModalA11y(true, onClose);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);

  const [codeInput, setCodeInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  const supportsCameraDetector =
    typeof window !== 'undefined' &&
    typeof window.BarcodeDetector === 'function' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia);

  const stopCamera = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => () => stopCamera(), []);

  const handleLookup = async (rawCode: string) => {
    const cleaned = rawCode.replace(/\D/g, '').trim();
    if (cleaned.length < 6) {
      setError(
        isEn
          ? 'Please enter a valid barcode (at least 6 digits).'
          : 'Vui lòng nhập mã vạch hợp lệ (tối thiểu 6 chữ số).'
      );
      return;
    }

    setSearching(true);
    setError(null);
    try {
      const food = await lookupFoodByBarcode(cleaned);
      if (food) {
        stopCamera();
        onFound(food);
      } else {
        setError(
          isEn
            ? `No product found for barcode "${cleaned}". Try searching by product name.`
            : `Không tìm thấy sản phẩm cho mã "${cleaned}". Bạn có thể gõ tên sản phẩm ở ô tìm kiếm.`
        );
      }
    } catch {
      setError(
        isEn
          ? 'Could not look up this barcode right now.'
          : 'Không tra cứu được mã vạch lúc này. Vui lòng thử lại.'
      );
    } finally {
      setSearching(false);
    }
  };

  const startCamera = async () => {
    if (!supportsCameraDetector || !window.BarcodeDetector) return;
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);

      const detector = new window.BarcodeDetector({
        formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'],
      });

      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      }, 40);

      timerRef.current = window.setInterval(async () => {
        const video = videoRef.current;
        if (!video || video.readyState < 2) return;
        try {
          const hits = await detector.detect(video);
          const first = hits.find((h) => h.rawValue)?.rawValue;
          if (first) {
            stopCamera();
            setCodeInput(first);
            void handleLookup(first);
          }
        } catch {
          // Tiếp tục quét khung hình kế tiếp.
        }
      }, 450);
    } catch {
      setError(
        isEn
          ? 'Camera access was denied or unavailable. Enter the barcode digits below instead.'
          : 'Không mở được camera. Bạn vẫn có thể nhập dãy số mã vạch ngay bên dưới.'
      );
      stopCamera();
    }
  };

  const modal = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto overscroll-contain bg-stone-950/70 backdrop-blur-xs animate-in fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          stopCamera();
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="barcode-modal-title"
        className="w-full max-w-md my-auto max-h-[90dvh] overflow-y-auto rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-2xl"
      >
        <div className="px-5 py-4 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center">
              <ScanBarcode className="w-5 h-5" />
            </div>
            <div>
              <h3 id="barcode-modal-title" className="font-bold text-sm text-stone-900 dark:text-stone-100">
                {isEn ? 'Barcode Lookup' : 'Quét / Tra Mã Vạch Sản Phẩm'}
              </h3>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                {isEn ? 'Matches 591 packaged foods offline + Open Food Facts' : 'Khớp tức thì 591 thực phẩm đóng gói & Open Food Facts'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label={isEn ? 'Close' : 'Đóng'}
            className="p-2 rounded-xl text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {cameraActive ? (
            <div className="space-y-2">
              <div className="relative rounded-2xl overflow-hidden bg-black aspect-[4/3]">
                <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
                <div className="pointer-events-none absolute inset-x-8 top-1/2 -translate-y-1/2 h-24 border-2 border-amber-400 rounded-xl shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
              </div>
              <button
                type="button"
                onClick={stopCamera}
                className="w-full py-2 rounded-xl bg-stone-100 dark:bg-stone-800 text-xs font-bold text-stone-700 dark:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-700 transition-colors"
              >
                {isEn ? 'Stop camera' : 'Tắt camera'}
              </button>
            </div>
          ) : supportsCameraDetector ? (
            <button
              type="button"
              onClick={() => void startCamera()}
              className="w-full py-3 px-4 rounded-2xl border border-dashed border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100/70 dark:hover:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-xs font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <Camera className="w-4 h-4" />
              <span>{isEn ? 'Open camera to scan barcode' : 'Mở camera quét mã vạch trên bao bì'}</span>
            </button>
          ) : (
            <div className="p-3 rounded-2xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 text-xs text-stone-600 dark:text-stone-300 space-y-1">
              <p className="font-semibold text-stone-800 dark:text-stone-100">
                {isEn
                  ? 'Direct browser camera barcode API is not available on Safari / Firefox'
                  : 'Trình duyệt hiện tại (Safari / Firefox) chưa bật sẵn bộ giải mã camera trực tiếp'}
              </p>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                {isEn
                  ? 'Type the 8-13 digit barcode printed under the stripes below (or pick a quick sample) for instant offline + Open Food Facts lookup.'
                  : 'Bạn hãy nhập dãy số 8-13 chữ số dưới vạch mã bao bì ở ô bên dưới (hoặc chọn mẫu nhanh) để tra cứu tức thì.'}
              </p>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleLookup(codeInput);
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                inputMode="numeric"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder={isEn ? 'Enter barcode (e.g. 8935217400058)' : 'Nhập số mã vạch (vd: 8935217400058)'}
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-sm text-stone-900 dark:text-stone-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
            </div>
            <button
              type="submit"
              disabled={searching || !codeInput.trim()}
              className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 transition-colors"
            >
              {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>{isEn ? 'Lookup' : 'Tra cứu'}</span>
            </button>
          </form>

          {error && (
            <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <div>
            <span className="block text-[11px] font-semibold text-stone-500 dark:text-stone-400 mb-2">
              {isEn ? 'Quick test samples:' : 'Mã mẫu có sẵn trong kho:'}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_BARCODES.map((sample) => (
                <button
                  key={sample.code}
                  type="button"
                  onClick={() => {
                    setCodeInput(sample.code);
                    void handleLookup(sample.code);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 border border-stone-200 dark:border-stone-700 text-[11px] font-medium text-stone-700 dark:text-stone-300 transition-colors"
                >
                  {isEn ? sample.labelEn : sample.labelVi}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
};
