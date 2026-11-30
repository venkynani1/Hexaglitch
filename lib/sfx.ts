// Tiny synthesised sound effects (no audio files). Muted by the sound toggle.
let ctx: AudioContext | null = null;
function tone(freq: number, dur: number, type: OscillatorType = 'sine', at = 0, vol = 0.07) {
  if (typeof window === 'undefined' || (window as any).__hxSound === false) return;
  try {
    ctx = ctx || new (window.AudioContext || (window as any).webkitAudioContext)();
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    const t = ctx.currentTime + at;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
  } catch {}
}
export const sfx = {
  ok: () => { tone(660, 0.12, 'triangle'); tone(990, 0.18, 'triangle', 0.09); },
  big: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', i * 0.09)),
  bad: () => { tone(200, 0.16, 'sawtooth', 0, 0.04); tone(150, 0.2, 'sawtooth', 0.08, 0.04); },
  tick: () => tone(880, 0.05, 'square', 0, 0.03),
  tap: () => tone(520, 0.04, 'sine', 0, 0.03),
  go: () => [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.3, 'sawtooth', i * 0.07, 0.04)),
};
