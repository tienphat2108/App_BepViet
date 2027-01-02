import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CustomSelect } from './ui/CustomSelect';
import {
  ArrowUpRight,
  BookOpen,
  ChefHat,
  Edit3,
  GripHorizontal,
  MessageCircle,
  Play,
  Plus,
  Refrigerator,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useAccountScopedState } from '../hooks/useAccountScopedState';
import {
  CHATBOT_QUICK_PROMPTS,
  type ChatbotAction,
  type ChatbotKnowledgeEntry,
} from '../data/chatbotKnowledge';
import { foldForMatch, generateChatbotReply } from '../services/chatbotEngine';
import type { AppPreferences } from '../types';
import { applySetting, parseSettingRequest, settingLabel, settingValue, type SettingRequest } from '../services/assistantSettings';
import { getNextWaterReminderAt } from '../services/waterReminder';
import { loadPreferences } from '../services/preferences';
import {
  askTPhaseCookingAi,
  isAssistantIdentityQuestion,
  hasChatConsent,
} from '../services/tphaseChat';
import {
  actionToTarget,
  createCustomKnowledgeEntry,
  deleteCustomKnowledgeEntry,
  loadCustomChatbotKnowledge,
  saveCustomChatbotKnowledge,
  updateCustomKnowledgeEntry,
  type CustomChatbotActionTarget,
} from '../services/chatbotCustomKnowledge';
import { playSound } from '../services/sound';
import type {
  DailyMealPlan,
  Language,
  PantryItem,
  Recipe,
  RecipePantryMatch,
  UserDietaryProfile,
  UserHealthProfile,
} from '../types';
import { dateKey, loadFoodLog, summarizeDay } from '../services/foodApi';
import { loadWellnessLog } from '../services/wellnessLog';
import { AI_CHAT_CONSENT_KEY, updateConsentPurposes } from '../data/privacy';
import { getCloudClient } from '../services/cloudSync';

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  action?: ChatbotAction;
  aiAssisted?: boolean;
  localFallback?: boolean;
  createdAt: string;
}

interface Point {
  x: number;
  y: number;
}

export interface BepVietChatbotProps {
  prefs: AppPreferences;
  onUpdatePrefs: React.Dispatch<React.SetStateAction<AppPreferences>>;
  onCookingReminderChange: (enabled: boolean) => void;
  language: Language;
  recipes: Recipe[];
  userName?: string;
  storageOwner?: string;
  account?: string;
  extraKnowledge?: ChatbotKnowledgeEntry[];
  activeRecipe?: Recipe | null;
  pantryItems?: PantryItem[];
  pantryMatchMap?: Map<string, RecipePantryMatch>;
  healthProfile?: UserHealthProfile;
  mealPlan?: DailyMealPlan;
  dietaryProfile?: UserDietaryProfile;
  open: boolean;
  setOpen: (open: boolean) => void;
  onAction: (action: ChatbotAction) => void;
}

const POS_STORAGE_KEY = 'bepviet_chatbot_pos_v1';
const HISTORY_STORAGE_KEY = 'bepviet_chatbot_history_persisted_v1';
const BTN_SIZE = 48;
const MARGIN = 12;
const DRAG_THRESHOLD = 6;

function getViewport() {
  if (typeof window === 'undefined') return { w: 1280, h: 720 };
  return { w: window.innerWidth, h: window.innerHeight };
}

function getSafeInsets(vw: number) {
  let top = MARGIN;
  let bottom = vw < 1024 ? 72 : 16;

  if (typeof document !== 'undefined') {
    const header = document.querySelector('header');
    if (header) {
      const rect = header.getBoundingClientRect();
      if (rect.height > 0 && rect.height < 140) {
        top = Math.max(MARGIN, Math.round(rect.height) + 8);
      }
    }
    if (vw < 1024) {
      const bottomNav = document.querySelector<HTMLElement>('[data-mobile-bottom-nav="true"]');
      if (bottomNav) {
        const rect = bottomNav.getBoundingClientRect();
        if (rect.height > 0) {
          bottom = Math.max(bottom, Math.round(rect.height) + 8);
        }
      }
    }
  }

  return { top, bottom };
}

function getPanelSize(vw: number, vh: number) {
  const safe = getSafeInsets(vw);
  const availableH = Math.max(300, vh - safe.top - safe.bottom);
  return {
    w: Math.min(368, Math.max(280, vw - MARGIN * 2)),
    h: Math.min(520, availableH),
  };
}

function clampPoint(p: Point, boxW: number, boxH: number): Point {
  const { w, h } = getViewport();
  const safe = getSafeInsets(w);
  const maxX = Math.max(MARGIN, w - boxW - MARGIN);
  const maxY = Math.max(safe.top, h - boxH - safe.bottom);
  return {
    x: Math.max(MARGIN, Math.min(maxX, Math.round(p.x))),
    y: Math.max(safe.top, Math.min(maxY, Math.round(p.y))),
  };
}

function defaultButtonPoint(): Point {
  const { w, h } = getViewport();
  const safe = getSafeInsets(w);
  return clampPoint({ x: w - BTN_SIZE - 20, y: h - BTN_SIZE - safe.bottom }, BTN_SIZE, BTN_SIZE);
}

