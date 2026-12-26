// Text-to-speech (works offline with the OS voices on Windows/Android/iOS)
// and speech recognition (Chrome/Edge; usually needs internet).

let voicesCache: SpeechSynthesisVoice[] = [];

export function ttsSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  if (!ttsSupported()) return Promise.resolve([]);
  return new Promise((resolve) => {
    const read = () => {
      voicesCache = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en'));
      return voicesCache;
    };
    if (read().length) return resolve(voicesCache);
    const handler = () => {
      speechSynthesis.removeEventListener('voiceschanged', handler);
      resolve(read());
    };
    speechSynthesis.addEventListener('voiceschanged', handler);
    setTimeout(() => resolve(read()), 1500);
  });
}

function pickVoice(preferred?: string): SpeechSynthesisVoice | undefined {
  const voices = voicesCache.length ? voicesCache : speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'));
  if (preferred) {
    const v = voices.find((x) => x.name === preferred);
    // Network voices fail offline; fall back to a local one.
    if (v && (v.localService || navigator.onLine)) return v;
  }
  const pool = navigator.onLine ? voices : voices.filter((v) => v.localService);
  return (
    pool.find((v) => v.lang === 'en-US' && /natural|online/i.test(v.name)) ||
    pool.find((v) => v.lang === 'en-US') ||
    pool.find((v) => v.lang === 'en-GB') ||
    pool[0]
  );
}

export function speak(text: string, opts: { rate?: number; voice?: string } = {}): Promise<void> {
  if (!ttsSupported()) return Promise.resolve();
  return new Promise((resolve) => {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice(opts.voice);
    if (v) u.voice = v;
    u.lang = v?.lang || 'en-US';
    u.rate = opts.rate ?? 0.95;
    u.onend = () => resolve();
    u.onerror = () => resolve();
    speechSynthesis.speak(u);
  });
}

export function stopSpeaking() {
  if (ttsSupported()) speechSynthesis.cancel();
}

// ---- Speech recognition ----
type AnyRecognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

function getRecognitionCtor(): (new () => AnyRecognition) | null {
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition || w.webkitSpeechRecognition || null) as (new () => AnyRecognition) | null;
}

export function sttSupported(): boolean {
  return typeof window !== 'undefined' && !!getRecognitionCtor();
}

/** Listen once; resolves with all alternatives heard (may be empty). */
export function listenOnce(timeoutMs = 9000): { promise: Promise<string[]>; stop: () => void } {
  const Ctor = getRecognitionCtor();
  if (!Ctor) return { promise: Promise.reject(new Error('unsupported')), stop: () => {} };
  const rec = new Ctor();
  rec.lang = 'en-US';
  rec.interimResults = false;
  rec.maxAlternatives = 5;
  let timer: ReturnType<typeof setTimeout>;
  const promise = new Promise<string[]>((resolve, reject) => {
    let got: string[] = [];
    rec.onresult = (e) => {
      const r = e.results[0];
      got = Array.from({ length: r.length }, (_, i) => r[i].transcript);
    };
    rec.onerror = (e) => {
      clearTimeout(timer);
      if (e.error === 'no-speech' || e.error === 'aborted') resolve([]);
      else reject(new Error(e.error));
    };
    rec.onend = () => {
      clearTimeout(timer);
      resolve(got);
    };
    rec.start();
    timer = setTimeout(() => rec.stop(), timeoutMs);
  });
  return { promise, stop: () => rec.stop() };
}
