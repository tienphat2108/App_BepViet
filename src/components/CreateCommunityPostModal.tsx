import React, { useEffect, useRef, useState } from 'react';
import {
  Globe,
  ImagePlus,
  Loader2,
  Lock,
  MapPin,
  Megaphone,
  Palette,
  Smile,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import type { Language, Recipe, User } from '../types';
import { useModalA11y } from '../hooks/useModalA11y';
import { isAdminRole } from '../utils/roles';
import {
  ADMIN_ANNOUNCEMENT_TOPICS,
  CULINARY_BG_STYLES,
  CULINARY_EMOJIS,
  CULINARY_FEELINGS,
  DAILY_FEELINGS,
  CULINARY_TOPICS,
  getCulinaryBgPreset,
} from '../utils/communityPosts';
import { UserAvatar } from './UserAvatar';
import { canvasToCompactDataUrl } from '../utils/storageQuota';
import { searchWorldLocations, type WorldLocation } from '../services/worldLocations';

export interface CommunityPostDraftPayload {
  title?: string;
  content: string;
  image?: string;
  feeling?: string;
  location?: string;
  topic?: string;
  bgStyle?: string;
  isPrivate?: boolean;
}

export type ComposerInitialPanel = 'none' | 'photo' | 'feeling' | 'location' | 'topic' | 'card-style';

interface CreateCommunityPostModalProps {
  user: User;
  language: Language;
  original?: Recipe;
  initialPanel?: ComposerInitialPanel;
  onClose: () => void;
  onSubmit: (payload: CommunityPostDraftPayload) => Promise<boolean>;
  onSwitchToCreateRecipe?: () => void;
}

type ActiveTray = 'none' | 'feeling' | 'location' | 'card-style' | 'emoji';

async function readPostPhotoDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('not-image'));
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      reject(new Error('too-large'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read-failed'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('decode-failed'));
      img.onload = () => {
        const maxSide = 800;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvasToCompactDataUrl(canvas, 0.8));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

const HOME_KITCHEN_LOCATION_VI = 'Bếp nhà mình';
const HOME_KITCHEN_LOCATION_EN = 'My home kitchen';

/**
 * Hộp thoại soạn bài viết / thông báo chuẩn thẩm mỹ tạp chí ẩm thực Bếp Việt:
 * giấy kem ấm / espresso trầm, tiêu đề serif Fraunces làm điểm nhấn chính,
 * không lồng khung dư thừa, thanh công cụ tinh gọn đồng nhất nét vẽ.
 */
export const CreateCommunityPostModal: React.FC<CreateCommunityPostModalProps> = ({
  user,
  language,
  original,
  initialPanel = 'none',
  onClose,
  onSubmit,
  onSwitchToCreateRecipe,
}) => {
  const isEn = language === 'en';
  const isAdmin = isAdminRole(user.role);

  const [title, setTitle] = useState(original?.title ?? '');
  const [content, setContent] = useState(original?.description ?? '');
  const [image, setImage] = useState(original?.image ?? '');
  const [photoError, setPhotoError] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [feeling, setFeeling] = useState(original?.communityMeta?.feeling ?? '');
  const [location, setLocation] = useState(original?.communityMeta?.location ?? '');
  const [topic, setTopic] = useState(isAdmin ? (isEn ? 'New update' : 'Cập nhật mới') : original?.communityMeta?.topic ?? '');
  const [bgStyle, setBgStyle] = useState(original?.communityMeta?.bgStyle ?? '');
  const [activeTray, setActiveTray] = useState<ActiveTray>(() => {
    if (initialPanel === 'feeling') return 'feeling';
    if (initialPanel === 'location') return 'location';
    if (initialPanel === 'card-style') return 'card-style';
    return 'none';
  });

  const [locationResults, setLocationResults] = useState<WorldLocation[]>([]);
  const [locationSearching, setLocationSearching] = useState(false);
  const [locationSearchedQuery, setLocationSearchedQuery] = useState('');
  const [locationOffline, setLocationOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  );

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const locationInputRef = useRef<HTMLInputElement>(null);

  useModalA11y(true, onClose);

  useEffect(() => {
    if (initialPanel === 'photo') {
      const timer = window.setTimeout(() => fileInputRef.current?.click(), 60);
      return () => window.clearTimeout(timer);
    }
    if (initialPanel !== 'location') textareaRef.current?.focus();
  }, [initialPanel]);

  useEffect(() => {
    const syncOnline = () => setLocationOffline(navigator.onLine === false);
    window.addEventListener('online', syncOnline);
    window.addEventListener('offline', syncOnline);
    return () => {
      window.removeEventListener('online', syncOnline);
      window.removeEventListener('offline', syncOnline);
    };
  }, []);

  useEffect(() => {
    if (activeTray === 'location') {
      locationInputRef.current?.focus();
    }
  }, [activeTray]);

  useEffect(() => {
    if (activeTray !== 'location') {
      setLocationSearching(false);
      return;
    }
    const q = location.trim();
    if (q.length < 2 || q.length > 100) {
      setLocationResults([]);
      setLocationSearching(false);
      setLocationSearchedQuery('');
      return;
    }
    setLocationResults([]);
    setLocationSearching(true);
    let controller: AbortController | null = null;
    const timer = window.setTimeout(() => {
      controller = new AbortController();
      const { signal } = controller;
      searchWorldLocations(q, language, signal)
        .then((items) => {
          if (signal.aborted) return;
          setLocationResults(items);
          setLocationSearchedQuery(q);
          setLocationSearching(false);
        })
        .catch(() => {
          if (signal.aborted) return;
          setLocationResults([]);
          setLocationSearchedQuery(q);
          setLocationSearching(false);
        });
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller?.abort();
    };
  }, [activeTray, location, language, locationOffline]);

  const handleSelectWorldLocation = (item: WorldLocation) => {
    const formatted =
      item.id.startsWith('country-') || !item.sublabel
        ? item.label
        : `${item.label}, ${item.sublabel}`.slice(0, 100);
    setLocation(formatted);
    setLocationResults([]);
    setLocationSearchedQuery('');
    setActiveTray('none');
  };

  const activeBg = !image && content.length <= 220 ? getCulinaryBgPreset(bgStyle) : undefined;
  const topicOptions = isAdmin ? ADMIN_ANNOUNCEMENT_TOPICS : CULINARY_TOPICS;
  const [publishing, setPublishing] = useState(false);
  const canPublish = !publishing && Boolean(content.trim() || image);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError('');
    try {
      const dataUrl = await readPostPhotoDataUrl(file);
      setImage(dataUrl);
      setBgStyle('');
      setActiveTray('none');
    } catch {
      setPhotoError(
        isEn
          ? 'Could not load image. Please select an image under 8 MB.'
          : 'Không thể đọc ảnh này. Vui lòng chọn ảnh dưới 8 MB.'
      );
    }
  };

  const insertEmoji = (emoji: string) => {
    setContent((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${emoji}`);
    textareaRef.current?.focus();
  };

  const toggleTray = (tray: ActiveTray) => {
    setActiveTray((prev) => (prev === tray ? 'none' : tray));
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canPublish) return;
    setPublishing(true);
    try {
      const ok = await onSubmit({
        title: !activeBg && title.trim() ? title.trim() : undefined,
        content: content.trim() || (image ? (isEn ? 'Shared a culinary moment' : 'Chia sẻ khoảnh khắc bếp núc') : ''),
        image: image || undefined,
        feeling: feeling || undefined,
        location: location.trim() || undefined,
        topic: topic || undefined,
        bgStyle: activeBg?.id || undefined,
        isPrivate: isAdmin ? false : isPrivate,
      });
      if (ok) onClose();
    } finally {
      setPublishing(false);
    }
  };

  const toolBtnClass = (active: boolean) =>
    `inline-flex items-center justify-center gap-1.5 min-h-11 min-w-11 sm:min-w-0 sm:px-2 rounded-xl text-xs font-medium transition-colors ${
      active
        ? 'bg-amber-100/90 dark:bg-amber-950/80 text-amber-800 dark:text-amber-200'
        : 'text-stone-600 dark:text-stone-400 hover:bg-stone-200/60 dark:hover:bg-stone-800/90 hover:text-stone-900 dark:hover:text-stone-100'
    }`;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[60] bg-stone-950/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-6 animate-in fade-in duration-150"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isAdmin ? (isEn ? 'Compose announcement' : 'Soạn thông báo') : isEn ? 'Compose post' : 'Soạn bài viết'}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[640px] max-h-[92dvh] bg-[#FAF7F2] dark:bg-[#1B1815] rounded-t-[26px] sm:rounded-[26px] border border-stone-200/90 dark:border-stone-800 shadow-[0_28px_70px_-16px_rgba(0,0,0,0.45)] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
      >
        <div className="flex items-center justify-between gap-3 shrink-0 px-4 sm:px-6 py-3 border-b border-amber-900/10 dark:border-white/10 bg-amber-100/40 dark:bg-amber-900/15">
          <div className="flex items-center gap-3 min-w-0">
            <UserAvatar
              name={user.name}
              avatar={user.avatar}
              seed={user.avatarSeed || user.id}
              isAdmin={isAdmin}
              className="w-11 h-11 rounded-full shrink-0 ring-2 ring-white dark:ring-stone-700"
            />
            <div className="min-w-0 flex flex-col items-start gap-0.5">
              <span className="min-w-0 max-w-full text-base font-semibold leading-6 text-stone-900 dark:text-stone-100 [overflow-wrap:anywhere]">
                {user.name}
              </span>
              {isAdmin ? (
                <span className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full bg-rose-100/80 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 text-[11px] font-semibold leading-none">
                  <Megaphone className="w-3 h-3 shrink-0" strokeWidth={1.85} />
                  <span>{isEn ? 'Announcement' : 'Thông báo'}</span>
                </span>
              ) : (
                <button
                  type="button"
                  disabled={Boolean(original)}
                  onClick={() => setIsPrivate((prev) => !prev)}
                  title={isEn ? 'Switch post visibility' : 'Đổi chế độ hiển thị'}
                  className={`inline-flex items-center gap-1.5 min-h-7 px-2.5 rounded-full text-xs font-semibold leading-5 transition-colors ${
                    isPrivate
                      ? 'bg-stone-200/90 dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:bg-stone-300/80 dark:hover:bg-stone-700'
                      : 'bg-emerald-100/80 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-200/70 dark:hover:bg-emerald-900/70'
                  }`}
                >
                  {isPrivate ? <Lock className="w-3 h-3 shrink-0" strokeWidth={1.85} /> : <Globe className="w-3 h-3 shrink-0" strokeWidth={1.85} />}
                  <span>{isPrivate ? (isEn ? 'Private' : 'Riêng tư') : isEn ? 'Public' : 'Công khai'}</span>
                </button>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'Đóng'}
            className="w-11 h-11 -mr-1.5 rounded-full text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-stone-200/70 dark:hover:bg-stone-800 flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" strokeWidth={1.9} />
          </button>
        </div>

        <form onSubmit={handlePublish} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto overscroll-contain custom-scrollbar px-4 sm:px-6 py-4 space-y-3">
            {!activeBg && (
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                placeholder={
                  isAdmin
                    ? isEn ? 'Announcement title...' : 'Tiêu đề thông báo...'
                    : isEn ? 'Title (optional)...' : 'Tiêu đề bài viết (tùy chọn)...'
                }
                className="w-full bg-transparent font-heading text-xl sm:text-2xl font-semibold leading-normal text-stone-900 dark:text-stone-50 placeholder:text-stone-600 dark:placeholder:text-stone-300 focus:outline-none caret-amber-600"
              />
            )}

            {/* Active Feeling / Location Inline Chips (only when selected) */}
            {(feeling || location.trim()) && (
              <div className="flex flex-wrap items-center gap-2">
                {feeling && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100/75 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-xs font-medium">
                    <span>{feeling}</span>
                    <button
                      type="button"
                      onClick={() => setFeeling('')}
                      aria-label={isEn ? 'Remove mood' : 'Gỡ trạng thái'}
                      className="text-amber-700/70 dark:text-amber-300/70 hover:text-rose-600 transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {location.trim() && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-stone-200/75 dark:bg-stone-800 text-stone-700 dark:text-stone-200 text-xs font-medium">
                    <MapPin className="w-3 h-3 text-rose-500" strokeWidth={1.85} />
                    <span>{location.trim()}</span>
                    <button
                      type="button"
                      onClick={() => setLocation('')}
                      aria-label={isEn ? 'Remove location' : 'Gỡ địa điểm'}
                      className="text-stone-400 hover:text-rose-600 transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
              </div>
            )}

            {/* Main Writing Area OR Centered Fraunces Quote Card */}
            {activeBg ? (
              <div
                className={`${activeBg.className} rounded-2xl px-7 py-10 min-h-[220px] flex items-center justify-center shadow-[0_14px_34px_-14px_rgba(0,0,0,0.45)] ring-1 ring-inset ring-white/15 transition-all`}
              >
                <textarea
                  ref={textareaRef}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  rows={3}
                  maxLength={220}
                  placeholder={
                    isAdmin
                      ? isEn ? 'Write your announcement...' : 'Viết thông báo nổi bật...'
                      : isEn ? 'Write a short kitchen quote...' : 'Viết dòng chia sẻ nổi bật...'
                  }
                  className="w-full bg-transparent resize-none focus:outline-none text-center font-heading text-2xl sm:text-[28px] font-semibold tracking-[-0.015em] leading-[1.35] placeholder:text-current/60"
                />
              </div>
            ) : (
              <textarea
                ref={textareaRef}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={5}
                maxLength={3000}
                placeholder={
                  isAdmin
                    ? isEn
                      ? 'Share the full details of your announcement with the Bếp Việt community...'
                      : 'Nhập nội dung thông báo gửi tới cộng đồng Bếp Việt...'
                    : isEn
                      ? 'Share a cooking tip, kitchen moment, or favorite dish review...'
                      : 'Viết câu chuyện bếp núc, mẹo nấu ăn hay cảm nhận món ngon của bạn...'
                }
                className="w-full block bg-transparent resize-none text-base leading-relaxed text-stone-800 dark:text-stone-100 placeholder:text-stone-500 dark:placeholder:text-stone-400 focus:outline-none caret-amber-600"
              />
            )}
            <div role="group" aria-label={isEn ? 'Topic' : 'Chủ đề'} className="flex flex-wrap items-center gap-1.5 border-t border-stone-200 dark:border-stone-700 pt-3">
              {topicOptions.map((item) => {
                const label = isEn ? item.en : item.vi;
                const selected = topic === label;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setTopic(selected ? '' : label)}
                    className={`px-2 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                      selected
                        ? isAdmin
                          ? 'bg-rose-600 text-white shadow-xs'
                          : 'bg-amber-800 text-white shadow-xs'
                        : 'bg-stone-200/55 dark:bg-stone-800/75 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-800 hover:text-stone-900 dark:hover:text-stone-200'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {/* Attached Photo Frame */}
            {image && (
              <div className="relative rounded-2xl overflow-hidden bg-stone-200/70 dark:bg-stone-900 shadow-sm ring-1 ring-stone-900/10 dark:ring-white/10">
                <img
                  src={image}
                  alt={isEn ? 'Attached preview' : 'Ảnh đính kèm'}
                  className="w-full max-h-72 object-cover"
                />
                <div className="absolute top-3 right-3 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-full bg-stone-950/70 hover:bg-stone-950/90 text-white text-[11px] font-semibold backdrop-blur-md transition-colors"
                  >
                    {isEn ? 'Change photo' : 'Đổi ảnh'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setImage('')}
                    aria-label={isEn ? 'Remove photo' : 'Gỡ ảnh'}
                    className="w-7 h-7 rounded-full bg-stone-950/70 hover:bg-rose-600 text-white backdrop-blur-md flex items-center justify-center transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {photoError && (
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{photoError}</p>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoChange}
            className="hidden"
          />

          {/* Expandable Tool Drawer (Docked cleanly above bottom bar when opened) */}
          {activeTray !== 'none' && (
            <div className="px-4 sm:px-6 py-3 max-h-[min(40dvh,20rem)] overflow-y-auto overscroll-contain border-t border-stone-200/80 dark:border-stone-800 bg-white/75 dark:bg-[#221E1A] animate-in fade-in slide-in-from-bottom-1 duration-150 shrink-0">
              {activeTray === 'card-style' && !image && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-stone-700 dark:text-stone-200">
                      {isEn ? 'Editorial card tone' : 'Phông thẻ chữ nổi'}
                    </span>
                    {bgStyle && (
                      <button
                        type="button"
                        onClick={() => setBgStyle('')}
                        className="text-[11px] font-semibold text-stone-500 hover:text-amber-700 dark:hover:text-amber-300"
                      >
                        {isEn ? 'Plain text' : 'Về chữ thường'}
                      </button>
                    )}
                  </div>
                  {content.length > 220 && (
                    <p role="status" className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                      {isEn
                        ? 'Editorial card tone applies to posts up to 220 characters.'
                        : 'Phông thẻ chữ nổi chỉ áp dụng cho bài viết tối đa 220 ký tự.'}
                    </p>
                  )}
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {CULINARY_BG_STYLES.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={content.length > 220}
                        onClick={() => setBgStyle(bgStyle === preset.id ? '' : preset.id)}
                        className={`h-11 rounded-xl transition-all flex items-end p-1.5 ring-2 disabled:opacity-45 disabled:cursor-not-allowed ${preset.swatchClass} ${
                          bgStyle === preset.id
                            ? 'ring-stone-900 dark:ring-amber-300 scale-[1.03]'
                            : 'ring-transparent opacity-90 hover:opacity-100'
                        }`}
                      >
                        <span className="text-[10px] font-semibold text-white/95 truncate w-full text-left drop-shadow-xs">
                          {isEn ? preset.labelEn : preset.labelVi}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeTray === 'feeling' && [
                { heading: isEn ? 'How are you feeling?' : 'Bạn đang cảm thấy thế nào?', items: DAILY_FEELINGS },
                { heading: isEn ? 'In the kitchen' : 'Chuyện trong bếp', items: CULINARY_FEELINGS },
              ].map(({ heading, items }) => (
                <section key={heading} className="mb-3 last:mb-0">
                  <h3 className="mb-2 text-sm font-semibold text-stone-800 dark:text-stone-100">{heading}</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {items.map((item) => {
                      const value = `${item.emoji} ${isEn ? item.en : item.vi}`;
                      const selected = feeling === value;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => {
                            setFeeling(selected ? '' : value);
                            setActiveTray('none');
                          }}
                          className={`min-h-11 px-2 py-2 rounded-xl text-left text-sm leading-5 font-medium flex items-center gap-1.5 transition-colors ${
                            selected
                              ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200'
                              : 'bg-stone-100/80 dark:bg-stone-800/70 text-stone-700 dark:text-stone-200 hover:bg-stone-200/70 dark:hover:bg-stone-800'
                          }`}
                        >
                          <span className="text-lg leading-none shrink-0">{item.emoji}</span>
                          <span className="break-words min-w-0">{isEn ? item.en : item.vi}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}

              {activeTray === 'location' && (
                <div className="space-y-2">
                  <div className="relative flex items-center">
                    <MapPin className="w-3.5 h-3.5 text-stone-400 absolute left-3 pointer-events-none" strokeWidth={1.85} />
                    <input
                      ref={locationInputRef}
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      maxLength={100}
                      aria-label={isEn ? 'Search worldwide location' : 'Tìm kiếm địa điểm trên thế giới'}
                      placeholder={
                        isEn
                          ? 'Search any city, region, country, or eatery worldwide...'
                          : 'Tìm thành phố, tỉnh, quốc gia hoặc quán ăn trên thế giới...'
                      }
                      className="w-full min-h-10 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 pl-8 pr-8 py-2 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                    />
                    {locationSearching ? (
                      <Loader2 className="w-3.5 h-3.5 text-amber-600 animate-spin absolute right-3" aria-hidden="true" />
                    ) : location ? (
                      <button
                        type="button"
                        onClick={() => {
                          setLocation('');
                          setLocationResults([]);
                          setLocationSearchedQuery('');
                          locationInputRef.current?.focus();
                        }}
                        aria-label={isEn ? 'Clear location' : 'Xóa địa điểm'}
                        className="absolute right-2.5 w-6 h-6 rounded-full text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 flex items-center justify-center"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setLocation(isEn ? HOME_KITCHEN_LOCATION_EN : HOME_KITCHEN_LOCATION_VI);
                        setLocationResults([]);
                        setLocationSearchedQuery('');
                        setActiveTray('none');
                      }}
                      className="px-2.5 py-1 rounded-full bg-stone-100 dark:bg-stone-800 hover:bg-amber-100 dark:hover:bg-amber-950/60 text-[11px] font-medium text-stone-700 dark:text-stone-200 transition-colors"
                    >
                      {isEn ? HOME_KITCHEN_LOCATION_EN : HOME_KITCHEN_LOCATION_VI}
                    </button>
                    {locationOffline && (
                      <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                        {isEn ? 'Offline: searching countries' : 'Ngoại tuyến: tìm theo quốc gia'}
                      </span>
                    )}
                  </div>

                  {locationResults.length > 0 ? (
                    <div
                      role="listbox"
                      aria-label={isEn ? 'Worldwide location suggestions' : 'Gợi ý địa điểm toàn cầu'}
                      className="max-h-48 overflow-y-auto custom-scrollbar rounded-xl border border-stone-200/90 dark:border-stone-700/80 bg-white dark:bg-stone-900 divide-y divide-stone-100 dark:divide-stone-800"
                    >
                      {locationResults.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          role="option"
                          aria-selected={false}
                          onClick={() => handleSelectWorldLocation(item)}
                          className="w-full min-h-10 px-3 py-2 text-left hover:bg-amber-50/80 dark:hover:bg-amber-950/40 flex items-center justify-between gap-2 transition-colors"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                              {item.label}
                            </span>
                            {item.sublabel && (
                              <span className="block text-[11px] text-stone-500 dark:text-stone-400 truncate">
                                {item.sublabel}
                              </span>
                            )}
                          </span>
                          {item.countryCode && (
                            <span className="px-1.5 py-0.5 rounded bg-stone-100 dark:bg-stone-800 text-[10px] font-bold text-stone-600 dark:text-stone-300 shrink-0">
                              {item.countryCode}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  ) : location.trim().length >= 2 && !locationSearching && locationSearchedQuery === location.trim() ? (
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      {isEn
                        ? 'No matching places found. You can still keep your typed location.'
                        : 'Không tìm thấy địa điểm khớp. Bạn vẫn có thể giữ tên tự nhập.'}
                    </p>
                  ) : location.trim().length < 2 ? (
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      {isEn
                        ? 'Type at least 2 characters to search places worldwide.'
                        : 'Nhập ít nhất 2 ký tự để tìm mọi địa điểm trên thế giới.'}
                    </p>
                  ) : null}

                  <p className="text-[10px] text-stone-400 dark:text-stone-500">
                    © OpenStreetMap contributors (Photon)
                  </p>
                </div>
              )}

              {activeTray === 'emoji' && (
                <div className="grid grid-cols-6 sm:grid-cols-9 gap-1.5">
                  {CULINARY_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => insertEmoji(em)}
                      className="h-9 rounded-xl hover:bg-stone-200/70 dark:hover:bg-stone-800 flex items-center justify-center text-lg leading-none transition-transform hover:scale-115"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Sculpted Unified Bottom Utility & Publish Bar */}
          <div className="px-3 sm:px-5 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-stone-200/80 dark:border-stone-800 bg-white/60 dark:bg-[#171411] flex flex-col sm:flex-row items-center justify-between gap-2 shrink-0">
            <div className="flex w-full sm:w-auto justify-between items-center flex-wrap">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label={isEn ? 'Attach photo' : 'Đính kèm ảnh'}
                title={isEn ? 'Attach photo' : 'Đính kèm ảnh'}
                className={toolBtnClass(Boolean(image))}
              >
                <ImagePlus className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span className="hidden sm:inline">{isEn ? 'Photo' : 'Ảnh'}</span>
              </button>

              {!image && (
                <button
                  type="button"
                  onClick={() => toggleTray('card-style')}
                  aria-expanded={activeTray === 'card-style'}
                  aria-label={isEn ? 'Editorial card tone' : 'Thẻ màu'}
                  title={isEn ? 'Editorial card tone' : 'Thẻ màu'}
                  className={toolBtnClass(activeTray === 'card-style' || Boolean(bgStyle))}
                >
                  <Palette className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                  <span className="hidden sm:inline">{isEn ? 'Card' : 'Thẻ màu'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => toggleTray('feeling')}
                aria-expanded={activeTray === 'feeling'}
                aria-label={isEn ? 'Mood' : 'Trạng thái'}
                title={isEn ? 'Kitchen mood' : 'Trạng thái bếp'}
                className={toolBtnClass(activeTray === 'feeling' || Boolean(feeling))}
              >
                <UtensilsCrossed className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span className="hidden min-[375px]:inline">{isEn ? 'Mood' : 'Trạng thái'}</span>
              </button>

              <button
                type="button"
                onClick={() => toggleTray('location')}
                aria-expanded={activeTray === 'location'}
                aria-label={isEn ? 'Location' : 'Địa điểm'}
                title={isEn ? 'Location' : 'Địa điểm'}
                className={toolBtnClass(activeTray === 'location' || Boolean(location.trim()))}
              >
                <MapPin className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span className="hidden sm:inline">{isEn ? 'Place' : 'Địa điểm'}</span>
              </button>

              <button
                type="button"
                onClick={() => toggleTray('emoji')}
                title={isEn ? 'Emoji' : 'Biểu tượng'}
                aria-label={isEn ? 'Emoji' : 'Biểu tượng'}
                className={`inline-flex items-center justify-center w-10 h-11 rounded-xl transition-colors ${
                  activeTray === 'emoji'
                    ? 'bg-amber-100/90 dark:bg-amber-950/80 text-amber-800 dark:text-amber-200'
                    : 'text-stone-600 dark:text-stone-400 hover:bg-stone-200/60 dark:hover:bg-stone-800/90 hover:text-stone-900 dark:hover:text-stone-100'
                }`}
              >
                <Smile className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              </button>

              {!isAdmin && onSwitchToCreateRecipe && (
                <>
                  <span aria-hidden="true" className="mx-1 h-4 w-px bg-stone-200 dark:bg-stone-800" />
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSwitchToCreateRecipe();
                    }}
                    className="inline-flex items-center gap-1.5 min-h-11 px-1.5 rounded-xl text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100/80 dark:hover:bg-amber-950/60 transition-colors"
                  >
                    <span>{isEn ? 'Recipe' : 'Công thức'}</span>
                  </button>
                </>
              )}
            </div>

            <div className="flex w-full sm:w-auto items-center gap-2.5 ml-auto">
              {content.length > 0 && (
                <span className="text-[11px] font-medium tabular-nums text-stone-400 dark:text-stone-500">
                  {content.length}/{activeBg ? 220 : 3000}
                </span>
              )}
              <button
                type="submit"
                disabled={!canPublish}
                className={`inline-flex items-center justify-center flex-1 min-h-11 whitespace-nowrap px-5 rounded-xl text-sm font-semibold transition-all ${
                  canPublish
                    ? isAdmin
                      ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-[0_6px_18px_-6px_rgba(150,80,63,0.6)] active:scale-[0.98]'
                      : 'bg-amber-800 hover:bg-amber-900 text-white shadow-[0_6px_18px_-6px_rgba(138,79,47,0.6)] active:scale-[0.98]'
                    : 'bg-stone-200/90 dark:bg-stone-800 text-stone-600 dark:text-stone-400 cursor-not-allowed'
                }`}
              >
                {isAdmin
                  ? isEn ? 'Publish' : 'Đăng thông báo'
                  : original ? (isEn ? 'Resubmit for review' : 'Gửi lại để duyệt')
                  : isEn ? 'Publish' : 'Đăng bài'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
