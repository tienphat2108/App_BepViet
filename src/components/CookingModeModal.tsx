import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  Volume2,
  VolumeX,
  RotateCcw,
  Sun,
  Check,
  Mic,
  MicOff,
  ArrowLeftRight,
} from 'lucide-react';
import { Recipe, Language, RecipePantryMatch } from '../types';
import { getTranslation } from '../utils/i18n';
import { playSound } from '../services/sound';
import { scaleAmount, scaleFactor, scaleInstructionText } from '../utils/servings';
import {
  extractRecipeCookware,
  extractStepCookware,
  extractStepIngredients,
  getIngredientSubstitution,
  parseVoiceCookingAction,
} from '../utils/cookingHelpers';
import { filterDishRescues } from '../utils/dishRescue';
import { formatScaledMeasure, missingAmountsNotice } from '../utils/recipeLocalization';
import type { PantryDeductionInput } from '../utils/pantry';

import { useModalA11y } from '../hooks/useModalA11y';

interface CookingModeModalProps {
  recipe: Recipe;
  onClose: () => void;
  onRequestPhotoVerification: (recipe: Recipe) => void;
  onQuickFinishCook?: (recipe: Recipe, servings: number, logCalories: boolean, saveLeftover: boolean) => void;
  onPinBackgroundTimer?: (label: string, seconds: number, recipeTitle?: string) => void;
  personalNote?: string;
  language: Language;
  defaultServings?: number;
  pantryMatch?: RecipePantryMatch;
  onDeductPantry?: (deductions: PantryDeductionInput[]) => void;
}

