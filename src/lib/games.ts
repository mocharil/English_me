// Quick word games. They use the learner's own words first, then words from the level being studied.
import type { Lesson } from '../types';
import { LEVELS } from '../types';
import { addXp, getState, update, type AppState, type GameId } from './store';
import { shuffle, todayKey } from './text';

export interface GameWord {
  id: string; // same id as its word card
  word: string;
  meaning: string;
  emoji?: string;
}

export const GAMES: { id: GameId; title: string; desc: string; rules: string[] }[] = [
  {
    id: 'match',
    title: 'Cocokkan kata',
    desc: 'Pasangkan 6 kata dengan artinya',
    rules: ['Pilih kata bahasa Inggris, lalu artinya.', 'Secepat mungkin. Salah pasang menambah 3 detik.'],
  },
  {
    id: 'sprint',
    title: 'Kilat 60 detik',
    desc: 'Jawab sebanyak mungkin sebelum waktu habis',
    rules: ['Satu kata muncul, pilih artinya.', 'Kumpulkan jawaban benar sebanyak mungkin dalam 60 detik.'],
  },
  {
    id: 'sound',
    title: 'Tebak suara',
    desc: 'Dengar kata, pilih gambarnya',
    rules: ['Dengar satu kata, lalu pilih gambar yang cocok.', 'Ada 10 kata. Siapkan speaker atau earphone.'],
  },
];

export const PAIRS = 6;
export const SPRINT_SECONDS = 60;
export const SOUND_ROUNDS = 10;
export const MISS_PENALTY = 3;
const MIN_POOL = 16;

/** Words to play with, without two entries that share a word or a meaning (the answer must be unambiguous). */
export function gameWords(s: AppState, lessons: Lesson[], withPicture = false): GameWord[] {
  const all = lessons.flatMap((l) => l.vocab.map((v) => ({ id: `${l.id}|${v.word}`, word: v.word, meaning: v.meaning, emoji: v.emoji, level: LEVELS.indexOf(l.level) })));
  const mine = LEVELS.indexOf(s.level ?? 'A1');
  const known = shuffle(all.filter((v) => s.cards[v.id]));
  const rest = all.filter((v) => !s.cards[v.id]);
  // Nearest level first: the current one, then easier ones, then harder ones.
  const near = shuffle(rest).sort((a, b) => distance(a.level, mine) - distance(b.level, mine));
  const out: GameWord[] = [];
  const seen = new Set<string>();
  for (const v of [...known, ...near]) {
    if (out.length >= Math.max(MIN_POOL, known.length)) break;
    const keys = [v.word.toLowerCase(), v.meaning.toLowerCase(), ...(withPicture ? [v.emoji ?? ''] : [])];
    if (withPicture && !v.emoji) continue;
    if (keys.some((k) => seen.has(k))) continue;
    keys.forEach((k) => seen.add(k));
    out.push({ id: v.id, word: v.word, meaning: v.meaning, emoji: v.emoji });
  }
  return shuffle(out);
}
const distance = (level: number, mine: number) => (level <= mine ? mine - level : 10 + level - mine);

/** The right word plus `n - 1` others, in random order. */
export function choices(word: GameWord, pool: GameWord[], n: number): GameWord[] {
  return shuffle([word, ...shuffle(pool.filter((w) => w.id !== word.id)).slice(0, n - 1)]);
}

/** Lower is better for the timed game, higher for the others. */
export const isRecord = (id: GameId, score: number, best?: number) =>
  best === undefined ? id === 'match' || score > 0 : id === 'match' ? score < best : score > best;

export function recordText(id: GameId, best?: number): string {
  if (best === undefined) return 'Belum pernah main';
  return id === 'match' ? `Rekor ${best} detik` : id === 'sprint' ? `Rekor ${best} kata` : `Rekor ${best} dari ${SOUND_ROUNDS}`;
}

/** Save the result. Learned words that were missed come back in the next card review. */
export function finishGame(id: GameId, score: number, xp: number, missed: GameWord[]): { record: boolean } {
  const best = getState().records?.[id];
  const record = isRecord(id, score, best);
  const now = Date.now();
  update((s) => {
    const cards = { ...s.cards };
    for (const w of missed) if (cards[w.id] && cards[w.id].due > now) cards[w.id] = { ...cards[w.id], due: now, updated: now };
    return { ...s, cards, records: record ? { ...s.records, [id]: score } : s.records };
  });
  if (xp) addXp(xp);
  return { record };
}

/** A different game is suggested every day. */
export function gameOfTheDay() {
  return GAMES[Number(todayKey().slice(-2)) % GAMES.length];
}