function loadSavedButtonPoint(): Point {
  try {
    const raw = localStorage.getItem(POS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Point>;
      if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
        const { w } = getViewport();
        // Nếu người dùng mở lại trên màn hình nhỏ với tọa độ cũ lưu từ desktop,
        // đặt gọn về góc dưới phải để không chắn tiêu đề trang.
        if (w < 1024 && (parsed.x > w - BTN_SIZE || parsed.y < 180)) {
          return defaultButtonPoint();
        }
        return clampPoint({ x: parsed.x, y: parsed.y }, BTN_SIZE, BTN_SIZE);
      }
    }
  } catch {
    // Dùng vị trí mặc định nếu bộ nhớ không đọc được.
  }
  return defaultButtonPoint();
}

function saveButtonPoint(point: Point): void {
  try {
    localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(point));
  } catch {
    // Bỏ qua lỗi lưu vị trí.
  }
}

function createWelcomeMessage(language: Language, userName?: string): ChatMessage {
  const isEn = language === 'en';
  const who = userName && userName !== 'Khách Ghé Thăm' ? ` ${userName}` : '';
  return {
    id: 'welcome',
    sender: 'bot',
    text: isEn
      ? `Hi${who}! I am the Bếp Việt Automated Assistant (AI/rule-based suggestions for reference only). Ask me about recipes, daily menus, calories, water reminders, or account settings. You can also drag me anywhere on the screen!`
      : `Chào${who}! Mình là Trợ lý tự động Bếp Việt (gợi ý tự động mang tính tham khảo, không thay thế tư vấn y tế). Bạn có thể hỏi nhanh về món ăn, calo, thực đơn, nhắc uống nước hay cài đặt tài khoản!`,
    createdAt: new Date().toISOString(),
  };
}

function historyKeyFor(owner?: string): string {
  const clean = (owner || 'guest').trim().toLowerCase() || 'guest';
  return `${HISTORY_STORAGE_KEY}:${clean}`;
}

