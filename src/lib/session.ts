// Unfinished lessons, kept on this device so a lesson can be closed and resumed at the same spot.
import type { Lesson } from '../types';

export type Phase = 'pre' | 'vocab' | 'grammar' | 'dialogue' | 'practice' | 'post' | 'done';

export const PHASE_LABEL: Record<Phase, string> = {
  pre: 'Pre-test',
  vocab: 'Kosakata',
  grammar: 'Grammar',
  dialogue: 'Dialog',
  practice: 'Latihan',
  post: 'Post-test',
  done: 'Hasil',
};

export interface LessonSession {
  phase: Phase;
  reached: number; // furthest phase index opened so far
  queue: { i: number; retry: boolean }[]; // i = index into lesson.exercises
  pos: number;
  firstTry: number;
  preScore: number | null;
  practiceScore: number | null;
  exerciseCount: number; // guards against content that changed since the session was saved
  savedAt: number;
}

const KEY = 'em.sessions.v1';

function readAll(): Record<string, LessonSession> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') as Record<string, LessonSession>;
  } catch {
    return {};
  }
}

export function lessonPhases(lesson: Lesson): Phase[] {
  const p: Phase[] = [];
  if (lesson.quiz?.length) p.push('pre');
  p.push('vocab', 'grammar');
  if (lesson.dialogue?.length) p.push('dialogue');
  p.push('practice');
  if (lesson.quiz?.length) p.push('post');
  return p;
}

export function getSession(lesson: Lesson): LessonSession | null {
  const s = readAll()[lesson.id];
  if (!s || s.exerciseCount !== lesson.exercises.length) return null;
  if (!lessonPhases(lesson).includes(s.phase) || !s.queue?.[s.pos]) return null;
  return s;
}

export function saveSession(lessonId: string, s: LessonSession) {
  localStorage.setItem(KEY, JSON.stringify({ ...readAll(), [lessonId]: s }));
}

export function clearSession(lessonId: string) {
  const all = readAll();
  delete all[lessonId];
  localStorage.setItem(KEY, JSON.stringify(all));
}

export function clearAllSessions() {
  localStorage.removeItem(KEY);
}

/** The lesson that was left unfinished most recently, if any. */
export function latestSession(lessons: Lesson[]): { lesson: Lesson; session: LessonSession } | null {
  let best: { lesson: Lesson; session: LessonSession } | null = null;
  for (const lesson of lessons) {
    const session = getSession(lesson);
    if (session && (!best || session.savedAt > best.session.savedAt)) best = { lesson, session };
  }
  return best;
}
