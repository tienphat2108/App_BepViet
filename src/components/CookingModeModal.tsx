import React, { useState, useEffect, useRef } from 'react';
import { 
  X, 
  ChevronLeft, 
  ChevronRight, 
  Play, 
  Pause, 
  Volume2, 
  VolumeX, 
  RotateCcw, 
  CheckCircle2, 
  ChefHat, 
  Lightbulb, 
  Timer,
  Camera,
  Sparkles
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { Recipe, Language } from '../types';
import { getTranslation } from '../utils/i18n';

interface CookingModeModalProps {
  recipe: Recipe;
  onClose: () => void;
  onRequestPhotoVerification: (recipe: Recipe) => void;
  language: Language;
}

export const CookingModeModal: React.FC<CookingModeModalProps> = ({
  recipe,
  onClose,
  onRequestPhotoVerification,
  language,
}) => {
  const t = getTranslation(language);
  const isEn = language === 'en';

  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [secondsRemaining, setSecondsRemaining] = useState<number>(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const timerRef = useRef<any>(null);

  const steps = recipe.steps;
  const currentStep = steps[currentStepIndex];

  // Set default timer on step change
  useEffect(() => {
    if (currentStep?.timerSeconds) {
      setSecondsRemaining(currentStep.timerSeconds);
      setIsTimerRunning(false);
    } else {
      setSecondsRemaining(0);
      setIsTimerRunning(false);
    }
    // Stop ongoing speech
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  }, [currentStepIndex, currentStep]);

  // Timer interval
  useEffect(() => {
    if (isTimerRunning && secondsRemaining > 0) {
      timerRef.current = setInterval(() => {
        setSecondsRemaining((prev) => {
          if (prev <= 1) {
            clearInterval(timerRef.current);
            setIsTimerRunning(false);
            // Play gentle audio chime via Web Audio API
            try {
              const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
              const osc = audioCtx.createOscillator();
              const gain = audioCtx.createGain();
              osc.connect(gain);
              gain.connect(audioCtx.destination);
              osc.frequency.setValueAtTime(587.33, audioCtx.currentTime); // D5
              gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
              gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 1.2);
              osc.start();
              osc.stop(audioCtx.currentTime + 1.2);
            } catch (e) {
              console.warn('Audio tone error', e);
            }
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(timerRef.current);
  }, [isTimerRunning, secondsRemaining]);

  // Handle SpeechSynthesis
  const toggleSpeech = () => {
    if (!('speechSynthesis' in window)) {
      alert('Trình duyệt không hỗ trợ đọc giọng nói');
      return;
    }

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    } else {
      const textToRead = isEn ? currentStep.instructionEn : currentStep.instruction;
      const utterance = new SpeechSynthesisUtterance(textToRead);
      utterance.lang = isEn ? 'en-US' : 'vi-VN';
      utterance.rate = 0.95;
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utterance);
      setIsSpeaking(true);
    }
  };

  const handleFinish = () => {
    onRequestPhotoVerification(recipe);
  };

  const formatTimer = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white dark:bg-stone-900 w-full max-w-3xl rounded-3xl shadow-2xl border border-stone-200 dark:border-stone-800 flex flex-col max-h-[92vh] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Top Header Bar */}
        <div className="p-4 sm:p-6 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
              <ChefHat className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <span className="text-xs text-amber-600 dark:text-amber-400 font-bold uppercase tracking-wider block">
                {isEn ? 'Step-by-Step Cooking' : 'Chế Độ Nấu Rảnh Tay'}
              </span>
              <h2 className="text-base sm:text-lg font-black text-stone-900 dark:text-stone-100 truncate">
                {isEn && recipe.titleEn ? recipe.titleEn : recipe.title}
              </h2>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-full hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Progress Tracker */}
        <div className="px-6 pt-4 pb-2 bg-stone-50 dark:bg-stone-800/50 flex items-center justify-between text-xs text-stone-500 font-semibold border-b border-stone-100 dark:border-stone-800">
          <span>
            Bước {currentStepIndex + 1} / {steps.length}
          </span>
          <div className="flex items-center gap-1">
            {steps.map((_, i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full transition-all ${
                  i === currentStepIndex
                    ? 'w-6 bg-amber-500'
                    : i < currentStepIndex
                    ? 'w-3 bg-emerald-500'
                    : 'w-2 bg-stone-300 dark:bg-stone-700'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Main Step Body */}
        <div className="p-6 sm:p-8 flex-1 overflow-y-auto space-y-6">
          <div className="space-y-3">
            <span className="inline-block px-3 py-1 rounded-md bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 font-bold text-xs">
              Bước {currentStep.stepNumber}
            </span>
            <p className="text-xl sm:text-2xl font-bold text-stone-900 dark:text-stone-50 leading-relaxed font-sans">
              {isEn ? currentStep.instructionEn : currentStep.instruction}
            </p>
          </div>

          {/* Chef Tip if available */}
          {currentStep.tip && (
            <div className="p-4 bg-amber-50 dark:bg-amber-950/40 rounded-2xl border border-amber-200/60 dark:border-amber-800/40 flex items-start gap-3">
              <Lightbulb className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-stone-700 dark:text-stone-300">
                <strong className="text-amber-700 dark:text-amber-400 block mb-0.5">{t.cookingTip}</strong>
                <span>{currentStep.tip}</span>
              </div>
            </div>
          )}

          {/* Interactive Step Timer */}
          {currentStep.timerSeconds ? (
            <div className="bg-stone-100 dark:bg-stone-800 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <Timer className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-xs text-stone-500 block">Thời gian hẹn giờ cho bước này</span>
                  <span className="text-3xl font-black text-stone-900 dark:text-stone-100 tabular-nums">
                    {formatTimer(secondsRemaining)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsTimerRunning(!isTimerRunning)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
                    isTimerRunning
                      ? 'bg-amber-500 text-white'
                      : 'bg-stone-900 dark:bg-white text-white dark:text-stone-900'
                  }`}
                >
                  {isTimerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  <span>{isTimerRunning ? 'Tạm Dừng' : 'Bắt Đầu Đếm'}</span>
                </button>

                <button
                  onClick={() => {
                    setIsTimerRunning(false);
                    setSecondsRemaining(currentStep.timerSeconds || 0);
                  }}
                  className="p-2 text-stone-500 hover:bg-stone-200 dark:hover:bg-stone-700 rounded-xl transition-colors"
                  title="Đặt lại hẹn giờ"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : null}

          {/* Voice Read Aloud Button */}
          <div className="flex items-center gap-3">
            <button
              onClick={toggleSpeech}
              className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors ${
                isSpeaking
                  ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                  : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
              }`}
            >
              {isSpeaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-amber-500" />}
              <span>{isSpeaking ? t.stopVoice : t.voiceRead}</span>
            </button>
          </div>
        </div>

        {/* Footer Navigation Bar */}
        <div className="p-4 sm:p-6 border-t border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-800/30 flex items-center justify-between gap-3">
          <button
            onClick={() => setCurrentStepIndex((prev) => Math.max(0, prev - 1))}
            disabled={currentStepIndex === 0}
            className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700 disabled:opacity-30 disabled:pointer-events-none flex items-center gap-1.5 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>{t.prevStep}</span>
          </button>

          {currentStepIndex < steps.length - 1 ? (
            <button
              onClick={() => setCurrentStepIndex((prev) => Math.min(steps.length - 1, prev + 1))}
              className="px-6 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-amber-600 hover:bg-amber-700 text-white flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <span>{t.nextStep}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={handleFinish}
              className="px-6 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-amber-600 hover:bg-amber-700 text-white flex items-center gap-2 shadow-md transition-all hover:scale-105 active:scale-95"
            >
              <Camera className="w-4 h-4" />
              <span>{isEn ? 'Take Photo & Verify (+75 XP)' : 'Chụp Ảnh Thành Phẩm & Duyệt Điểm (+75 XP)'}</span>
              <Sparkles className="w-3.5 h-3.5 text-amber-200" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
