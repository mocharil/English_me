/** Normalise an English answer for lenient comparison. */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc`]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[.,!?;:"()\-\u2013\u2014]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

/** 0..1 similarity between two strings after normalisation. */
export function similarity(a: string, b: string): number {
  const x = normalize(a);
  const y = normalize(b);
  const max = Math.max(x.length, y.length);
  if (!max) return 1;
  return 1 - levenshtein(x, y) / max;
}

export type Verdict = 'correct' | 'almost' | 'wrong';

/** Compare an answer to a list of accepted answers. `almost` = small typo, still counted as correct. */
export function judge(given: string, accepted: string[], typoThreshold = 0.88): { verdict: Verdict; best: string } {
  let best = accepted[0] ?? '';
  let bestScore = -1;
  for (const a of accepted) {
    if (normalize(a) === normalize(given)) return { verdict: 'correct', best: a };
    const s = similarity(a, given);
    if (s > bestScore) {
      bestScore = s;
      best = a;
    }
  }
  return { verdict: bestScore >= typoThreshold ? 'almost' : 'wrong', best };
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function todayKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function daysBetween(a: string, b: string): number {
  const da = new Date(a + 'T00:00:00');
  const db = new Date(b + 'T00:00:00');
  return Math.round((db.getTime() - da.getTime()) / 86400000);
}

/** Tiny markdown: **bold** and paragraphs separated by blank lines. Returns safe HTML. */
export function miniMarkdown(s: string): string {
  const esc = s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return esc
    .split(/\n{2,}/)
    .map(
      (p) =>
        `<p>${p
          // "***x** y*" (italic starting with bold) and "*y **x***" (italic ending with bold):
          // split the triple marker so bold and italic nest correctly.
          .replace(/(^|[\s(“"'\u2192])\*\*\*(?=\S)/g, '$1*\u0001**')
          .replace(/(?<=\S)\*\*\*/g, '**\u0001*')
          .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
          .replace(/(^|[^*\w])\*(?!\s)([^*\n]*?[^*\s])\*/g, '$1<em>$2</em>')
          .replace(/\u0001/g, '')
          .replace(/\n/g, '<br/>')}</p>`,
    )
    .join('');
}

/** Inline variant of miniMarkdown (no paragraph wrapper). */
export function inlineMd(s: string): string {
  return miniMarkdown(s).replace(/^<p>|<\/p>$/g, '').replace(/<\/p><p>/g, '<br/>');
}

/**
 * Prompt with a blank ("Did you ___ a good weekend?"). The blank becomes a drawn gap,
 * or the highlighted answer once it is known. Returns safe HTML.
 */
export function promptHtml(prompt: string, answer?: string): string {
  const esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  // Placeholder survives the markdown step untouched.
  const html = miniMarkdown(prompt.replace(/_{2,}/g, '\u0002'));
  const fill = answer ? `<mark>${esc(answer)}</mark>` : '<span class="gap" role="img" aria-label="kosong"></span>';
  return html.split('\u0002').join(fill);
}

/** Split a sentence around a word so the word can be highlighted. Also matches endings: visit -> visited. */
export function splitAround(sentence: string, word: string): [string, string, string] | null {
  const w = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp(`(^|[^A-Za-z])(${w}(?:s|es|d|ed|ing)?)(?![A-Za-z])`, 'i').exec(sentence);
  if (!m) return null;
  const at = m.index + m[1].length;
  return [sentence.slice(0, at), m[2], sentence.slice(at + m[2].length)];
}

/** Mark which words of the target sentence were present, in order, in what the learner typed or said. */
export function diffWords(target: string, given: string): { word: string; ok: boolean }[] {
  const words = target.trim().split(/\s+/);
  // One written word can hold several spoken ones ("follow-up"), so compare the parts and remember the owner.
  const a = words.flatMap((w, owner) =>
    normalize(w)
      .split(' ')
      .filter(Boolean)
      .map((t) => ({ t, owner })),
  );
  const b = normalize(given).split(' ');
  const lcs = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) lcs[i][j] = a[i].t === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  const ok = words.map(() => true);
  let i = 0;
  let j = 0;
  while (i < a.length) {
    if (j < b.length && a[i].t === b[j]) {
      i++;
      j++;
    } else if (j < b.length && lcs[i][j + 1] >= lcs[i + 1][j]) j++;
    else ok[a[i++].owner] = false;
  }
  return words.map((word, k) => ({ word, ok: ok[k] }));
}
