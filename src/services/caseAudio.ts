import { isSoundEnabled } from './sound';

const TICK_URL = '/sounds/csgo-case-tick.mp3';
const REVEAL_URL = '/sounds/csgo-case-reveal.mp3';

let ctx: AudioContext | null = null;
let tickBuffer: AudioBuffer | null = null;
let revealBuffer: AudioBuffer | null = null;
let muted = false;
let loadPromise: Promise<void> | null = null;

function context(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function setCaseMuted(value: boolean): void {
  muted = value;
}

export function isCaseMuted(): boolean {
  return muted;
}

/** Gọi ngay khi mở rương (trong lượt click của người dùng) để giải mã sẵn hai âm. */
export function preloadCaseSounds(): void {
  if (loadPromise) return;
  loadPromise = (async () => {
    const audio = context();
    if (!audio) return;
    const [tickRes, revealRes] = await Promise.all([fetch(TICK_URL), fetch(REVEAL_URL)]);
    const [tickData, revealData] = await Promise.all([tickRes.arrayBuffer(), revealRes.arrayBuffer()]);
    tickBuffer = await audio.decodeAudioData(tickData);
    revealBuffer = await audio.decodeAudioData(revealData);
  })().catch(() => {
    tickBuffer = null;
    revealBuffer = null;
  });
}

function play(buffer: AudioBuffer | null, volume: number): void {
  if (muted || !isSoundEnabled() || !buffer) return;
  const audio = context();
  if (!audio) return;
  const source = audio.createBufferSource();
  source.buffer = buffer;
  const gain = audio.createGain();
  gain.gain.value = volume;
  source.connect(gain).connect(audio.destination);
  source.start();
}

export function playCaseTick(): void {
  play(tickBuffer, 0.7);
}

export function playCaseReveal(): void {
  play(revealBuffer, 0.9);
}
