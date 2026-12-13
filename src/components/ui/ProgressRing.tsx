import React from 'react';

interface ProgressRingProps {
  /** Giá trị hoàn thành từ 0 đến 100. */
  value: number;
  size?: number;
  strokeWidth?: number;
  label: string;
  centerText?: string;
  tone?: 'terracotta' | 'sage' | 'neutral';
}

const TONE_CLASS: Record<NonNullable<ProgressRingProps['tone']>, string> = {
  terracotta: 'stroke-amber-600 dark:stroke-amber-400',
  sage: 'stroke-emerald-600 dark:stroke-emerald-400',
  neutral: 'stroke-stone-900 dark:stroke-stone-100',
};

/**
 * Vòng tiến độ xác định (Determinate Progress Ring) theo chuẩn ARIA progressbar.
 * Tự động tôn trọng prefers-reduced-motion qua Tailwind motion-reduce.
 */
export const ProgressRing: React.FC<ProgressRingProps> = ({
  value,
  size = 64,
  strokeWidth = 6,
  label,
  centerText,
  tone = 'terracotta',
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(Number.isFinite(value) ? value : 0)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      style={{ width: size, height: size }}
      className="relative inline-flex items-center justify-center shrink-0 select-none"
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-stone-200 dark:stroke-stone-800"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className={`${TONE_CLASS[tone]} transition-[stroke-dashoffset] duration-500 ease-out motion-reduce:transition-none`}
        />
      </svg>
      <span className="absolute text-xs font-bold text-stone-900 dark:text-stone-100 tabular-nums">
        {centerText ?? `${clamped}%`}
      </span>
    </div>
  );
};
