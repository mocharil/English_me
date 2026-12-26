// Simplified SM-2 spaced repetition.
export interface Card {
  id: string; // `${lessonId}|${word}`
  word: string;
  meaning: string;
  example: string;
  lessonId: string;
  ease: number;
  interval: number; // days
  reps: number;
  lapses: number;
  due: number; // epoch ms
  updated: number; // epoch ms (for sync merge)
}

export type Grade = 'again' | 'hard' | 'good' | 'easy';
const DAY = 86400000;

export function newCard(lessonId: string, v: { word: string; meaning: string; example: string }): Card {
  const now = Date.now();
  return {
    id: `${lessonId}|${v.word}`,
    word: v.word,
    meaning: v.meaning,
    example: v.example,
    lessonId,
    ease: 2.5,
    interval: 0,
    reps: 0,
    lapses: 0,
    due: now, // new words are due right away
    updated: now,
  };
}

export function review(card: Card, grade: Grade): Card {
  const now = Date.now();
  let { ease, interval, reps, lapses } = card;
  if (grade === 'again') {
    lapses += 1;
    reps = 0;
    interval = 0;
    ease = Math.max(1.3, ease - 0.2);
    return { ...card, ease, interval, reps, lapses, due: now + 10 * 60 * 1000, updated: now };
  }
  const q = grade === 'hard' ? 3 : grade === 'good' ? 4 : 5;
  ease = Math.max(1.3, ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  reps += 1;
  if (reps === 1) interval = grade === 'easy' ? 3 : 1;
  else if (reps === 2) interval = grade === 'hard' ? 3 : 6;
  else interval = Math.round(interval * (grade === 'hard' ? 1.2 : ease) * (grade === 'easy' ? 1.3 : 1));
  return { ...card, ease, interval, reps, lapses, due: now + interval * DAY, updated: now };
}

export function nextIntervalLabel(card: Card, grade: Grade): string {
  const r = review(card, grade);
  if (grade === 'again') return '10 mnt';
  return `${Math.max(1, r.interval)} hari`;
}

/** Strength 0..1 for display. */
export function strength(card: Card): number {
  return Math.min(1, card.interval / 30);
}