function loadHistory(language: Language, userName?: string, owner?: string): ChatMessage[] {
  try {
    const raw = localStorage.getItem(historyKeyFor(owner));
    if (raw) {
      const parsed = JSON.parse(raw) as ChatMessage[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Khởi tạo cuộc trò chuyện mới.
  }
  return [createWelcomeMessage(language, userName)];
}

function computePanelPointFromButton(btn: Point): Point {
  const { w, h } = getViewport();
  const panel = getPanelSize(w, h);
  const onRightHalf = btn.x + BTN_SIZE / 2 > w / 2;
  const onBottomHalf = btn.y + BTN_SIZE / 2 > h / 2;

  const rawX = onRightHalf ? btn.x + BTN_SIZE - panel.w : btn.x;
  const rawY = onBottomHalf ? btn.y + BTN_SIZE - panel.h : btn.y;
  return clampPoint({ x: rawX, y: rawY }, panel.w, panel.h);
}

export const BepVietChatbot: React.FC<BepVietChatbotProps> = ({
  prefs,
  onUpdatePrefs,
  onCookingReminderChange,
  language,
  recipes,
  userName,
  storageOwner = 'guest',
  account,
  extraKnowledge,
  activeRecipe,
  pantryItems = [],
  pantryMatchMap,
  healthProfile,
  mealPlan,
  dietaryProfile,
  open,
  setOpen,
  onAction,
}) => {
  const isEn = language === 'en';
  const [mode, setMode] = useState<'chat' | 'train'>('chat');
  const [aiConsentAgreed, setAiConsentAgreed] = useState(() => hasChatConsent(account));
  const [sessionReady, setSessionReady] = useState(false);
  const pendingAi = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!account) return;
    let disposed = false;
    let unsubscribe: (() => void) | undefined;
    void getCloudClient().then(client => {
      if (disposed) return;
      const { data } = client.auth.onAuthStateChange((_, session) => {
        const ready = session?.user.id === account && !session.user.is_anonymous;
        if (!ready) pendingAi.current?.abort();
        setSessionReady(ready);
      });
      unsubscribe = () => data.subscription.unsubscribe();
    }).catch(() => setSessionReady(false));
    return () => {
      disposed = true;
      unsubscribe?.();
      pendingAi.current?.abort();
    };
  }, [account]);
  useEffect(() => {
    const syncConsent = () => {
      const agreed = hasChatConsent(account);
      if (!agreed) pendingAi.current?.abort();
      setAiConsentAgreed(agreed);
    };
    syncConsent();
    window.addEventListener('storage', syncConsent);
    window.addEventListener('bepviet-consent-changed', syncConsent);
    window.addEventListener('bepviet:withdraw-all', syncConsent);
    return () => {
      window.removeEventListener('storage', syncConsent);
      window.removeEventListener('bepviet-consent-changed', syncConsent);
      window.removeEventListener('bepviet:withdraw-all', syncConsent);
    };
  }, [open, account]);
  const [btnPos, setBtnPos] = useState<Point>(() => loadSavedButtonPoint());
  const [panelPos, setPanelPos] = useState<Point>(() => computePanelPointFromButton(loadSavedButtonPoint()));
  const [dragging, setDragging] = useState(false);
  const [messages, setMessages] = useAccountScopedState<ChatMessage[]>(
    storageOwner,
    () => loadHistory(language, userName, storageOwner),
    (nextMessages) => {
      try {
        localStorage.setItem(historyKeyFor(storageOwner), JSON.stringify(nextMessages.slice(-40)));
      } catch {
        // Bỏ qua lỗi bộ nhớ trình duyệt.
      }
    },
  );
  const chatEpochRef = useRef(0);
  const timersRef = useRef<Set<number>>(new Set());

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, ms);
    timersRef.current.add(id);
    return id;
  }, []);

  useEffect(() => {
    chatEpochRef.current += 1;
    setTyping(false);
  }, [storageOwner]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      chatEpochRef.current += 1;
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
    };
  }, []);
  const [draft, setDraft] = useState('');
  const [typing, setTyping] = useState(false);
  const [pending, setPending] = useState<SettingRequest | null>(null);
  const [checking, setChecking] = useState<SettingRequest | null>(null);
  useEffect(() => {
    setPending(null);
    setChecking(null);
  }, [open, mode, storageOwner]);

  const replySetting = (text: string) => setMessages(prev => [...prev, {
    id: 'settings-' + Date.now(), sender: 'bot', text, createdAt: new Date().toISOString(),
  }]);

  useEffect(() => {
    if (!checking) return;
    // The parent saves preferences and arms the water timer in its own effects.
    const timer = window.setTimeout(() => {
      const { enabled, key } = checking;
      const live = settingValue(prefs, checking) === enabled;
      const stored = settingValue(loadPreferences(), checking) === enabled;
      const scheduled = key !== 'water' || (getNextWaterReminderAt() !== null) === enabled;
      const label = settingLabel(checking, isEn);
      let result = isEn ? `${enabled ? 'Enabled' : 'Disabled'} ${label}.` : `Đã ${enabled ? 'bật' : 'tắt'} ${label}.`;
      if (!live || !scheduled) result = isEn ? 'Could not confirm this change. Check Settings.' : 'Chưa xác nhận được thay đổi. Bạn hãy kiểm tra Cài đặt.';
      else if (!stored) result += isEn ? ' Storage failed. This change may not persist.' : ' Chưa lưu được trên thiết bị, thay đổi có thể mất khi tải lại.';
      else if (key === 'water' && enabled) result += isEn
        ? ' Keep the app open. This does not enable background push.'
        : ' Hãy giữ ứng dụng mở. Tùy chọn này không tự bật thông báo đẩy khi đóng ứng dụng.';
      replySetting(result);
      setChecking(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [checking, prefs, isEn]);
  const [customEntries, setCustomEntries] = useAccountScopedState<ChatbotKnowledgeEntry[]>(
    storageOwner,
    () => loadCustomChatbotKnowledge(storageOwner),
    entries => saveCustomChatbotKnowledge(storageOwner, entries),
  );
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [kbKeywords, setKbKeywords] = useState('');
  const [kbAnswer, setKbAnswer] = useState('');
  const [kbActionTarget, setKbActionTarget] = useState<CustomChatbotActionTarget>('none');

  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastIsMobileRef = useRef<boolean>(getViewport().w < 1024);
  const dragStateRef = useRef<{
    target: 'button' | 'panel';
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [open, messages, typing]);

  useEffect(() => {
    if (open) {
      scheduleTimer(() => inputRef.current?.focus(), 60);
    }
  }, [open, scheduleTimer]);

  // Luôn giữ nút nổi và khung chat nằm gọn trong vùng an toàn (né thanh đầu trang và thanh điều hướng đáy).
  // Khi chuyển qua lại giữa giao diện máy tính và điện thoại, tự động hạ nút về góc dưới phải để tránh che tiêu đề.
  useEffect(() => {
    const reclamp = () => {
      const { w, h } = getViewport();
      const panel = getPanelSize(w, h);
      const isNowMobile = w < 1024;
      if (isNowMobile !== lastIsMobileRef.current) {
        lastIsMobileRef.current = isNowMobile;
        const freshBtn = defaultButtonPoint();
        setBtnPos(freshBtn);
        setPanelPos(computePanelPointFromButton(freshBtn));
        return;
      }
      setBtnPos((prev) => clampPoint(prev, BTN_SIZE, BTN_SIZE));
      setPanelPos((prev) => clampPoint(prev, panel.w, panel.h));
    };
    const rafId = window.requestAnimationFrame(reclamp);
    window.addEventListener('resize', reclamp);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', reclamp);
    };
  }, []);

  const openPanel = useCallback(() => {
    setPanelPos(computePanelPointFromButton(btnPos));
    setOpen(true);
    playSound('tap');
  }, [btnPos, setOpen]);

  const closePanel = useCallback(() => {
    setOpen(false);
  }, [setOpen]);

  const handleResetChat = () => {
    pendingAi.current?.abort();
    setPending(null);
    setChecking(null);
    chatEpochRef.current += 1;
    setTyping(false);
    setMessages([createWelcomeMessage(language, userName)]);
    playSound('tap');
  };

  // Kéo thả nút nổi bằng chuột hoặc cảm ứng
  const onButtonPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      target: 'button',
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: btnPos.x,
      originY: btnPos.y,
      moved: false,
    };
  };

  const onButtonPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const state = dragStateRef.current;
    if (!state || state.target !== 'button' || state.pointerId !== e.pointerId) return;
    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    if (!state.moved && Math.hypot(dx, dy) >= DRAG_THRESHOLD) {
      state.moved = true;
      setDragging(true);
    }
    if (state.moved) {
      const next = clampPoint({ x: state.originX + dx, y: state.originY + dy }, BTN_SIZE, BTN_SIZE);
      setBtnPos(next);
    }
  };

  const onButtonPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const state = dragStateRef.current;
    if (!state || state.target !== 'button' || state.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragStateRef.current = null;
    setDragging(false);

    if (state.moved) {
      const finalPos = clampPoint(
        { x: state.originX + (e.clientX - state.startX), y: state.originY + (e.clientY - state.startY) },
        BTN_SIZE,
        BTN_SIZE,
      );
      setBtnPos(finalPos);
      saveButtonPoint(finalPos);
    } else {
      openPanel();
    }
  };

  // Kéo thả khung chat khi đang mở bằng thanh tiêu đề
  const onHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      target: 'panel',
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: panelPos.x,
      originY: panelPos.y,
      moved: false,
    };
  };

  const onHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state || state.target !== 'panel' || state.pointerId !== e.pointerId) return;
    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    if (!state.moved && Math.hypot(dx, dy) >= DRAG_THRESHOLD) {
      state.moved = true;
      setDragging(true);
    }
    if (state.moved) {
      const { w, h } = getViewport();
      const panel = getPanelSize(w, h);
      const next = clampPoint({ x: state.originX + dx, y: state.originY + dy }, panel.w, panel.h);
      setPanelPos(next);
    }
  };

  const onHeaderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state || state.target !== 'panel' || state.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragStateRef.current = null;
    setDragging(false);

    if (state.moved) {
      const { w, h } = getViewport();
      const panel = getPanelSize(w, h);
      const finalPanel = clampPoint(
        { x: state.originX + (e.clientX - state.startX), y: state.originY + (e.clientY - state.startY) },
        panel.w,
        panel.h,
      );
      setPanelPos(finalPanel);
      // Đồng bộ nút thu gọn theo góc của khung chat vừa kéo tới
      const syncedBtn = clampPoint(
        {
          x: finalPanel.x + panel.w / 2 > w / 2 ? finalPanel.x + panel.w - BTN_SIZE : finalPanel.x,
          y: finalPanel.y + panel.h / 2 > h / 2 ? finalPanel.y + panel.h - BTN_SIZE : finalPanel.y,
        },
        BTN_SIZE,
        BTN_SIZE,
      );
      setBtnPos(syncedBtn);
      saveButtonPoint(syncedBtn);
    }
  };

  const sendMessage = (raw: string) => {
    const text = raw.trim();
    if (!text || typing || checking) return;
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setDraft('');
    const answer = text.trim().toLowerCase().replace(/[.!]+$/, '');
    const request = parseSettingRequest(text);
    if (pending || request) {
      setPending(null);
      if (pending && /^(có|co|đồng ý|dong y|xác nhận|xac nhan|yes|ok)$/.test(answer)) {
        onUpdatePrefs(prev => applySetting(prev, pending));
        if (pending.key === 'cooking') onCookingReminderChange(pending.enabled);
        setChecking(pending);
      } else if (request === 'unsupported') {
        replySetting(isEn ? 'I cannot change this setting. Nothing changed.' : 'Mình chưa hỗ trợ thay đổi này. Cài đặt vẫn giữ nguyên.');
      } else if (request) {
        setPending(request);
        const label = settingLabel(request, isEn);
        replySetting(isEn ? `Do you want to ${request.enabled ? 'enable' : 'disable'} ${label}? Reply Yes or No.`
          : `Bạn có muốn ${request.enabled ? 'bật' : 'tắt'} ${label} không? Trả lời Có hoặc Không.`);
      } else {
        replySetting(isEn ? 'Cancelled. Nothing changed.' : 'Đã hủy. Cài đặt vẫn giữ nguyên.');
      }
      return;
    }
    setTyping(true);
    playSound('tap');

    const epoch = chatEpochRef.current;
    const respond = async () => {
      const mergedExtra = [...customEntries, ...(extraKnowledge ?? [])];
      const today = dateKey();
      const todayFood = summarizeDay(loadFoodLog()[today] || []);
      const todayWaterMl = loadWellnessLog().waterByDate[today] || 0;
      const waterTargetMl = Math.round((healthProfile?.weight || 60) * 35);
      const localReply = generateChatbotReply(text, {
        language,
        recipes,
        userName,
        extraKnowledge: mergedExtra,
        activeRecipe,
        pantryItems,
        pantryMatchMap,
        healthProfile,
        todayCaloriesConsumed: todayFood.calories,
        todayWaterMl,
        waterTargetMl,
        mealPlan,
        dietaryProfile,
      });

      const folded = foldForMatch(text);
      const id = localReply.matchedId || '';
      const isAppContext =
        id.startsWith('ctx-') ||
        id.startsWith('custom-') ||
        (id.startsWith('sys-') && !isAssistantIdentityQuestion(folded));

      let finalText = localReply.text;
      let finalAction = localReply.action;
      let usedExternalAi = false;
      let localFallback = false;
      if (account && sessionReady && aiConsentAgreed && !isAppContext && epoch === chatEpochRef.current) {
        const controller = new AbortController();
        pendingAi.current = controller;
        const aiReply = await askTPhaseCookingAi(text, account, controller.signal);
        if (pendingAi.current === controller) pendingAi.current = null;
        localFallback = !aiReply && !controller.signal.aborted;
        if (aiReply && !controller.signal.aborted) {
          if (aiReply.blocked) {
            finalText = aiReply.reply;
            finalAction = undefined;
            usedExternalAi = true;
          } else if (aiReply.mode !== 'khong-khop' || id === 'fallback') {
            finalText = aiReply.reply;
            usedExternalAi = true;
            if (aiReply.mode === 'danh-tinh' || aiReply.mode === 'xa-giao') {
              finalAction = undefined;
            }
          }
        }
      }

      if (epoch !== chatEpochRef.current) return;
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          sender: 'bot',
          text: finalText,
          action: finalAction,
          aiAssisted: usedExternalAi,
          localFallback,
          createdAt: new Date().toISOString(),
        },
      ]);
      setTyping(false);
    };

    scheduleTimer(() => {
      void respond();
    }, 180);
  };

  const resetKbForm = () => {
    setEditingEntryId(null);
    setKbKeywords('');
    setKbAnswer('');
    setKbActionTarget('none');
  };

  const handleSaveKbEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!kbKeywords.trim() || !kbAnswer.trim()) return;
    if (editingEntryId) {
      setCustomEntries((prev) =>
        updateCustomKnowledgeEntry(prev, editingEntryId, {
          keywordsText: kbKeywords,
          answer: kbAnswer,
          actionTarget: kbActionTarget,
        })
      );
    } else {
      const created = createCustomKnowledgeEntry({
        keywordsText: kbKeywords,
        answer: kbAnswer,
        actionTarget: kbActionTarget,
      });
      if (created) {
        setCustomEntries((prev) => [created, ...prev]);
      }
    }
    playSound('tap');
    resetKbForm();
  };

  const handleEditKbEntry = (entry: ChatbotKnowledgeEntry) => {
    setEditingEntryId(entry.id);
    setKbKeywords(entry.keywords.join(', '));
    setKbAnswer(entry.answerVi);
    setKbActionTarget(actionToTarget(entry.action));
  };

  const handleDeleteKbEntry = (id: string) => {
    setCustomEntries((prev) => deleteCustomKnowledgeEntry(prev, id));
    if (editingEntryId === id) resetKbForm();
  };

  const handleTestKbEntry = (entry: ChatbotKnowledgeEntry) => {
    const sampleQ = entry.keywords[0];
    if (!sampleQ) return;
    setMode('chat');
    scheduleTimer(() => sendMessage(sampleQ), 40);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(draft);
  };

  const handleActionClick = (action: ChatbotAction) => {
    onAction(action);
    if (getViewport().w < 768) {
      setOpen(false);
    }
  };

  const { w: vw, h: vh } = getViewport();
  const panelSize = getPanelSize(vw, vh);

  return (
    <>
      {/* Nút nổi có thể kéo đặt bất kỳ đâu trên màn hình */}
      {!open && (
        <button
          type="button"
          onPointerDown={onButtonPointerDown}
          onPointerMove={onButtonPointerMove}
          onPointerUp={onButtonPointerUp}
          onPointerCancel={onButtonPointerUp}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openPanel();
            }
          }}
          aria-label={isEn ? 'Open Bếp Việt Assistant (drag to move)' : 'Mở Trợ lý Bếp Việt (kéo để di chuyển)'}
          title={isEn ? 'Bếp Việt Assistant · Drag to move anywhere' : 'Trợ lý Bếp Việt · Kéo để di chuyển tùy ý'}
          style={{
            width: BTN_SIZE,
            height: BTN_SIZE,
            left: btnPos.x,
            top: btnPos.y,
          }}
          className={`fixed z-30 rounded-2xl bg-gradient-to-br from-amber-600 via-orange-600 to-rose-600 text-white shadow-xl shadow-amber-950/25 border border-white/25 hidden sm:flex items-center justify-center touch-none select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2 transition-[box-shadow,filter] duration-150 ${
            dragging ? 'cursor-grabbing shadow-2xl brightness-105' : 'cursor-grab hover:brightness-110 hover:shadow-2xl'
          }`}
        >
          <ChefHat className="w-6 h-6" />
          <span
            aria-hidden="true"
            className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-white dark:bg-stone-900 text-amber-600 dark:text-amber-400 shadow-sm flex items-center justify-center border border-amber-200 dark:border-stone-700"
          >
            <MessageCircle className="w-3 h-3 fill-current" />
          </span>
        </button>
      )}

      {/* Khung trò chuyện nổi, kéo thả được bằng thanh tiêu đề */}
      {open && (
        <section
          role="dialog"
          aria-label={isEn ? 'Bếp Việt Assistant' : 'Trợ lý Bếp Việt'}
          style={{
            width: panelSize.w,
            height: panelSize.h,
            left: panelPos.x,
            top: panelPos.y,
          }}
          className={`fixed z-[45] rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-2xl shadow-stone-950/30 flex flex-col overflow-hidden ${
            dragging ? 'select-none ring-2 ring-amber-500/50' : ''
          }`}
        >
          {/* Header kéo thả */}
          <div
            onPointerDown={onHeaderPointerDown}
            onPointerMove={onHeaderPointerMove}
            onPointerUp={onHeaderPointerUp}
            onPointerCancel={onHeaderPointerUp}
            title={isEn ? 'Drag header to move window' : 'Giữ và kéo thanh này để di chuyển khung chat'}
            className={`px-4 py-3 bg-amber-700 dark:bg-amber-800 text-white flex items-center justify-between gap-2 touch-none select-none ${
              dragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                <ChefHat className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm font-heading font-semibold leading-tight truncate">
                    {isEn ? 'Bếp Việt AI Assistant' : 'Trợ lý tự động Bếp Việt'}
                  </h3>
                  <GripHorizontal className="w-3.5 h-3.5 opacity-70 shrink-0" aria-hidden="true" />
                </div>
                <p className="text-[10px] text-white/85 truncate">
                  {isEn ? 'Automated assistant - estimates for reference' : 'Trả lời tự động - gợi ý mang tính tham khảo'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setMode((prev) => (prev === 'chat' ? 'train' : 'chat'))}
                aria-pressed={mode === 'train'}
                title={isEn ? 'Teach custom Q&A knowledge' : 'Quản lý & dạy thêm kiến thức riêng cho Trợ lý'}
                className={`h-8 px-2 rounded-xl text-[11px] font-bold flex items-center gap-1 transition-colors ${
                  mode === 'train'
                    ? 'bg-white text-amber-700 shadow-xs'
                    : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{isEn ? 'Train' : 'Dạy thêm'}</span>
                {customEntries.length > 0 && (
                  <span
                    className={`px-1 rounded-full text-[9px] tabular-nums ${
                      mode === 'train' ? 'bg-amber-100 text-amber-800' : 'bg-white/25 text-white'
                    }`}
                  >
                    {customEntries.length}
                  </span>
                )}
              </button>
              {mode === 'chat' && (
                <button
                  type="button"
                  onClick={handleResetChat}
                  title={isEn ? 'Start new chat' : 'Bắt đầu cuộc trò chuyện mới'}
                  aria-label={isEn ? 'Start new chat' : 'Bắt đầu cuộc trò chuyện mới'}
                  className="w-8 h-8 rounded-xl hover:bg-white/15 flex items-center justify-center transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={closePanel}
                title={isEn ? 'Minimize' : 'Thu gọn'}
                aria-label={isEn ? 'Minimize assistant' : 'Thu gọn trợ lý'}
                className="w-8 h-8 rounded-xl hover:bg-white/15 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Dải ngữ cảnh đang mở (món ăn hoặc tủ lạnh) */}
          {mode === 'chat' && (activeRecipe || pantryItems.length > 0) && (
            <div className="px-3.5 py-2 bg-amber-50/80 dark:bg-amber-950/30 border-b border-amber-200/70 dark:border-amber-900/50 flex flex-wrap items-center gap-1.5 text-[10px]">
              {activeRecipe && (
                <button
                  type="button"
                  onClick={() =>
                    sendMessage(
                      isEn ? 'Can I substitute ingredients in this dish?' : 'Món này thay nguyên liệu được không?'
                    )
                  }
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white dark:bg-stone-900 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-bold max-w-full truncate hover:bg-amber-100/70 dark:hover:bg-amber-950/60 transition-colors"
                  title={isEn ? 'Ask about this dish' : 'Hỏi nhanh về món đang xem'}
                >
                  <ChefHat className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    {isEn ? `Viewing: ${activeRecipe.titleEn || activeRecipe.title}` : `Đang xem: ${activeRecipe.title}`}
                  </span>
                </button>
              )}
              {pantryItems.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    sendMessage(
                      isEn ? 'What can I cook from my fridge tonight?' : 'Tủ lạnh nhà mình tối nay nấu gì?'
                    )
                  }
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white dark:bg-stone-900 border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-bold hover:bg-emerald-50 dark:hover:bg-emerald-950/60 transition-colors"
                >
                  <Refrigerator className="w-3 h-3 shrink-0" />
                  <span>
                    {isEn ? `Fridge: ${pantryItems.length} items` : `Tủ lạnh: ${pantryItems.length} món`}
                  </span>
                </button>
              )}
            </div>
          )}

          {mode === 'train' ? (
            <div className="flex-1 overflow-y-auto overscroll-contain p-3.5 space-y-3.5 bg-stone-50/70 dark:bg-stone-950/40 custom-scrollbar">
              <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-extrabold text-stone-900 dark:text-stone-100">
                    {editingEntryId
                      ? isEn
                        ? 'Edit Custom Answer'
                        : 'Sửa kiến thức đã dạy'
                      : isEn
                        ? 'Teach New Q&A'
                        : 'Dạy kiến thức mới cho Trợ lý'}
                  </h4>
                  {editingEntryId && (
                    <button
                      type="button"
                      onClick={resetKbForm}
                      className="text-[11px] font-semibold text-stone-500 hover:text-stone-800 dark:hover:text-stone-200"
                    >
                      {isEn ? 'Cancel' : 'Hủy sửa'}
                    </button>
                  )}
                </div>

                <form onSubmit={handleSaveKbEntry} className="space-y-2">
                  <div>
                    <label htmlFor="kb-keywords" className="block text-[10px] font-bold text-stone-500 dark:text-stone-400 mb-1">
                      {isEn ? 'Trigger phrases (comma separated)' : 'Câu hỏi / từ khóa kích hoạt (cách nhau bằng dấu phẩy)'}
                    </label>
                    <input
                      id="kb-keywords"
                      type="text"
                      value={kbKeywords}
                      onChange={(e) => setKbKeywords(e.target.value)}
                      placeholder={isEn ? 'e.g. secret pork tip, how to braise soft pork' : 'vd: bí quyết kho thịt mềm, kho thịt sao cho ngon'}
                      className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                    />
                  </div>
                  <div>
                    <label htmlFor="kb-answer" className="block text-[10px] font-bold text-stone-500 dark:text-stone-400 mb-1">
                      {isEn ? 'Assistant reply' : 'Câu trả lời của Trợ lý'}
                    </label>
                    <textarea
                      id="kb-answer"
                      rows={3}
                      value={kbAnswer}
                      onChange={(e) => setKbAnswer(e.target.value)}
                      placeholder={isEn ? 'Write the exact answer the assistant should reply...' : 'Nhập nội dung Trợ lý sẽ trả lời khi gặp câu hỏi này...'}
                      className="w-full px-3 py-2 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30 resize-none"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <CustomSelect<CustomChatbotActionTarget>
                      ariaLabel={isEn ? 'Optional quick action' : 'Nút mở nhanh kèm theo'}
                      size="sm"
                      className="flex-1 min-w-0"
                      value={kbActionTarget}
                      onChange={setKbActionTarget}
                      options={[
                        { value: 'none', label: isEn ? 'No quick button' : 'Không gắn nút mở nhanh' },
                        { value: 'discover', label: isEn ? 'Button: Open Discover' : 'Nút: Mở Khám phá' },
                        { value: 'daily-menu', label: isEn ? 'Button: Open Menu' : 'Nút: Mở Thực đơn' },
                        { value: 'nutrition', label: isEn ? 'Button: Open Nutrition' : 'Nút: Mở Dinh dưỡng' },
                        { value: 'shopping', label: isEn ? 'Button: Open Grocery/Fridge' : 'Nút: Mở Đi chợ & Tủ lạnh' },
                        { value: 'settings', label: isEn ? 'Button: Open Settings' : 'Nút: Mở Cài đặt' },
                      ]}
                      buttonClassName="h-9 px-2.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-[11px] font-medium text-stone-700 dark:text-stone-200"
                    />
                    <button
                      type="submit"
                      disabled={!kbKeywords.trim() || !kbAnswer.trim()}
                      className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{editingEntryId ? (isEn ? 'Save' : 'Cập nhật') : (isEn ? 'Teach' : 'Lưu dạy')}</span>
                    </button>
                  </div>
                </form>
              </div>

              {/* Danh sách kiến thức đã dạy */}
              <div className="space-y-2">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400 px-0.5">
                  {isEn
                    ? `Saved custom knowledge (${customEntries.length})`
                    : `Kiến thức riêng đã dạy (${customEntries.length})`}
                </span>
                {customEntries.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-stone-200 dark:border-stone-800 p-4 text-center text-[11px] text-stone-500 dark:text-stone-400">
                    {isEn
                      ? 'No custom Q&A added yet. Teach your family cooking secrets or custom answers above!'
                      : 'Chưa có kiến thức tự dạy nào. Bạn có thể thêm bí quyết bếp nhà hoặc câu hỏi riêng ngay ở khung trên.'}
                  </p>
                ) : (
                  customEntries.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-3 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap gap-1 min-w-0">
                          {entry.keywords.map((kw, idx) => (
                            <span
                              key={idx}
                              className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-800/60 text-[10px] font-bold text-amber-800 dark:text-amber-300"
                            >
                              {kw}
                            </span>
                          ))}
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleTestKbEntry(entry)}
                            title={isEn ? 'Test in chat' : 'Hỏi thử ngay'}
                            aria-label={isEn ? 'Test in chat' : 'Hỏi thử ngay'}
                            className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors"
                          >
                            <Play className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEditKbEntry(entry)}
                            title={isEn ? 'Edit' : 'Chỉnh sửa'}
                            aria-label={isEn ? 'Edit' : 'Chỉnh sửa'}
                            className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteKbEntry(entry.id)}
                            title={isEn ? 'Delete' : 'Xóa'}
                            aria-label={isEn ? 'Delete' : 'Xóa'}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed line-clamp-3">
                        {entry.answerVi}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Nội dung hội thoại */}
              <div
                ref={listRef}
                className="flex-1 overflow-y-auto overscroll-contain p-3.5 space-y-3 bg-stone-50/70 dark:bg-stone-950/40 custom-scrollbar"
              >
            {messages.map((msg) => {
              const isUser = msg.sender === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line shadow-2xs ${
                      isUser
                        ? 'bg-amber-600 text-white rounded-br-md font-medium'
                        : 'bg-white dark:bg-stone-800/90 text-stone-800 dark:text-stone-100 border border-stone-200/80 dark:border-stone-700/80 rounded-bl-md'
                    }`}
                  >
                    {(msg.aiAssisted || msg.localFallback) && (
                      <span className="mb-1 inline-block px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                        {msg.aiAssisted
                          ? (isEn ? 'AI-generated suggestion (for reference)' : 'Gợi ý bởi AI - chỉ mang tính tham khảo')
                          : (isEn ? 'Answered on this device' : 'Trả lời trên thiết bị này')}
                      </span>
                    )}
                    <div>{msg.text}</div>
                    {msg.action && (
                      <button
                        type="button"
                        onClick={() => handleActionClick(msg.action!)}
                        className="mt-2.5 w-full min-h-8 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[11px] font-bold flex items-center justify-between gap-1.5 transition-colors"
                      >
                        <span className="truncate">{isEn ? msg.action.labelEn : msg.action.labelVi}</span>
                        <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {typing && (
              <div className="flex items-start">
                <div className="px-3.5 py-2.5 rounded-2xl rounded-bl-md bg-white dark:bg-stone-800 border border-stone-200/80 dark:border-stone-700/80 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 typing-dot" style={{ animationDelay: '0ms' }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 typing-dot" style={{ animationDelay: '180ms' }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 typing-dot" style={{ animationDelay: '360ms' }} />
                </div>
              </div>
            )}

            {/* Gợi ý nhanh khi mới mở */}
            {messages.length <= 2 && !typing && (
              <div className="pt-1 space-y-1.5">
                <p className="text-[11px] font-semibold text-stone-500 dark:text-stone-400 flex items-center gap-1 px-0.5">
                  <MessageCircle className="w-3 h-3 text-amber-500" />
                  {isEn ? 'Quick questions' : 'Câu hỏi gợi ý'}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {CHATBOT_QUICK_PROMPTS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => sendMessage(isEn ? item.en : item.vi)}
                      className="text-left px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-800 hover:bg-amber-50 dark:hover:bg-stone-700 border border-stone-200 dark:border-stone-700 hover:border-amber-400 text-[11px] font-semibold text-stone-700 dark:text-stone-200 transition-colors"
                    >
                      {isEn ? item.en : item.vi}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Ô nhập câu hỏi */}
          <form
            onSubmit={handleSubmit}
            className="p-3 border-t border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-1.5"
          >
            {account && sessionReady && (
              <label className="flex items-start gap-2 px-0.5 pb-1 text-[11px] text-stone-600 dark:text-stone-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={aiConsentAgreed}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    if (!checked) pendingAi.current?.abort();
                    try {
                      if (checked) localStorage.setItem(AI_CHAT_CONSENT_KEY, account);
                      else localStorage.removeItem(AI_CHAT_CONSENT_KEY);
                      setAiConsentAgreed(checked);
                      updateConsentPurposes({ aiChatAssistant: checked });
                    } catch {
                      setAiConsentAgreed(false);
                    }
                  }}
                  className="mt-0.5 rounded border-stone-300 text-amber-600 focus:ring-amber-500"
                />
                <span>
                  {isEn
                    ? 'Allow TPhase to process my questions. Avoid personal details. History stays on this device.'
                    : 'Đồng ý gửi câu hỏi tới TPhase. Tránh nhập thông tin cá nhân. Lịch sử chỉ lưu trên thiết bị này.'}
                </span>
              </label>
            )}
            {pending && <div className="mb-2 flex gap-2">
              {[isEn ? 'Yes' : 'Có', isEn ? 'No' : 'Không'].map(answer => (
                <button type="button" key={answer} onClick={() => sendMessage(answer)}
                  className="min-h-11 flex-1 rounded-xl border border-stone-400 text-sm font-semibold text-stone-900 dark:text-stone-100">{answer}</button>
              ))}
            </div>}
            <div className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={isEn ? 'Ask about dishes, calories, settings...' : 'Hỏi về món ăn, calo, cài đặt...'}
                aria-label={isEn ? 'Message Bếp Việt Assistant' : 'Nhập câu hỏi cho Trợ lý Bếp Việt'}
                className="flex-1 min-h-10 px-3.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-amber-500 focus:bg-white dark:focus:bg-stone-900 transition-colors"
              />
              <button
                type="submit"
                disabled={!draft.trim() || typing}
                aria-label={isEn ? 'Send message' : 'Gửi câu hỏi'}
                className="h-10 px-3.5 shrink-0 rounded-xl bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white disabled:opacity-40 text-white dark:text-stone-900 text-xs font-bold flex items-center justify-center transition-colors shadow-sm"
              >
                {isEn ? 'Send' : 'Gửi'}
              </button>
            </div>
            <p className="text-[10px] text-stone-400 dark:text-stone-500 text-center">
              {isEn ? 'Drag the icon or header to place anywhere on screen.' : 'Kéo biểu tượng hoặc thanh tiêu đề để đặt ở bất kỳ đâu.'}
            </p>
          </form>
            </>
          )}
        </section>
      )}
    </>
  );
};
