// Stand-alone listening and speaking practice, built from sentences in the lessons.
import type { Exercise, Lesson, Level } from '../types';
import { LEVELS } from '../types';
import type { AppState } from './store';
import { shuffle } from './text';

export type PracticeMode = 'cards' | 'listening' | 'speaking' | 'mistakes';

export interface PracticeItem {
  lessonId: string;
  exercise: Exercise;
}

export const LISTENING_SIZE = 8;
export const SPEAKING_SIZE = 5;
export const CARDS_SIZE = 20;
export const MISTAKES_SIZE = 10;

const wordCount = (s: string) => s.trim().split(/\s+/).length;

/** Finished lessons first. When there are too few, borrow from the current level and below. */
function sourceLessons(s: AppState, lessons: Lesson[]): Lesson[] {
  const done = lessons.filter((l) => s.lessons[l.id]);
  if (done.length >= 3) return done;
  const max = LEVELS.indexOf((s.level ?? 'A1') as Level);
  const near = lessons.filter((l) => !s.lessons[l.id] && LEVELS.indexOf(l.level) <= max).reverse();
  return [...done, ...near.slice(0, 3 - done.length)];
}

function pick(pool: PracticeItem[], size: number): PracticeItem[] {
  const seen = new Set<string>();
  const unique = shuffle(pool).filter(({ exercise: e }) => {
    const text = e.type === 'listen' || e.type === 'speak' ? e.text : '';
    if (!text || seen.has(text)) return false;
    seen.add(text);
    return true;
  });
  return unique.slice(0, size);
}

export function listeningSet(s: AppState, lessons: Lesson[]): PracticeItem[] {
  const pool = sourceLessons(s, lessons).flatMap((l) => {
    const texts = [
      ...l.vocab.map((v) => v.example),
      ...l.grammar.examples.map((e) => e.en),
      ...(l.dialogue ?? []).map((d) => d.text),
      ...l.exercises.flatMap((e) => (e.type === 'listen' ? [e.text] : [])),
    ].filter((t) => wordCount(t) >= 3 && wordCount(t) <= 12);
    return texts.map((text): PracticeItem => ({ lessonId: l.id, exercise: { type: 'listen', text } }));
  });
  return pick(pool, LISTENING_SIZE);
}

export function speakingSet(s: AppState, lessons: Lesson[]): PracticeItem[] {
  const pool = sourceLessons(s, lessons).flatMap((l) => {
    const items = [
      ...l.grammar.examples.map((e) => ({ text: e.en, translation: e.id })),
      ...l.exercises.flatMap((e) => (e.type === 'speak' ? [{ text: e.text, translation: e.translation }] : [])),
    ].filter((x) => wordCount(x.text) <= 14);
    return items.map((x): PracticeItem => ({ lessonId: l.id, exercise: { type: 'speak', ...x } }));
  });
  return pick(pool, SPEAKING_SIZE);
}
