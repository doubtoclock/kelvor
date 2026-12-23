import type { Hit } from "./physics";

/** Wooden clicks made on the fly. Silent until a visitor turns sound on. */
let ac: AudioContext | null = null;
let noise: AudioBuffer | null = null;
let on = false;
let heard = 0;
const listeners = new Set<() => void>();

export const soundOn = () => on;
export const subscribeSound = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};

export function toggleSound() {
  on = !on;
  if (on && !ac) {
    ac = new AudioContext();
    noise = ac.createBuffer(1, 4410, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (on) {
    void ac?.resume();
    click("piece", 900);
  }
  listeners.forEach((f) => f());
}

const TONE: Record<Hit, [number, number, number]> = {
  piece: [1700, 0.045, 0.5],
  wall: [320, 0.09, 0.35],
  pocket: [120, 0.2, 0.7],
};

export function click(kind: Hit, speed: number) {
  if (!on || !ac || !noise) return;
  const t = ac.currentTime;
  if (kind !== "pocket" && t - heard < 0.012) return;
  heard = t;
  const [base, len, mix] = TONE[kind];
  const hz = base * (0.88 + Math.random() * 0.24);
  const loud = Math.min(1, speed / 1800) ** 0.7;
  const tone = ac.createOscillator();
  const toneGain = ac.createGain();
  tone.type = "triangle";
  tone.frequency.setValueAtTime(hz, t);
  tone.frequency.exponentialRampToValueAtTime(hz * 0.6, t + len);
  toneGain.gain.setValueAtTime(0.32 * Math.max(0.12, loud), t);
  toneGain.gain.exponentialRampToValueAtTime(0.0001, t + len);
  const hiss = ac.createBufferSource();
  hiss.buffer = noise;
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = hz * 1.8;
  const hissGain = ac.createGain();
  hissGain.gain.setValueAtTime(Math.max(0.0002, mix * loud), t);
  hissGain.gain.exponentialRampToValueAtTime(0.0001, t + len * 0.5);
  tone.connect(toneGain).connect(ac.destination);
  hiss.connect(filter).connect(hissGain).connect(ac.destination);
  tone.start(t);
  tone.stop(t + len);
  hiss.start(t);
  hiss.stop(t + len);
}
