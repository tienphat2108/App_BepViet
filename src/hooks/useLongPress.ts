import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';

interface LongPressHandlers {
  onPointerDown: (e: ReactPointerEvent) => void;
  onPointerMove: (e: ReactPointerEvent) => void;
  onPointerUp: (e: ReactPointerEvent) => void;
  onPointerLeave: (e: ReactPointerEvent) => void;
}

/** Nhấn giữ ~ms để xem trước; thả sớm hơn được tính là bấm mở toàn bài. */
export function useLongPress(onClick: () => void, onLongPress: () => void, ms = 500): LongPressHandlers {
  const timer = useRef<number | null>(null);
  const fired = useRef(false);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const callbacks = useRef({ onClick, onLongPress });
  callbacks.current = { onClick, onLongPress };

  const clear = () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  };

  useEffect(() => clear, []);

  return {
    onPointerDown: (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      fired.current = false;
      origin.current = { x: e.clientX, y: e.clientY };
      clear();
      timer.current = window.setTimeout(() => {
        fired.current = true;
        callbacks.current.onLongPress();
      }, ms);
    },
    onPointerMove: (e) => {
      if (!origin.current) return;
      const dx = e.clientX - origin.current.x;
      const dy = e.clientY - origin.current.y;
      if (dx * dx + dy * dy > 144) clear();
    },
    onPointerUp: () => {
      clear();
      const wasTap = origin.current !== null && !fired.current;
      origin.current = null;
      if (wasTap) callbacks.current.onClick();
    },
    onPointerLeave: () => {
      clear();
      origin.current = null;
    },
  };
}