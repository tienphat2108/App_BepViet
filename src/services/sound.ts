export type SoundKind = 'tap' | 'success' | 'complete' | 'warn';

let enabled = true;
let ctx: AudioContext | null = null;

export function setSoundEnabled(value: boolean): void {
  enabled = value;
}

export function isSoundEnabled(): boolean {
  return enabled;
}

function context(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

const VOICES: Record<SoundKind, { freqs: number[]; gap: number; dur: number; gain: number; type: OscillatorType }> = {
  tap: { freqs: [520], gap: 0, dur: 0.07, gain: 0.05, type: 'sine' },
  success: { freqs: [660, 880], gap: 0.09, dur: 0.13, gain: 0.07, type: 'sine' },
  complete: { freqs: [523, 659, 784, 1046], gap: 0.12, dur: 0.18, gain: 0.08, type: 'triangle' },
  warn: { freqs: [392, 330], gap: 0.14, dur: 0.16, gain: 0.06, type: 'sine' },
};

/** Mỗi âm gắn với một việc người dùng vừa thấy trên màn hình, không phát nền. */
export function playSound(kind: SoundKind): void {
  if (!enabled) return;
  const audio = context();
  if (!audio) return;
  const voice = VOICES[kind];
  const now = audio.currentTime;
  voice.freqs.forEach((freq, index) => {
    const start = now + index * voice.gap;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = voice.type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(voice.gain, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + voice.dur);
    osc.connect(gain).connect(audio.destination);
    osc.start(start);
    osc.stop(start + voice.dur + 0.02);
  });
}