export const CookingModeModal: React.FC<CookingModeModalProps> = ({
  recipe,
  onClose,
  onRequestPhotoVerification,
  onQuickFinishCook,
  onPinBackgroundTimer,
  personalNote,
  language,
  defaultServings,
  pantryMatch,
  onDeductPantry,
}) => {
  useModalA11y(true, onClose);

  const t = getTranslation(language);
  const isEn = language === 'en';

  const [phase, setPhase] = useState<'prep' | 'cook'>('prep');
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [secondsRemaining, setSecondsRemaining] = useState<number>(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const secondsRemainingRef = useRef(0);
  secondsRemainingRef.current = secondsRemaining;
  const timerEndsAtRef = useRef<number | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [autoRead, setAutoRead] = useState(false);
  const [largeText, setLargeText] = useState(false);
  const [handsFreeMode, setHandsFreeMode] = useState(false);
  const [stayAwake, setStayAwake] = useState(false);
  const [userDisabledWakeLock, setUserDisabledWakeLock] = useState(false);
  const [timerFinishedNotice, setTimerFinishedNotice] = useState<string | null>(null);
  const [deductedDone, setDeductedDone] = useState(false);
  const [showIngredientsPanel, setShowIngredientsPanel] = useState(false);
  const [showRescuePanel, setShowRescuePanel] = useState(false);
  const [selectedRescueId, setSelectedRescueId] = useState<string>('');
  const [checkedIngredientIndices, setCheckedIngredientIndices] = useState<number[]>([]);
  const [checkedCookwareIds, setCheckedCookwareIds] = useState<string[]>([]);
  const [openSubIndex, setOpenSubIndex] = useState<number | null>(null);
  const [voiceActive, setVoiceActive] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);
  const [servings, setServings] = useState(() => Math.min(12, Math.max(1, defaultServings ?? recipe.servings)));
  const [logCaloriesOnFinish, setLogCaloriesOnFinish] = useState(true);
  const [saveLeftoverOnFinish, setSaveLeftoverOnFinish] = useState(false);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const timerRef = useRef<any>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const recognitionRef = useRef<{
    stop: () => void;
    start?: () => void;
    onend?: (() => void) | null;
    onresult?: ((event: unknown) => void) | null;
    onerror?: (() => void) | null;
  } | null>(null);
  const voiceWantedRef = useRef(false);
  const voiceActionRef = useRef<(transcript: string) => void>(() => {});

  const supportsVoice =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
        (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
          .webkitSpeechRecognition
    );

  const factor = scaleFactor(servings, recipe.servings);

  const pantryDeductionCandidates = useMemo(() => {
    if (!pantryMatch) return [];
    const unique: Array<{ pantryItemId: string; pantryName: string; pantryQty: string; usedQty: string }> = [];
    const seen = new Set<string>();
    for (const entry of pantryMatch.ingredientStatuses) {
      if (entry.status !== 'pantry' || !entry.matchedPantryItem) continue;
      if (seen.has(entry.matchedPantryItem.id)) continue;
      seen.add(entry.matchedPantryItem.id);
      unique.push({
        pantryItemId: entry.matchedPantryItem.id,
        pantryName: isEn && entry.matchedPantryItem.nameEn ? entry.matchedPantryItem.nameEn : entry.matchedPantryItem.name,
        pantryQty: entry.matchedPantryItem.quantity,
        usedQty: `${scaleAmount(entry.ingredient.amount, factor, entry.ingredient.unit)} ${entry.ingredient.unit}`.trim(),
      });
    }
    return unique;
  }, [pantryMatch, factor, isEn]);

  const [selectedDeductionIds, setSelectedDeductionIds] = useState<string[]>(() =>
    pantryDeductionCandidates.map((item) => item.pantryItemId),
  );

  useEffect(() => {
    setSelectedDeductionIds(pantryDeductionCandidates.map((item) => item.pantryItemId));
  }, [pantryDeductionCandidates]);

  const toggleDeductionId = (id: string) => {
    setSelectedDeductionIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleConfirmPantryDeduction = () => {
    if (!onDeductPantry || selectedDeductionIds.length === 0) return;
    const deductions: PantryDeductionInput[] = pantryDeductionCandidates
      .filter((item) => selectedDeductionIds.includes(item.pantryItemId))
      .map((item) => ({
        pantryItemId: item.pantryItemId,
        usedQuantity: item.usedQty,
      }));
    if (deductions.length === 0) return;
    onDeductPantry(deductions);
    setDeductedDone(true);
  };

  const wakeRequest = useRef(0);
  const acquireWakeLock = async () => {
    const request = ++wakeRequest.current;
    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void>; addEventListener?: (type: string, cb: () => void) => void }> };
      };
      if (!nav.wakeLock) return;
      const sentinel = await nav.wakeLock.request('screen');
      if (request !== wakeRequest.current) {
        await sentinel.release();
        return;
      }
      // Xóa ref khi hệ điều hành tự nhả Wake Lock lúc chuyển app để quay lại tự xin lại được.
      sentinel.addEventListener?.('release', () => {
        if (wakeLockRef.current === sentinel) wakeLockRef.current = null;
      });
      wakeLockRef.current = sentinel;
      setStayAwake(true);
    } catch {
      if (request === wakeRequest.current) setStayAwake(false);
    }
  };

  // Tự giữ sáng màn hình khi bước vào nấu và tự khôi phục nếu người dùng chuyển tab rồi quay lại
  const toggleStayAwake = async () => {
    if (stayAwake) {
      wakeRequest.current++;
      setUserDisabledWakeLock(true);
      try {
        await wakeLockRef.current?.release();
      } catch {
        // ignore release errors
      }
      wakeLockRef.current = null;
      setStayAwake(false);
      return;
    }
    setUserDisabledWakeLock(false);
    await acquireWakeLock();
  };

  useEffect(() => {
    if (phase === 'cook' && !stayAwake && !userDisabledWakeLock) {
      void acquireWakeLock();
    }
  }, [phase, stayAwake, userDisabledWakeLock]);

  const stayAwakeRef = useRef(stayAwake);
  stayAwakeRef.current = stayAwake;

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && stayAwakeRef.current && !wakeLockRef.current) {
        void acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      wakeRequest.current++;
      void wakeLockRef.current?.release().catch(() => {});
      wakeLockRef.current = null;
    };
  }, []);

  const steps = useMemo(
    () =>
      recipe.steps.length > 0
        ? recipe.steps
        : [
            {
              stepNumber: 1,
              instruction: 'Sơ chế nguyên liệu, nấu chín đều và nêm nếm vừa ăn trước khi thưởng thức.',
              instructionEn: 'Prepare ingredients, cook thoroughly, and season to taste before serving.',
            },
          ],
    [recipe.steps],
  );
  const safeStepIndex = Math.min(currentStepIndex, steps.length - 1);
  const currentStep = steps[safeStepIndex];
  const scaledInstruction = scaleInstructionText(
    isEn ? currentStep.instructionEn || currentStep.instruction : currentStep.instruction,
    factor
  );
  const recipeCookware = useMemo(() => extractRecipeCookware(recipe), [recipe]);
  const currentStepIngredients = useMemo(
    () => (currentStep ? extractStepIngredients(currentStep, recipe.ingredients) : []),
    [currentStep, recipe.ingredients]
  );
  const currentStepCookware = useMemo(
    () => (currentStep ? extractStepCookware(currentStep) : []),
    [currentStep]
  );

  const toggleIngredientIndex = (idx: number) => {
    setCheckedIngredientIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const toggleCookwareId = (id: string) => {
    setCheckedCookwareIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const speakText = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = isEn ? 'en-US' : 'vi-VN';
    utterance.rate = 0.95;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
    setIsSpeaking(true);
  };

  // Reset default step timer only when navigating to another step (primitive deps avoid background refresh resets)
  const stepTimerSeconds = currentStep?.timerSeconds ?? 0;
  useEffect(() => {
    setTimerFinishedNotice(null);
    timerEndsAtRef.current = null;
    setSecondsRemaining(stepTimerSeconds);
    setIsTimerRunning(false);
  }, [recipe.id, currentStepIndex, stepTimerSeconds]);

  // Auto-read step instruction when entering cook phase or advancing steps
  useEffect(() => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
    if (phase === 'cook' && autoRead && scaledInstruction) {
      speakText(scaledInstruction);
    }
  }, [recipe.id, currentStepIndex, phase, autoRead]);

  // Wall-clock timer countdown so screen lock or background tab never stalls the timer
  useEffect(() => {
    if (!isTimerRunning) {
      timerEndsAtRef.current = null;
      return;
    }
    if (timerEndsAtRef.current === null) {
      timerEndsAtRef.current = Date.now() + secondsRemainingRef.current * 1000;
    }
    const syncRemaining = () => {
      if (timerEndsAtRef.current === null) return;
      setSecondsRemaining(Math.max(0, Math.ceil((timerEndsAtRef.current - Date.now()) / 1000)));
    };
    timerRef.current = setInterval(syncRemaining, 500);
    document.addEventListener('visibilitychange', syncRemaining);
    return () => {
      clearInterval(timerRef.current);
      document.removeEventListener('visibilitychange', syncRemaining);
    };
  }, [isTimerRunning]);

  // Spoken & audio completion notice when timer hits zero
  useEffect(() => {
    if (!isTimerRunning || secondsRemaining > 0) return;
    setIsTimerRunning(false);
    playSound('complete');
    const doneText = isEn
      ? `Timer finished for step ${currentStep?.stepNumber ?? currentStepIndex + 1}`
      : `Đã hết giờ cho bước ${currentStep?.stepNumber ?? currentStepIndex + 1}`;
    setTimerFinishedNotice(doneText);
    speakText(doneText);
  }, [isTimerRunning, secondsRemaining, isEn, currentStep?.stepNumber, currentStepIndex]);

  // Handle SpeechSynthesis
  const toggleSpeech = () => {
    if (!('speechSynthesis' in window)) {
      setVoiceFeedback(isEn ? 'Speech synthesis is unavailable in this browser.' : 'Trình duyệt này không hỗ trợ đọc giọng nói.');
      return;
    }

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    } else {
      speakText(scaledInstruction);
    }
  };

  // Hands-free keyboard shortcuts (ArrowLeft, ArrowRight, Space, R, I)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        if (phase === 'prep') {
          setPhase('cook');
          setCurrentStepIndex(0);
        } else if (currentStepIndex < steps.length - 1) {
          setCurrentStepIndex((prev) => prev + 1);
        }
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        if (phase === 'cook') {
          if (currentStepIndex > 0) setCurrentStepIndex((prev) => prev - 1);
          else setPhase('prep');
        }
      } else if (event.key === ' ' && phase === 'cook') {
        event.preventDefault();
        if (secondsRemaining > 0) {
          setIsTimerRunning((prev) => !prev);
        } else {
          toggleSpeech();
        }
      } else if ((event.key === 'r' || event.key === 'R') && phase === 'cook') {
        event.preventDefault();
        toggleSpeech();
      } else if ((event.key === 'i' || event.key === 'I') && phase === 'cook') {
        event.preventDefault();
        setShowIngredientsPanel((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, currentStepIndex, steps.length, secondsRemaining, isSpeaking, scaledInstruction]);

  const handleStepTouchStart = (event: React.TouchEvent) => {
    const touch = event.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleStepTouchEnd = (event: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const touch = event.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
    if (dx < 0) {
      if (phase === 'prep') {
        setPhase('cook');
        setCurrentStepIndex(0);
      } else if (currentStepIndex < steps.length - 1) {
        setCurrentStepIndex((prev) => prev + 1);
      }
    } else if (dx > 0 && phase === 'cook') {
      if (currentStepIndex > 0) setCurrentStepIndex((prev) => prev - 1);
      else setPhase('prep');
    }
  };

  voiceActionRef.current = (transcript: string) => {
    const action = parseVoiceCookingAction(transcript);
    if (!action) return;
    if (action.type === 'next') {
      if (phase === 'prep') {
        setPhase('cook');
        setCurrentStepIndex(0);
      } else {
        setCurrentStepIndex((prev) => Math.min(steps.length - 1, prev + 1));
      }
      setVoiceFeedback(isEn ? 'Voice: Next step' : 'Giọng nói: Bước tiếp theo');
    } else if (action.type === 'prev') {
      if (phase === 'cook' && currentStepIndex === 0) {
        setPhase('prep');
      } else {
        setCurrentStepIndex((prev) => Math.max(0, prev - 1));
      }
      setVoiceFeedback(isEn ? 'Voice: Previous step' : 'Giọng nói: Quay lại bước trước');
    } else if (action.type === 'read') {
      if (phase === 'prep') setPhase('cook');
      if (scaledInstruction) speakText(scaledInstruction);
      setVoiceFeedback(isEn ? 'Voice: Reading step' : 'Giọng nói: Đọc lại bước này');
    } else if (action.type === 'timer_set') {
      if (phase === 'prep') setPhase('cook');
      setTimerFinishedNotice(null);
      const nextSeconds = action.minutes * 60;
      timerEndsAtRef.current = Date.now() + nextSeconds * 1000;
      setSecondsRemaining(nextSeconds);
      setIsTimerRunning(true);
      setVoiceFeedback(
        isEn ? `Voice: Timer set for ${action.minutes} min` : `Giọng nói: Đã hẹn giờ ${action.minutes} phút`
      );
    } else if (action.type === 'timer_pause') {
      setIsTimerRunning(false);
      setVoiceFeedback(isEn ? 'Voice: Timer paused' : 'Giọng nói: Đã tạm dừng hẹn giờ');
    } else if (action.type === 'timer_start') {
      if (phase === 'prep') setPhase('cook');
      const nextSeconds = secondsRemaining > 0 ? secondsRemaining : (currentStep?.timerSeconds ?? 0);
      if (nextSeconds > 0) {
        setTimerFinishedNotice(null);
        timerEndsAtRef.current = Date.now() + nextSeconds * 1000;
        setSecondsRemaining(nextSeconds);
        setIsTimerRunning(true);
        setVoiceFeedback(isEn ? 'Voice: Timer started' : 'Giọng nói: Đã chạy hẹn giờ');
      }
    } else if (action.type === 'timer_toggle') {
      if (secondsRemaining > 0) {
        setIsTimerRunning((prev) => !prev);
        setVoiceFeedback(isEn ? 'Voice: Toggled timer' : 'Giọng nói: Bật / dừng hẹn giờ');
      } else if (currentStep?.timerSeconds) {
        setTimerFinishedNotice(null);
        timerEndsAtRef.current = Date.now() + currentStep.timerSeconds * 1000;
        setSecondsRemaining(currentStep.timerSeconds);
        setIsTimerRunning(true);
        setVoiceFeedback(isEn ? 'Voice: Timer started' : 'Giọng nói: Đã chạy hẹn giờ');
      }
    } else if (action.type === 'rescue') {
      if (phase === 'prep') setPhase('cook');
      setShowIngredientsPanel(false);
      setShowRescuePanel(true);
      setVoiceFeedback(isEn ? 'Voice: Opened Dish Rescue' : 'Giọng nói: Đã mở Cứu món');
    } else if (action.type === 'ingredients') {
      if (phase === 'prep') setPhase('cook');
      setShowRescuePanel(false);
      setShowIngredientsPanel((prev) => !prev);
      setVoiceFeedback(isEn ? 'Voice: Toggled ingredients' : 'Giọng nói: Mở / đóng nguyên liệu');
    }
  };

  const toggleVoiceControl = () => {
    if (voiceActive) {
      voiceWantedRef.current = false;
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
      setVoiceActive(false);
      return;
    }

    const SpeechCtor =
      (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any })
        .SpeechRecognition ||
      (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any })
        .webkitSpeechRecognition;
    if (!SpeechCtor) return;

    try {
      const recognition = new SpeechCtor();
      recognition.lang = isEn ? 'en-US' : 'vi-VN';
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.onresult = (event: any) => {
        const last = event.results?.[event.results.length - 1];
        const text = last?.[0]?.transcript;
        if (typeof text === 'string') {
          voiceActionRef.current(text);
        }
      };
      recognition.onerror = () => {
        voiceWantedRef.current = false;
        setVoiceActive(false);
      };
      recognition.onend = () => {
        if (recognitionRef.current !== recognition) return;
        if (voiceWantedRef.current) {
          try {
            recognition.start();
            return;
          } catch {
            // Fall through to stopped state
          }
        }
        setVoiceActive(false);
      };
      voiceWantedRef.current = true;
      recognition.start();
      recognitionRef.current = recognition;
      setVoiceActive(true);
      setVoiceFeedback(
        isEn
          ? 'Listening: say "Next", "Back", "Read", "Timer 5 minutes", "Pause", "Rescue", "Ingredients"'
          : 'Đang nghe: nói "Tiếp theo", "Quay lại", "Đọc lại", "Hẹn giờ 5 phút", "Tạm dừng", "Cứu món", "Nguyên liệu"'
      );
    } catch {
      voiceWantedRef.current = false;
      setVoiceActive(false);
    }
  };

  const toggleHandsFreeMode = () => {
    if (handsFreeMode) {
      setHandsFreeMode(false);
      setAutoRead(false);
      setLargeText(false);
      if (voiceActive) toggleVoiceControl();
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
        setIsSpeaking(false);
      }
      setVoiceFeedback(isEn ? 'Hands-free mode turned off' : 'Đã tắt chế độ Bếp rảnh tay');
      return;
    }

    setHandsFreeMode(true);
    if (phase === 'prep') {
      setPhase('cook');
      setCurrentStepIndex(0);
    }
    setLargeText(true);
    setAutoRead(true);
    setUserDisabledWakeLock(false);
    if (!stayAwake) void acquireWakeLock();
    if (supportsVoice && !voiceActive) {
      toggleVoiceControl();
    } else {
      setVoiceFeedback(
        isEn
          ? 'Hands-free on: screen awake, large text & auto-read active'
          : 'Bếp rảnh tay đã bật: giữ sáng, chữ lớn & tự đọc từng bước',
      );
    }
  };

  const prioritizedRescues = useMemo(
    () =>
      filterDishRescues({
        recipeCategory: recipe.category,
        stepText: scaledInstruction,
        recipeTitle: isEn && recipe.titleEn ? recipe.titleEn : recipe.title,
      }),
    [recipe.category, recipe.title, recipe.titleEn, scaledInstruction, isEn],
  );

  useEffect(() => {
    setSelectedRescueId('');
  }, [currentStepIndex, recipe.id]);

  useEffect(() => {
    return () => {
      voiceWantedRef.current = false;
      const rec = recognitionRef.current;
      if (rec) {
        rec.onend = null;
        rec.onresult = null;
        rec.onerror = null;
        try {
          rec.stop();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleFinish = () => {
    onRequestPhotoVerification(recipe);
  };

  const formatTimer = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto overscroll-contain">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEn ? 'Cooking mode' : 'Chế độ nấu ăn'}
        className="bg-white dark:bg-stone-900 w-full max-w-3xl rounded-3xl shadow-2xl border border-stone-200 dark:border-stone-800 flex flex-col modal-panel overflow-hidden animate-in fade-in zoom-in-95 duration-200"
      >
        {/* Top Header Bar: tách hàng tiêu đề + nút Đóng khỏi dải công cụ để không cắt nút trên 320px/375px */}
        <div className="p-3.5 sm:p-5 border-b border-stone-200 dark:border-stone-800 space-y-2.5">
          <div className="flex items-start justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <h2 className="text-base sm:text-lg font-heading font-semibold text-stone-900 dark:text-stone-100 truncate">
                {isEn && recipe.titleEn ? recipe.titleEn : recipe.title}
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400 tabular-nums mt-0.5">
                {isEn
                  ? `Cooking for ${servings} · base ${recipe.servings}`
                  : `Nấu cho ${servings} người · công thức gốc ${recipe.servings} người`}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={isEn ? 'Close cooking mode' : 'Đóng chế độ nấu'}
              className="min-w-11 min-h-11 -mr-1.5 -mt-1.5 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 inline-flex items-center justify-center transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={toggleHandsFreeMode}
              aria-pressed={handsFreeMode}
              data-hands-free={handsFreeMode ? 'on' : 'off'}
              title={
                isEn
                  ? 'Turn on screen wake lock, large text, auto-read & voice commands in 1 tap'
                  : 'Bật đồng bộ giữ sáng, chữ lớn, tự đọc bước và điều khiển giọng nói trong 1 chạm'
              }
              className={`h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors ${
                handsFreeMode
                  ? 'bg-amber-700 border-amber-700 text-white'
                  : 'bg-white dark:bg-stone-900 border-amber-300 dark:border-amber-700/70 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40'
              }`}
            >
              {isEn ? 'Hands-free' : 'Bếp rảnh tay'}
            </button>
            <button
              type="button"
              onClick={() => setPhase((prev) => (prev === 'prep' ? 'cook' : 'prep'))}
              aria-pressed={phase === 'prep'}
              className={`h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors ${
                phase === 'prep'
                  ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                  : 'bg-white dark:bg-stone-900 border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
              }`}
            >
              {isEn ? 'Prep' : 'Chuẩn bị'}
            </button>
            {phase === 'cook' && (
              <>
                <button
                  type="button"
                  onClick={() => setLargeText((prev) => !prev)}
                  aria-pressed={largeText}
                  title={isEn ? 'Enlarge step text for reading from counter' : 'Phóng to chữ để đọc từ xa trên bàn bếp'}
                  className={`h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors ${
                    largeText
                      ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                      : 'bg-white dark:bg-stone-900 border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
                  }`}
                >
                  {isEn ? 'Large' : 'Chữ lớn'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowIngredientsPanel((prev) => !prev);
                    setShowRescuePanel(false);
                  }}
                  aria-pressed={showIngredientsPanel}
                  className={`h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors ${
                    showIngredientsPanel
                      ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                      : 'bg-white dark:bg-stone-900 border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
                  }`}
                >
                  {isEn ? 'Ingredients' : 'Nguyên liệu'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowRescuePanel((prev) => !prev);
                    setShowIngredientsPanel(false);
                  }}
                  aria-pressed={showRescuePanel}
                  title={isEn ? 'Emergency dish rescue tips (too salty, spicy, sticking...)' : 'Cứu món khẩn cấp khi nấu lỗi vị hoặc lửa'}
                  className={`h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors ${
                    showRescuePanel
                      ? 'bg-amber-600 border-amber-600 text-white'
                      : 'bg-white dark:bg-stone-900 border-amber-300 dark:border-amber-700/70 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                  }`}
                >
                  {isEn ? 'Rescue' : 'Cứu món'}
                </button>
              </>
            )}
            {supportsVoice && (
              <button
                type="button"
                onClick={toggleVoiceControl}
                aria-pressed={voiceActive}
                aria-label={isEn ? 'Hands-free voice commands' : 'Điều khiển giọng nói rảnh tay'}
                title={isEn ? 'Hands-free voice commands' : 'Điều khiển giọng nói rảnh tay'}
                className={`h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 ${
                  voiceActive
                    ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                    : 'bg-white dark:bg-stone-900 border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                {voiceActive ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                <span className="hidden md:inline">{isEn ? 'Voice' : 'Giọng nói'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={toggleStayAwake}
              aria-pressed={stayAwake}
              aria-label={isEn ? 'Keep screen awake while cooking' : 'Giữ màn hình luôn sáng khi nấu'}
              title={isEn ? 'Keep screen awake while cooking' : 'Giữ màn hình luôn sáng khi nấu'}
              className={`h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 ${
                stayAwake
                  ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                  : 'bg-white dark:bg-stone-900 border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isEn ? 'Awake' : 'Giữ sáng'}</span>
            </button>
          </div>
        </div>

        {/* Step Progress Tracker */}
        <div className="px-5 py-3 bg-stone-50 dark:bg-stone-800/50 flex items-center justify-between text-xs text-stone-500 font-semibold border-b border-stone-100 dark:border-stone-800 tabular-nums">
          <span>
            {phase === 'prep'
              ? isEn
                ? 'Pre-cook checklist (Before Step 1)'
                : 'Chuẩn bị trước khi nấu (Trước Bước 1)'
              : isEn
                ? `Step ${currentStepIndex + 1} / ${steps.length}`
                : `Bước ${currentStepIndex + 1} / ${steps.length}`}
          </span>
          <div className="flex items-center gap-1">
            <span
              className={`h-1.5 rounded-full transition-[width,background-color] duration-200 ${
                phase === 'prep'
                  ? 'w-5 bg-stone-900 dark:bg-stone-100'
                  : 'w-2.5 bg-stone-400 dark:bg-stone-500'
              }`}
            />
            {steps.map((_, i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full transition-[width,background-color] duration-200 ${
                  phase === 'cook' && i === currentStepIndex
                    ? 'w-6 bg-stone-900 dark:bg-stone-100'
                    : phase === 'cook' && i < currentStepIndex
                      ? 'w-3 bg-stone-500 dark:bg-stone-400'
                      : 'w-2 bg-stone-300 dark:bg-stone-700'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Main Step Body */}
        <div
          onTouchStart={handleStepTouchStart}
          onTouchEnd={handleStepTouchEnd}
          className="p-5 sm:p-7 flex-1 overflow-y-auto overscroll-contain space-y-5"
        >
          {voiceFeedback && (
            <div className="px-3.5 py-2 rounded-xl bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs font-medium text-stone-800 dark:text-stone-200 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <Mic className="w-3.5 h-3.5 shrink-0" />
                <span>{voiceFeedback}</span>
              </span>
              <button
                type="button"
                onClick={() => setVoiceFeedback(null)}
                className="text-[11px] font-semibold underline"
              >
                {isEn ? 'Hide' : 'Ẩn'}
              </button>
            </div>
          )}

            {phase === 'prep' ? (
              <div
                key="prep-phase"
                className="space-y-5 animate-in fade-in duration-150"
              >
                {/* Cookware Checklist */}
                <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/40 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                        {isEn ? '1. Gather cookware' : '1. Lấy sẵn dụng cụ bếp'}
                      </h3>
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        {isEn
                          ? 'Tap each item as you set it on the counter.'
                          : 'Chạm từng món khi đã bày sẵn trên bàn bếp để không cập rập lúc nấu.'}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-stone-600 dark:text-stone-300 tabular-nums shrink-0">
                      {checkedCookwareIds.length}/{recipeCookware.length}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {recipeCookware.map((tool) => {
                      const ready = checkedCookwareIds.includes(tool.id);
                      return (
                        <button
                          key={tool.id}
                          type="button"
                          aria-pressed={ready}
                          onClick={() => toggleCookwareId(tool.id)}
                          className={`h-8 px-3 rounded-lg text-xs font-semibold border transition-[color,background-color,border-color,transform] active:scale-[0.97] ${
                            ready
                              ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                              : 'bg-white dark:bg-stone-900 border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
                          }`}
                        >
                          {ready ? `${isEn ? tool.labelEn : tool.labelVi} ✓` : isEn ? tool.labelEn : tool.labelVi}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Ingredients Mise-en-Place Checklist */}
                <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                        {isEn
                          ? `2. Check ingredients (${checkedIngredientIndices.length}/${recipe.ingredients.length})`
                          : `2. Kiểm tra nguyên liệu (${checkedIngredientIndices.length}/${recipe.ingredients.length})`}
                      </h3>
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        {missingAmountsNotice(recipe, language) || (isEn
                          ? `Amounts automatically scaled for ${servings} serving(s).`
                          : `Định lượng đã tự tính theo ${servings} người ăn.`)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setCheckedIngredientIndices((prev) =>
                          prev.length === recipe.ingredients.length
                            ? []
                            : recipe.ingredients.map((_, idx) => idx)
                        )
                      }
                      className="h-7 px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 text-[11px] font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                    >
                      {checkedIngredientIndices.length === recipe.ingredients.length
                        ? isEn
                          ? 'Clear all'
                          : 'Bỏ chọn hết'
                        : isEn
                          ? 'Check all'
                          : 'Đã đủ hết'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                    {recipe.ingredients.map((ing, idx) => {
                      const checked = checkedIngredientIndices.includes(idx);
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => toggleIngredientIndex(idx)}
                          className={`p-2.5 rounded-xl border text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                            checked
                              ? 'bg-stone-100 dark:bg-stone-800/80 border-stone-300 dark:border-stone-700 text-stone-400'
                              : 'bg-stone-50/70 dark:bg-stone-800/30 border-stone-200 dark:border-stone-800 text-stone-900 dark:text-stone-100 hover:border-stone-400'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                checked
                                  ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                                  : 'border-stone-300 dark:border-stone-600'
                              }`}
                            >
                              {checked && <Check className="w-3 h-3" />}
                            </span>
                            <span className={`truncate font-medium ${checked ? 'line-through' : ''}`}>
                              {isEn && ing.nameEn ? ing.nameEn : ing.name}
                            </span>
                          </span>
                          <span className="font-semibold tabular-nums shrink-0 text-stone-700 dark:text-stone-300">
                            {formatScaledMeasure(ing.amount, ing.unit, factor, language)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div
                key={`cook-step-${currentStepIndex}`}
                className="space-y-5 animate-in fade-in duration-150"
              >
                {showRescuePanel && (() => {
                  const activeGuide =
                    prioritizedRescues.find((g) => g.id === selectedRescueId) ?? prioritizedRescues[0];
                  return (
                    <div className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/25 p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                            {isEn ? 'Emergency Dish Rescue' : 'Bác sĩ cứu món khẩn cấp'}
                          </h3>
                          <p className="text-[11px] text-stone-600 dark:text-stone-400">
                            {isEn
                              ? `Prioritized for Step ${currentStep.stepNumber} · ${servings} servings · ${recipe.titleEn || recipe.title}`
                              : `Ưu tiên theo Bước ${currentStep.stepNumber} · ${servings} người · ${recipe.title}`}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowRescuePanel(false)}
                          className="text-[11px] font-semibold text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 shrink-0"
                        >
                          {isEn ? 'Collapse' : 'Thu gọn'}
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {prioritizedRescues.slice(0, 8).map((guide) => {
                          const isSelected = activeGuide?.id === guide.id;
                          return (
                            <button
                              key={guide.id}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() => setSelectedRescueId(guide.id)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                                isSelected
                                  ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                                  : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:border-amber-400'
                              }`}
                            >
                              {isEn ? guide.symptomEn : guide.symptomVi}
                            </button>
                          );
                        })}
                      </div>

                      {activeGuide && (
                        <div className="rounded-xl bg-white dark:bg-stone-900 border border-stone-200/90 dark:border-stone-800 p-3 space-y-2 text-xs">
                          <ul className="list-disc pl-4 space-y-1 text-stone-800 dark:text-stone-200">
                            {(isEn ? activeGuide.quickFixesEn : activeGuide.quickFixesVi).map((fix, i) => (
                              <li key={i}>{fix}</li>
                            ))}
                          </ul>
                          <p className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 rounded-lg px-2.5 py-1.5">
                            <strong>{isEn ? 'Avoid: ' : 'Tránh làm: '}</strong>
                            {isEn ? activeGuide.avoidEn : activeGuide.avoidVi}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {showIngredientsPanel && (
                  <div className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/50 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                        {isEn
                          ? `All ingredients (${checkedIngredientIndices.length}/${recipe.ingredients.length})`
                          : `Toàn bộ nguyên liệu (${checkedIngredientIndices.length}/${recipe.ingredients.length})`}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setShowIngredientsPanel(false)}
                        className="text-[11px] font-semibold text-stone-500 hover:text-stone-900 dark:hover:text-stone-100"
                      >
                        {isEn ? 'Collapse' : 'Thu gọn'}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-52 overflow-y-auto pr-1">
                      {recipe.ingredients.map((ing, idx) => {
                        const checked = checkedIngredientIndices.includes(idx);
                        const subTip = getIngredientSubstitution(ing.name, language);
                        return (
                          <div
                            key={idx}
                            className="rounded-xl bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-700/80 p-2 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => toggleIngredientIndex(idx)}
                                className="flex items-center gap-2 min-w-0 text-left flex-1"
                              >
                                <span
                                  className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                    checked
                                      ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                                      : 'border-stone-300 dark:border-stone-600'
                                  }`}
                                >
                                  {checked && <Check className="w-3 h-3" />}
                                </span>
                                <span className={`truncate ${checked ? 'line-through text-stone-400' : 'text-stone-800 dark:text-stone-200 font-medium'}`}>
                                  {isEn && ing.nameEn ? ing.nameEn : ing.name}
                                </span>
                              </button>
                              <div className="flex items-center gap-1 shrink-0">
                                <span className="font-semibold text-stone-800 dark:text-stone-200 tabular-nums">
                                  {formatScaledMeasure(ing.amount, ing.unit, factor, language)}
                                </span>
                                {subTip && (
                                  <button
                                    type="button"
                                    onClick={() => setOpenSubIndex((prev) => (prev === idx ? null : idx))}
                                    title={isEn ? 'Substitute idea' : 'Gợi ý thay thế'}
                                    className="p-0.5 text-stone-400 hover:text-stone-800 dark:hover:text-stone-200"
                                  >
                                    <ArrowLeftRight className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                            {subTip && openSubIndex === idx && (
                              <p className="text-[11px] text-stone-700 dark:text-stone-300 bg-stone-100 dark:bg-stone-800 rounded-lg px-2 py-1">
                                <strong>{isEn ? 'Sub: ' : 'Thay thế: '}</strong>
                                {subTip}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-block px-2.5 py-1 rounded-md bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 font-semibold text-xs tabular-nums">
                      {isEn ? `Step ${currentStep.stepNumber}` : `Bước ${currentStep.stepNumber}`}
                    </span>
                    <span className="hidden sm:inline text-[11px] text-stone-400 dark:text-stone-500">
                      {isEn
                        ? 'Shortcuts: ←/→ step · Space timer/read · R read · I ingredients'
                        : 'Phím tắt: ←/→ chuyển bước · Space hẹn giờ/đọc · R đọc · I nguyên liệu'}
                    </span>
                  </div>
                  <p
                    className={`${
                      largeText ? 'text-2xl sm:text-4xl leading-snug' : 'text-xl sm:text-2xl leading-relaxed'
                    } font-semibold text-stone-900 dark:text-stone-50 font-sans transition-[font-size]`}
                  >
                    {scaledInstruction}
                  </p>
                </div>

                {/* Inline Per-Step Ingredient & Cookware Chips */}
                {(currentStepIngredients.length > 0 || currentStepCookware.length > 0) && (
                  <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-800/40 p-3.5 space-y-2">
                    <span className="block text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                      {isEn
                        ? 'Used in this step (tap ingredient when added)'
                        : 'Cần dùng trong bước này (chạm nguyên liệu khi đã cho vào)'}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {currentStepIngredients.map((ing, idx) => {
                        const recipeIdx = recipe.ingredients.findIndex(
                          (item) => item.name === ing.name && item.amount === ing.amount
                        );
                        const isUsed = recipeIdx >= 0 && checkedIngredientIndices.includes(recipeIdx);
                        return (
                          <button
                            key={`cook-ing-${idx}`}
                            type="button"
                            onClick={() => {
                              if (recipeIdx >= 0) toggleIngredientIndex(recipeIdx);
                            }}
                            className={`px-2.5 py-1 rounded-lg border text-xs tabular-nums transition-colors ${
                              isUsed
                                ? 'bg-stone-200/80 dark:bg-stone-800 border-stone-300 dark:border-stone-700 text-stone-400 line-through'
                                : 'bg-white dark:bg-stone-900 border-stone-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 font-medium hover:border-stone-900 dark:hover:border-stone-300'
                            }`}
                          >
                            {isEn && ing.nameEn ? ing.nameEn : ing.name} ·{' '}
                            <span className="font-semibold">
                              {formatScaledMeasure(ing.amount, ing.unit, factor, language)}
                            </span>
                          </button>
                        );
                      })}
                      {currentStepCookware.map((tool) => (
                        <span
                          key={`cook-tool-${tool.id}`}
                          className="px-2.5 py-1 rounded-lg border border-dashed border-stone-300 dark:border-stone-600 text-xs text-stone-600 dark:text-stone-300"
                        >
                          {isEn ? tool.labelEn : tool.labelVi}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Chef Tip if available */}
                {currentStep.tip && (
                  <div className="p-4 bg-stone-50 dark:bg-stone-800/60 rounded-2xl border border-stone-200 dark:border-stone-700">
                    <div className="text-xs sm:text-sm text-stone-700 dark:text-stone-300">
                      <strong className="text-stone-900 dark:text-stone-100 block mb-0.5">{t.cookingTip}</strong>
                      <span>{currentStep.tip}</span>
                    </div>
                  </div>
                )}

                {/* Interactive Step Timer (works for both preset and ad-hoc timers) */}
                {currentStep.timerSeconds || secondsRemaining > 0 ? (
                  <div className="bg-stone-100 dark:bg-stone-800 rounded-2xl p-4 sm:p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                      <div>
                        <span className="text-xs text-stone-500 block">
                          {isEn ? 'Step timer' : 'Hẹn giờ cho bước này'}
                        </span>
                        <span className="text-3xl font-semibold text-stone-900 dark:text-stone-100 tabular-nums">
                          {formatTimer(secondsRemaining)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setTimerFinishedNotice(null);
                            setIsTimerRunning(!isTimerRunning);
                          }}
                          className="px-4 py-2 rounded-xl text-xs font-semibold bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 flex items-center gap-1.5 transition-colors"
                        >
                          {isTimerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                          <span>
                            {isTimerRunning
                              ? isEn
                                ? 'Pause'
                                : 'Tạm dừng'
                              : isEn
                                ? 'Start timer'
                                : 'Bắt đầu đếm'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setTimerFinishedNotice(null);
                            if (timerEndsAtRef.current !== null) timerEndsAtRef.current += 60_000;
                            setSecondsRemaining((prev) => prev + 60);
                          }}
                          className="px-3 py-2 rounded-xl text-xs font-semibold border border-stone-300 dark:border-stone-600 bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors tabular-nums"
                        >
                          +1 {isEn ? 'min' : 'phút'}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setIsTimerRunning(false);
                            setTimerFinishedNotice(null);
                            setSecondsRemaining(currentStep.timerSeconds || 0);
                          }}
                          className="p-2 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700 rounded-xl transition-colors"
                          title={isEn ? 'Reset timer' : 'Đặt lại hẹn giờ'}
                        >
                          <RotateCcw className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    {timerFinishedNotice && (
                      <p role="status" className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                        {timerFinishedNotice}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-stone-500 dark:text-stone-400 font-medium">
                      {isEn ? 'Quick timer:' : 'Hẹn giờ nhanh:'}
                    </span>
                    {[3, 5, 10].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => {
                          setTimerFinishedNotice(null);
                          timerEndsAtRef.current = Date.now() + mins * 60 * 1000;
                          setSecondsRemaining(mins * 60);
                          setIsTimerRunning(true);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-200 font-semibold hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors tabular-nums"
                      >
                        +{mins} {isEn ? 'min' : 'phút'}
                      </button>
                    ))}
                  </div>
                )}

                {/* Voice Read Aloud + Auto-Read Toggle */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleSpeech}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold border flex items-center gap-2 transition-colors ${
                      isSpeaking
                        ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                        : 'bg-white dark:bg-stone-900 border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
                    }`}
                  >
                    {isSpeaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    <span>{isSpeaking ? t.stopVoice : t.voiceRead}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAutoRead((prev) => !prev)}
                    aria-pressed={autoRead}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                      autoRead
                        ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                        : 'bg-white dark:bg-stone-900 border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                    }`}
                  >
                    {isEn ? 'Auto-read each step' : 'Tự đọc khi chuyển bước'}
                  </button>
                </div>

                {/* Final Step Pantry Deduction Checklist */}
                {currentStepIndex === steps.length - 1 &&
                  onDeductPantry &&
                  (pantryDeductionCandidates.length > 0 || deductedDone) && (
                    <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-semibold text-stone-900 dark:text-stone-100">
                          {isEn ? 'Deduct used ingredients from Fridge' : 'Trừ nguyên liệu đã dùng khỏi Tủ lạnh'}
                        </span>
                        {deductedDone && (
                          <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                            {isEn ? 'Updated' : 'Đã cập nhật'}
                          </span>
                        )}
                      </div>

                      {!deductedDone && (
                        <>
                          <div className="flex flex-wrap gap-2">
                            {pantryDeductionCandidates.map((item) => {
                              const checked = selectedDeductionIds.includes(item.pantryItemId);
                              return (
                                <button
                                  key={item.pantryItemId}
                                  type="button"
                                  onClick={() => toggleDeductionId(item.pantryItemId)}
                                  className={`px-2.5 py-1.5 rounded-xl text-xs font-medium border flex items-center gap-1.5 transition-colors ${
                                    checked
                                      ? 'bg-white dark:bg-stone-900 border-stone-900 dark:border-stone-200 text-stone-900 dark:text-stone-100'
                                      : 'bg-transparent border-stone-300 dark:border-stone-700 text-stone-500 dark:text-stone-400'
                                  }`}
                                >
                                  <span
                                    className={`w-4 h-4 rounded flex items-center justify-center border ${
                                      checked
                                        ? 'bg-stone-900 dark:bg-stone-100 border-stone-900 dark:border-stone-100 text-white dark:text-stone-900'
                                        : 'border-stone-400 dark:border-stone-600'
                                    }`}
                                  >
                                    {checked && <Check className="w-3 h-3" />}
                                  </span>
                                  <span>{item.pantryName}</span>
                                  <span className="text-[11px] text-stone-400 tabular-nums">(-{item.usedQty})</span>
                                </button>
                              );
                            })}
                          </div>

                          <div className="flex items-center justify-end">
                            <button
                              type="button"
                              onClick={handleConfirmPantryDeduction}
                              disabled={selectedDeductionIds.length === 0}
                              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 transition-colors disabled:opacity-40"
                            >
                              {isEn
                                ? `Deduct ${selectedDeductionIds.length} item${selectedDeductionIds.length === 1 ? '' : 's'} from Fridge`
                                : `Trừ ${selectedDeductionIds.length} nguyên liệu khỏi Tủ lạnh`}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
              </div>
            )}
        </div>

        {/* Quick Kitchen Bar: Live Servings + Pin Background Timer + Personal Note */}
        <div className="px-4 sm:px-6 py-2.5 bg-stone-50 dark:bg-stone-800/40 border-t border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-stone-500 dark:text-stone-400 font-medium">
              {isEn ? 'Servings:' : 'Khẩu phần:'}
            </span>
            <button
              type="button"
              onClick={() => setServings((s) => Math.max(1, s - 1))}
              className="w-7 h-7 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-semibold"
            >
              -
            </button>
            <span className="font-semibold text-stone-900 dark:text-stone-100 tabular-nums min-w-[24px] text-center">
              {servings}
            </span>
            <button
              type="button"
              onClick={() => setServings((s) => Math.min(12, s + 1))}
              className="w-7 h-7 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-semibold"
            >
              +
            </button>
          </div>

          {phase === 'cook' && onPinBackgroundTimer && (
            <button
              type="button"
              onClick={() => {
                const secs = secondsRemaining > 0 ? secondsRemaining : currentStep?.timerSeconds || 300;
                onPinBackgroundTimer(
                  `${isEn ? recipe.titleEn || recipe.title : recipe.title} - B${currentStepIndex + 1}`,
                  secs,
                  recipe.title
                );
              }}
              className="h-7 px-2.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 text-[11px] font-semibold hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
            >
              {isEn ? 'Pin timer to background' : 'Ghim hẹn giờ chạy nền'}
            </button>
          )}
        </div>

        {personalNote && (
          <div className="px-4 sm:px-6 py-2 bg-stone-50 dark:bg-stone-800/60 border-t border-stone-200 dark:border-stone-800 text-xs text-stone-700 dark:text-stone-300">
            <span className="truncate block">
              <strong>{isEn ? 'Your note: ' : 'Ghi chú của bạn: '}</strong>
              {personalNote}
            </span>
          </div>
        )}

        {phase === 'cook' && currentStepIndex === steps.length - 1 && onQuickFinishCook && (
          <div className="px-4 sm:px-6 py-2.5 bg-stone-50 dark:bg-stone-800/40 border-t border-stone-200 dark:border-stone-800 flex flex-wrap items-center gap-4 text-xs text-stone-700 dark:text-stone-200">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={logCaloriesOnFinish}
                onChange={(e) => setLogCaloriesOnFinish(e.target.checked)}
                className="accent-stone-900 dark:accent-stone-100 rounded"
              />
              <span>{isEn ? 'Log 1 serving to Calorie Tracker' : 'Ghi 1 khẩu phần vào Nhật ký Calo'}</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={saveLeftoverOnFinish}
                onChange={(e) => setSaveLeftoverOnFinish(e.target.checked)}
                className="accent-stone-900 dark:accent-stone-100 rounded"
              />
              <span>{isEn ? 'Save leftovers. Chill rice within 1 hour and use within 24 hours.' : 'Lưu đồ ăn dư vào Tủ lạnh. Với cơm, làm lạnh trong 1 giờ và dùng trong 24 giờ.'}</span>
            </label>
          </div>
        )}

        {/* Footer Navigation Bar */}
        <div className="p-4 sm:p-5 border-t border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-800/30 flex flex-wrap items-center justify-between gap-3">
          {phase === 'prep' ? (
            <>
              <span className="text-xs text-stone-500 dark:text-stone-400">
                {isEn
                  ? `${steps.length} cooking steps ready`
                  : `Sẵn sàng ${steps.length} bước nấu ăn`}
              </span>
              <button
                type="button"
                onClick={() => {
                  setPhase('cook');
                  setCurrentStepIndex(0);
                }}
                className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 flex items-center gap-1.5 transition-[color,background-color,transform] active:scale-[0.98]"
              >
                <span>{isEn ? 'Start Step 1' : 'Bắt đầu Bước 1'}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => {
                  if (currentStepIndex === 0) {
                    setPhase('prep');
                  } else {
                    setCurrentStepIndex((prev) => Math.max(0, prev - 1));
                  }
                }}
                className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-1.5 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>
                  {currentStepIndex === 0
                    ? isEn
                      ? 'Prep list'
                      : 'Bảng chuẩn bị'
                    : t.prevStep}
                </span>
              </button>

              {currentStepIndex < steps.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentStepIndex((prev) => Math.min(steps.length - 1, prev + 1))}
                  className="px-6 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 flex items-center gap-1.5 transition-[color,background-color,transform] active:scale-[0.98]"
                >
                  <span>{t.nextStep}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {onQuickFinishCook && (
                    <button
                      type="button"
                      onClick={() => {
                        onQuickFinishCook(recipe, servings, logCaloriesOnFinish, saveLeftoverOnFinish);
                        onClose();
                      }}
                      className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-900 transition-colors"
                    >
                      {isEn ? 'Finish meal' : 'Hoàn tất bữa nấu'}
                    </button>
                  )}
                  <button
                    onClick={handleFinish}
                    className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-900 dark:text-stone-100 transition-colors"
                  >
                    {isEn ? 'Submit photo' : 'Gửi ảnh duyệt'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
