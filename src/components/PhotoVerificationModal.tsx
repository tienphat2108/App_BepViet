import React, { useState, useRef, useEffect } from 'react';
import {
  Camera,
  Upload,
  X,
  RotateCcw,
  Send,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  FileText,
  Clock,
  Image as ImageIcon
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { Recipe, User, DishVerificationSubmission, Language } from '../types';
import { getTranslation } from '../utils/i18n';
import { prefersReducedMotion } from '../services/preferences';

import { useModalA11y } from '../hooks/useModalA11y';
import { defaultAvatarDataUrl } from '../utils/avatar';
import { compressCooksnapImage } from '../utils/collections';
import { canvasToCompactDataUrl } from '../utils/storageQuota';

interface PhotoVerificationModalProps {
  recipe: Recipe;
  user: User;
  submissions?: DishVerificationSubmission[];
  onClose: () => void;
  onSubmitted: (submission: DishVerificationSubmission) => void;
  onViewGamification?: () => void;
  language: Language;
}

export const PhotoVerificationModal: React.FC<PhotoVerificationModalProps> = ({
  recipe,
  user,
  submissions = [],
  onClose,
  onSubmitted,
  onViewGamification,
  language,
}) => {
  useModalA11y(true, onClose);

  const isEn = language === 'en';
  const t = getTranslation(language);

  const [mode, setMode] = useState<'camera' | 'upload' | 'preset'>('upload');
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [note, setNote] = useState<string>('Món ăn thơm nức mũi, chuẩn vị cơm nhà!');
  const [isCapturingCamera, setIsCapturingCamera] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Ảnh gửi lên chỉ nằm ở trạng thái chờ duyệt; XP do quản trị viên quyết định sau đó.
  const [verifyingStatus, setVerifyingStatus] = useState<'idle' | 'analyzing' | 'pending'>('idle');
  const [analysisStep, setAnalysisStep] = useState<string>('');
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const celebratedIdRef = useRef<string | null>(null);
  const timersRef = useRef<number[]>([]);

  const liveSubmission = submittedId
    ? submissions.find((item) => item.id === submittedId) ?? null
    : null;
  const liveStatus = liveSubmission?.status ?? 'pending';

  useEffect(() => {
    if (
      verifyingStatus === 'pending' &&
      liveSubmission &&
      liveSubmission.status === 'approved' &&
      celebratedIdRef.current !== liveSubmission.id
    ) {
      celebratedIdRef.current = liveSubmission.id;
      if (!prefersReducedMotion()) {
        confetti({ disableForReducedMotion: true, particleCount: 70, spread: 60, origin: { y: 0.6 } });
      }
    }
  }, [verifyingStatus, liveSubmission]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraRequest = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Stop camera and timers when unmounting
  useEffect(() => {
    return () => {
      stopCamera();
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  // Gắn luồng camera sau khi thẻ <video> đã render trong DOM (tránh màn hình đen do videoRef.current còn null).
  useEffect(() => {
    if (!isCapturingCamera || !streamRef.current || !videoRef.current) return;
    const video = videoRef.current;
    if (video.srcObject !== streamRef.current) {
      video.srcObject = streamRef.current;
    }
    void video.play().catch(() => {});
  }, [isCapturingCamera]);

  const startCamera = async () => {
    const request = ++cameraRequest.current;
    setCameraError(null);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Thiết bị hoặc trình duyệt không hỗ trợ truy cập máy ảnh');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      if (request !== cameraRequest.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      streamRef.current = stream;
      setIsCapturingCamera(true);
      setMode('camera');
    } catch (err: any) {
      if (request !== cameraRequest.current) return;
      console.warn('Camera access error:', err);
      setCameraError('Không thể mở camera (quyền truy cập bị từ chối hoặc đang trong môi trường bảo mật). Bạn hãy chọn tải ảnh từ máy nhé!');
      setMode('upload');
    }
  };

  const stopCamera = () => {
    cameraRequest.current++;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setIsCapturingCamera(false);
  };

  const captureCameraPhoto = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvasToCompactDataUrl(canvas, 0.82);
      setPhotoUrl(dataUrl);
      stopCamera();
    }
  };

  const [fileError, setFileError] = useState<string | null>(null);
  const [botHoneypot, setBotHoneypot] = useState('');

  const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB Limit
  const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    // Security Check: MIME type validation
    if (!ALLOWED_MIME_TYPES.includes(file.type.toLowerCase())) {
      setFileError('Định dạng tệp không hợp lệ. Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP.');
      return;
    }

    // Security Check: File size limit (5MB)
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setFileError(`Kích thước tệp quá lớn (${(file.size / (1024 * 1024)).toFixed(1)}MB). Giới hạn tối đa là 5MB.`);
      return;
    }

    stopCamera();
    const request = cameraRequest.current;
    compressCooksnapImage(file, 800)
      .then((compressed) => {
        if (request !== cameraRequest.current) return;
        setPhotoUrl(compressed);
        setMode('upload');
      })
      .catch(() => {
        if (request !== cameraRequest.current) return;
        setFileError('Không thể đọc tệp ảnh. Vui lòng thử lại với ảnh khác.');
      });
  };

  const handleUsePreset = () => {
    setPhotoUrl(recipe.image);
    stopCamera();
    setMode('preset');
  };

  const handleStartVerification = () => {
    if (!photoUrl) return;

    setVerifyingStatus('analyzing');
    setAnalysisStep('Đang kiểm tra chất lượng ảnh thành phẩm...');

    const stepTimer = window.setTimeout(() => {
      setAnalysisStep('Đang gửi ảnh tới quản trị viên kiểm duyệt...');
    }, 1000);

    const submitTimer = window.setTimeout(() => {
      const submission: DishVerificationSubmission = {
        id: `sub-${Date.now()}`,
        recipeId: recipe.id,
        recipeTitle: recipe.title,
        recipeTitleEn: recipe.titleEn,
        photoUrl,
        note: note.trim() || 'Thành phẩm hoàn thành xuất sắc!',
        submittedAt: new Date().toISOString(),
        status: 'pending',
        score: 0,
        chefFeedback: '',
        xpAwarded: 0,
        userId: user.id,
        userEmail: user.email,
        userName: user.name,
        userAvatar: user.avatar || defaultAvatarDataUrl(user.avatarSeed || user.id),
      };

      setSubmittedId(submission.id);
      setVerifyingStatus('pending');
      onSubmitted(submission);
    }, 2000);
    timersRef.current.push(stepTimer, submitTimer);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto overscroll-contain">
      <div role="dialog" aria-modal="true" aria-label="Xác nhận món ăn bằng ảnh" className="bg-white dark:bg-stone-900 w-full max-w-2xl rounded-3xl shadow-2xl border border-stone-200 dark:border-stone-800 flex flex-col modal-panel overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
              <Camera className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 block">
                {isEn ? 'Proof of Cooking Verification' : 'Kiểm duyệt thành phẩm nhận điểm'}
              </span>
              <h2 className="text-base sm:text-lg font-heading font-semibold text-stone-900 dark:text-stone-100 truncate">
                Chụp Ảnh Món: {isEn && recipe.titleEn ? recipe.titleEn : recipe.title}
              </h2>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label={isEn ? 'Close camera dialog' : 'Đóng cửa sổ chụp ảnh'}
            className="p-2 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 rounded-full"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 sm:p-8 flex-1 overflow-y-auto overscroll-contain space-y-6">
          
          {/* Rule Notice */}
          <div className="p-4 bg-amber-50/80 dark:bg-amber-950/40 rounded-2xl border border-amber-200/80 dark:border-amber-800/60 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed">
              <strong className="text-stone-900 dark:text-stone-100 block mb-0.5">
                Quy định xét duyệt bảng xếp hạng:
              </strong>
              Để đảm bảo sự công bằng và khuyến khích nấu cơm thật tại nhà, bạn cần chụp hoặc tải lên hình ảnh đĩa thức ăn vừa hoàn thành. Ảnh sẽ được gửi tới quản trị viên kiểm duyệt; chỉ ảnh được duyệt mới được cộng XP và ghi nhận vào Bảng Xếp Hạng, mỗi ảnh cộng điểm một lần.
            </div>
          </div>

          {/* Verification in Progress / Result screen */}
          {verifyingStatus === 'analyzing' ? (
            <div className="py-12 flex flex-col items-center justify-center text-center space-y-4">
              <div className="relative">
                <div className="w-16 h-16 rounded-full border-4 border-amber-200 border-t-amber-500 animate-spin" />
                <Camera className="w-6 h-6 text-amber-500 absolute inset-0 m-auto" />
              </div>
              <h3 className="text-base sm:text-lg font-heading font-semibold text-stone-900 dark:text-stone-100">
                Đang Xét Duyệt Thành Phẩm...
              </h3>
              <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 max-w-sm">
                {analysisStep}
              </p>
            </div>
          ) : verifyingStatus === 'pending' ? (
            <div className="py-6 space-y-6 animate-in fade-in">
              {/* Live Verdict Header Card */}
              {liveStatus === 'approved' && liveSubmission ? (
                <div className="p-5 bg-emerald-50 dark:bg-emerald-950/40 rounded-2xl border border-emerald-200 dark:border-emerald-800/60 flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-7 h-7" />
                  </div>
                  <div>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-200 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200 text-[11px] font-semibold tabular-nums">
                      Đã duyệt · +{liveSubmission.xpAwarded} XP · {liveSubmission.score}/10
                    </span>
                    <h3 className="text-lg font-heading font-semibold text-stone-900 dark:text-stone-100 mt-1">
                      Quản trị viên đã duyệt món của bạn!
                    </h3>
                    <span className="text-xs text-stone-600 dark:text-stone-300">
                      Điểm kinh nghiệm và số món đã nấu đã được cộng ngay vào tài khoản.
                    </span>
                  </div>
                </div>
              ) : liveStatus === 'rejected' && liveSubmission ? (
                <div className="p-5 bg-rose-50 dark:bg-rose-950/40 rounded-2xl border border-rose-200 dark:border-rose-800/60 flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                    <AlertCircle className="w-7 h-7" />
                  </div>
                  <div>
                    <span className="px-2.5 py-0.5 rounded-full bg-rose-200 dark:bg-rose-900 text-rose-800 dark:text-rose-200 text-[11px] font-semibold">
                      Ảnh chưa được duyệt
                    </span>
                    <h3 className="text-lg font-heading font-semibold text-stone-900 dark:text-stone-100 mt-1">
                      Thành phẩm cần chụp lại rõ hơn
                    </h3>
                    <span className="text-xs text-stone-600 dark:text-stone-300">
                      Xem lý do bên dưới để gửi lại ảnh mới.
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-5 bg-amber-50 dark:bg-amber-950/40 rounded-2xl border border-amber-200 dark:border-amber-800/60 flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                    <Clock className="w-7 h-7" />
                  </div>
                  <div>
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-200 dark:bg-amber-900 text-amber-800 dark:text-amber-200 text-[11px] font-semibold">
                      Đã gửi ảnh - đang chờ duyệt
                    </span>
                    <h3 className="text-lg font-heading font-semibold text-stone-900 dark:text-stone-100 mt-1">
                      Ảnh Đã Vào Hàng Chờ Kiểm Duyệt
                    </h3>
                    <span className="text-xs text-stone-500">
                      Trạng thái sẽ tự cập nhật ngay khi quản trị viên phê duyệt.
                    </span>
                  </div>
                </div>
              )}

              {/* Photo Preview & Live Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-stone-900 shadow-sm border border-stone-200 dark:border-stone-800">
                  <img loading="lazy" decoding="async"
                    src={photoUrl}
                    alt="Ảnh món ăn đã gửi kiểm duyệt"
                    className="w-full h-full object-cover"
                  />
                  <div
                    className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded text-[10px] font-bold ${
                      liveStatus === 'approved'
                        ? 'bg-emerald-600 text-white'
                        : liveStatus === 'rejected'
                        ? 'bg-rose-600 text-white'
                        : 'bg-amber-500 text-stone-950'
                    }`}
                  >
                    {liveStatus === 'approved' && liveSubmission
                      ? `Đã Duyệt (+${liveSubmission.xpAwarded} XP)`
                      : liveStatus === 'rejected'
                      ? 'Bị Từ Chối'
                      : 'Chờ Duyệt'}
                  </div>
                </div>

                <div className="p-4 bg-stone-50 dark:bg-stone-800/60 rounded-2xl border border-stone-200/80 dark:border-stone-700/80 flex flex-col justify-between">
                  {liveStatus === 'approved' && liveSubmission ? (
                    <div className="space-y-1.5 text-xs text-stone-700 dark:text-stone-300 leading-relaxed">
                      <strong className="block text-emerald-700 dark:text-emerald-300">
                        Nhận xét của quản trị viên:
                      </strong>
                      <p>{liveSubmission.chefFeedback || 'Thành phẩm đạt chuẩn, chúc mừng bạn!'}</p>
                    </div>
                  ) : liveStatus === 'rejected' && liveSubmission ? (
                    <div className="space-y-1.5 text-xs text-stone-700 dark:text-stone-300 leading-relaxed">
                      <strong className="block text-rose-700 dark:text-rose-300">
                        Lý do từ chối:
                      </strong>
                      <p>{liveSubmission.chefFeedback || 'Hình ảnh chưa đạt tiêu chuẩn phê duyệt.'}</p>
                    </div>
                  ) : (
                    <p className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed">
                      Mỗi ảnh chỉ được cộng XP một lần và chỉ sau khi quản trị viên phê duyệt. Bạn chưa nhận điểm nào ở bước này.
                    </p>
                  )}
                  <div className="mt-4 pt-3 border-t border-stone-200 dark:border-stone-700 flex items-center justify-between text-xs">
                    <span className="text-stone-500">Trạng thái ảnh:</span>
                    {liveStatus === 'approved' && liveSubmission ? (
                      <strong className="text-emerald-600 dark:text-emerald-400 font-black tabular-nums">
                        Đã duyệt (+{liveSubmission.xpAwarded} XP)
                      </strong>
                    ) : liveStatus === 'rejected' ? (
                      <strong className="text-rose-600 dark:text-rose-400 font-black">
                        Bị từ chối
                      </strong>
                    ) : (
                      <strong className="text-amber-600 dark:text-amber-400 font-black">
                        Đang chờ duyệt
                      </strong>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                {liveStatus === 'rejected' && (
                  <button
                    onClick={() => {
                      setSubmittedId(null);
                      setPhotoUrl('');
                      setVerifyingStatus('idle');
                    }}
                    className="w-full sm:w-auto px-5 py-2.5 bg-stone-200 hover:bg-stone-300 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-100 rounded-xl text-xs sm:text-sm font-bold transition-colors"
                  >
                    Gửi ảnh khác
                  </button>
                )}
                {liveStatus === 'approved' && onViewGamification && (
                  <button
                    onClick={onViewGamification}
                    className="w-full sm:w-auto px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md transition-colors"
                  >
                    Xem thành tích
                  </button>
                )}
                <button
                  onClick={onClose}
                  className="w-full sm:w-auto px-6 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md transition-colors"
                >
                  Đóng
                </button>
              </div>
            </div>
          ) : (
            /* Upload / Capture Stage */
            <div className="space-y-5">
              {/* Camera view if active */}
              {isCapturingCamera ? (
                <div className="space-y-3">
                  <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-black border border-stone-800 flex items-center justify-center">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 pointer-events-none border-2 border-white/20 rounded-2xl m-3" />
                  </div>

                  <div className="flex items-center justify-center gap-3">
                    <button
                      onClick={captureCameraPhoto}
                      className="px-6 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 shadow-lg transition-transform active:scale-95"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Bấm Chụp Ảnh Ngay</span>
                    </button>
                    <button
                      onClick={stopCamera}
                      className="px-4 py-2.5 bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 rounded-xl text-xs font-semibold"
                    >
                      Hủy Camera
                    </button>
                  </div>
                </div>
              ) : photoUrl ? (
                /* Photo preview when selected */
                <div className="space-y-3">
                  <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-stone-900 border border-stone-200 dark:border-stone-800">
                    <img loading="lazy" decoding="async"
                      src={photoUrl}
                      alt="Ảnh món ăn vừa chụp"
                      className="w-full h-full object-cover"
                    />
                    <button
                      onClick={() => setPhotoUrl('')}
                      className="absolute top-3 right-3 p-2 bg-black/60 hover:bg-black/80 text-white rounded-full transition-colors"
                      title="Chụp lại ảnh khác"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-xs text-stone-500">
                    <span>Đã chọn ảnh thành phẩm thành công</span>
                    <button
                      onClick={() => setPhotoUrl('')}
                      className="text-amber-600 dark:text-amber-400 font-semibold hover:underline"
                    >
                      Đổi ảnh khác
                    </button>
                  </div>
                </div>
              ) : (
                /* Choice Buttons (Camera / Upload / Preset) */
                <div className="space-y-4">
                  {cameraError && (
                    <div className="p-3 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 rounded-xl text-xs flex items-center gap-2 border border-rose-200 dark:border-rose-800">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{cameraError}</span>
                    </div>
                  )}

                  {fileError && (
                    <div className="p-3 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 rounded-xl text-xs flex items-center gap-2 border border-rose-200 dark:border-rose-800">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{fileError}</span>
                    </div>
                  )}

                  {/* Honeypot field for bot prevention */}
                  <input
                    type="text"
                    value={botHoneypot}
                    onChange={(e) => setBotHoneypot(e.target.value)}
                    tabIndex={-1}
                    autoComplete="off"
                    aria-hidden="true"
                    className="hidden"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* Option 1: Open Camera */}
                    <button
                      onClick={startCamera}
                      className="p-5 bg-stone-50 dark:bg-stone-800/70 hover:bg-amber-50 dark:hover:bg-amber-950/30 border border-stone-200 dark:border-stone-700 hover:border-amber-400 rounded-2xl flex flex-col items-center justify-center text-center gap-2.5 transition-[color,background-color,border-color,box-shadow,transform] group"
                    >
                      <div className="w-12 h-12 rounded-xl bg-amber-500 text-white flex items-center justify-center group-hover:scale-105 transition-transform">
                        <Camera className="w-6 h-6" />
                      </div>
                      <span className="font-bold text-xs sm:text-sm text-stone-900 dark:text-stone-100">
                        Chụp Trực Tiếp
                      </span>
                      <span className="text-[11px] text-stone-500">
                        Dùng camera điện thoại hoặc webcam
                      </span>
                    </button>

                    {/* Option 2: Upload from Device */}
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="p-5 bg-stone-50 dark:bg-stone-800/70 hover:bg-amber-50 dark:hover:bg-amber-950/30 border border-stone-200 dark:border-stone-700 hover:border-amber-400 rounded-2xl flex flex-col items-center justify-center text-center gap-2.5 transition-[color,background-color,border-color,box-shadow,transform] group"
                    >
                      <div className="w-12 h-12 rounded-xl bg-orange-500 text-white flex items-center justify-center group-hover:scale-105 transition-transform">
                        <Upload className="w-6 h-6" />
                      </div>
                      <span className="font-bold text-xs sm:text-sm text-stone-900 dark:text-stone-100">
                        Tải Ảnh Từ Máy
                      </span>
                      <span className="text-[11px] text-stone-500">
                        Chọn ảnh từ thư viện thiết bị
                      </span>
                    </button>

                    {/* Option 3: Quick Preset Sample */}
                    <button
                      onClick={handleUsePreset}
                      className="p-5 bg-stone-50 dark:bg-stone-800/70 hover:bg-amber-50 dark:hover:bg-amber-950/30 border border-stone-200 dark:border-stone-700 hover:border-amber-400 rounded-2xl flex flex-col items-center justify-center text-center gap-2.5 transition-[color,background-color,border-color,box-shadow,transform] group"
                    >
                      <div className="w-12 h-12 rounded-xl bg-stone-700 text-white flex items-center justify-center group-hover:scale-105 transition-transform">
                        <ImageIcon className="w-6 h-6" />
                      </div>
                      <span className="font-bold text-xs sm:text-sm text-stone-900 dark:text-stone-100">
                        Dùng Ảnh Mẫu
                      </span>
                      <span className="text-[11px] text-stone-500">
                        Thử nghiệm nhanh tính năng duyệt
                      </span>
                    </button>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </div>
              )}

              {/* Note / Cook reflection */}
              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-amber-500" />
                  <span>Lời Nhắn & Cảm Nhận Của Bạn Về Món Ăn</span>
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Chia sẻ đôi dòng về hương vị, độ mềm và màu sắc của món..."
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                />
              </div>

              {/* Submit Action */}
              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={!photoUrl}
                  onClick={handleStartVerification}
                  className="px-6 py-2.5 bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white disabled:opacity-40 text-white dark:text-stone-900 rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-[color,background-color,border-color,box-shadow,transform]"
                >
                  Gửi Ảnh Để Xét Duyệt Nhận Điểm
                </button>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
};
