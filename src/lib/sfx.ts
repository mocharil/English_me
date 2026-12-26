// Tiny sound effects with WebAudio (no files, works offline).
let ctx: AudioContext | null = null;

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.08) {
  if (!ctx) ctx = new AudioContext();
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(gain, ctx.currentTime + start);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
  o.connect(g).connect(ctx.destination);
  o.start(ctx.currentTime + start);
  o.stop(ctx.currentTime + start + dur);
}

export const sfx = {
  /** The pitch climbs with every correct answer in a row. */
  correct(combo = 1) {
    try {
      const up = 2 ** (Math.min(Math.max(combo, 1) - 1, 8) / 12);
      tone(660 * up, 0, 0.12);
      tone(880 * up, 0.1, 0.18);
    } catch {
      /* audio not available */
    }
  },
  wrong() {
    try {
      tone(220, 0, 0.22, 'triangle', 0.07);
    } catch {
      /* ignore */
    }
  },
  finish() {
    try {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.11, 0.25));
    } catch {
      /* ignore */
    }
  },
};
