import { useSyncExternalStore } from 'react';
import type { Exercise, Goal, Level } from '../types';
import { clearAllSessions } from './session';
import type { Card } from './srs';
import { daysBetween, todayKey } from './text';

export type Skill = 'grammar' | 'vocab' | 'reading' | 'listening';

export interface TestResult {
  date: number;
  assessed: Level | null; // highest level passed (null = below A1)
  studyLevel: Level;
  correct: number;
  total: number;
  bySkill: Record<Skill, { c: number; t: number }>;
  byLevel: Partial<Record<Level, { c: number; t: number }>>;
}

export interface Mistake {
  id: string;
  lessonId: string;
  exercise: Exercise;
  given: string;
  date: number;
}

export interface LessonProgress {
  completedAt: number;
  bestScore: number; // 0..100 (practice, first try)
  attempts: number;
  pre?: number; // first pre-test score 0..100 (baseline, before studying)
  post?: number; // best post-test score 0..100
}

export type PlanStepId = 'review' | 'lesson' | 'speaking' | 'listening';

/** Which steps of today's plan are finished. The value is a detail: number of words, or lesson id. */
export interface TodayLog {
  date: string; // yyyy-mm-dd
  done: Partial<Record<PlanStepId, string>>;
}

export type GameId = 'match' | 'sprint' | 'sound';

export interface AppState {
  version: 1;
  updatedAt: number;
  profile: {
    name: string;
    goals: Goal[];
    dailyMinutes: number;
    reason: string;
    onboarded: boolean;
    createdAt: number;
  };
  level: Level | null; // level currently studied
  tests: TestResult[];
  lessons: Record<string, LessonProgress>;
  cards: Record<string, Card>;
  xp: number;
  daily: Record<string, number>; // yyyy-mm-dd -> xp earned that day
  mistakes: Mistake[];
  today: TodayLog;
  records?: Partial<Record<GameId, number>>; // best result per game (match: seconds, others: correct answers)
  settings: { rate: number; voice: string; autoplay: boolean };
}

const KEY = 'em.state.v1';

export function defaultState(): AppState {
  return {
    version: 1,
    updatedAt: 0,
    profile: { name: '', goals: [], dailyMinutes: 10, reason: '', onboarded: false, createdAt: Date.now() },
    level: null,
    tests: [],
    lessons: {},
    cards: {},
    xp: 0,
    daily: {},
    mistakes: [],
    today: { date: '', done: {} },
    settings: { rate: 0.95, voice: '', autoplay: true },
  };
}

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const d = defaultState();
    return {
      ...d,
      ...parsed,
      profile: { ...d.profile, ...parsed.profile },
      settings: { ...d.settings, ...parsed.settings },
    } as AppState;
  } catch {
    return defaultState();
  }
}

let state: AppState = load();
const listeners = new Set<() => void>();

export function getState(): AppState {
  return state;
}

/** Replace state without bumping updatedAt (used by sync). */
export function replaceState(next: AppState) {
  state = next;
  localStorage.setItem(KEY, JSON.stringify(state));
  listeners.forEach((l) => l());
}

export function update(fn: (s: AppState) => AppState) {
  replaceState({ ...fn(state), updatedAt: Date.now() });
}

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getState);
}

// ---------- domain helpers ----------
export function addXp(amount: number) {
  update((s) => {
    const k = todayKey();
    return { ...s, xp: s.xp + amount, daily: { ...s.daily, [k]: (s.daily[k] || 0) + amount } };
  });
}

/** Finished plan steps for today (empty on a new day, or for data saved by an older version). */
export function doneToday(s: AppState): TodayLog['done'] {
  return s.today?.date === todayKey() ? s.today.done : {};
}

export function markDone(step: PlanStepId, detail: string) {
  update((s) => ({ ...s, today: { date: todayKey(), done: { ...doneToday(s), [step]: detail } } }));
}

export function dailyGoalXp(s: AppState): number {
  return s.profile.dailyMinutes * 4;
}

/** Current streak: consecutive days (ending today or yesterday) with any XP. */
export function streak(s: AppState): { current: number; best: number } {
  const days = Object.keys(s.daily)
    .filter((k) => s.daily[k] > 0)
    .sort();
  let best = 0;
  let run = 0;
  for (let i = 0; i < days.length; i++) {
    run = i > 0 && daysBetween(days[i - 1], days[i]) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  const today = todayKey();
  const last = days[days.length - 1];
  const current = last && daysBetween(last, today) <= 1 ? run : 0;
  return { current, best };
}

export function recordMistake(lessonId: string, exercise: Exercise, given: string) {
  update((s) => {
    const id = `${lessonId}:${JSON.stringify(exercise).length}:${Date.now()}`;
    const filtered = s.mistakes.filter((m) => JSON.stringify(m.exercise) !== JSON.stringify(exercise));
    return { ...s, mistakes: [{ id, lessonId, exercise, given, date: Date.now() }, ...filtered].slice(0, 80) };
  });
}

export function clearMistake(exercise: Exercise) {
  update((s) => ({ ...s, mistakes: s.mistakes.filter((m) => JSON.stringify(m.exercise) !== JSON.stringify(exercise)) }));
}

function mergeToday(a?: TodayLog, b?: TodayLog): TodayLog {
  if (!a || !b) return a ?? b ?? { date: '', done: {} };
  if (a.date === b.date) return { date: a.date, done: { ...b.done, ...a.done } };
  return a.date > b.date ? a : b;
}

function mergeRecords(a: AppState['records'] = {}, b: AppState['records'] = {}): AppState['records'] {
  const out = { ...b, ...a };
  if (a.match !== undefined && b.match !== undefined) out.match = Math.min(a.match, b.match);
  for (const id of ['sprint', 'sound'] as const) if (a[id] !== undefined && b[id] !== undefined) out[id] = Math.max(a[id], b[id]);
  return out;
}

/** Merge two states (local + remote) so progress from several devices is never lost. */
export function mergeStates(a: AppState, b: AppState): AppState {
  const newer = a.updatedAt >= b.updatedAt ? a : b;
  const lessons: Record<string, LessonProgress> = { ...a.lessons };
  for (const [id, p] of Object.entries(b.lessons)) {
    const q = lessons[id];
    lessons[id] = !q
      ? p
      : {
          completedAt: Math.min(q.completedAt, p.completedAt),
          bestScore: Math.max(q.bestScore, p.bestScore),
          attempts: Math.max(q.attempts, p.attempts),
          pre: q.pre ?? p.pre,
          post: Math.max(q.post ?? -1, p.post ?? -1) >= 0 ? Math.max(q.post ?? -1, p.post ?? -1) : undefined,
        };
  }
  const cards: Record<string, Card> = { ...a.cards };
  for (const [id, c] of Object.entries(b.cards)) {
    if (!cards[id] || cards[id].updated < c.updated) cards[id] = c;
  }
  const daily: Record<string, number> = { ...a.daily };
  for (const [d, x] of Object.entries(b.daily)) daily[d] = Math.max(daily[d] || 0, x);
  const testsMap = new Map<number, TestResult>();
  [...a.tests, ...b.tests].forEach((t) => testsMap.set(t.date, t));
  const tests = [...testsMap.values()].sort((x, y) => x.date - y.date);
  const mistakeMap = new Map<string, Mistake>();
  [...newer.mistakes].forEach((m) => mistakeMap.set(m.id, m));
  return {
    ...newer,
    lessons,
    cards,
    daily,
    tests,
    xp: Math.max(a.xp, b.xp),
    mistakes: [...mistakeMap.values()],
    today: mergeToday(a.today, b.today),
    records: mergeRecords(a.records, b.records),
    updatedAt: Math.max(a.updatedAt, b.updatedAt),
  };
}

// ---------- activity outbox (append-only history, flushed to Supabase) ----------
export type ActivityKind = 'pretest' | 'posttest' | 'lesson' | 'placement' | 'review';
export interface Activity {
  id: string;
  kind: ActivityKind;
  lesson_id: string | null;
  score: number | null;
  data: Record<string, unknown>;
  created_at: string;
}
const OUTBOX = 'em.outbox.v1';

function uuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function getOutbox(): Activity[] {
  try {
    return JSON.parse(localStorage.getItem(OUTBOX) || '[]') as Activity[];
  } catch {
    return [];
  }
}

export function setOutbox(list: Activity[]) {
  localStorage.setItem(OUTBOX, JSON.stringify(list));
}

/** Record a learning event. Kept on the device until it reaches Supabase. */
export function logActivity(kind: ActivityKind, lessonId: string | null, score: number | null, data: Record<string, unknown> = {}) {
  setOutbox([...getOutbox(), { id: uuid(), kind, lesson_id: lessonId, score, data, created_at: new Date().toISOString() }]);
  listeners.forEach((l) => l());
}

export function exportBackup(): string {
  return JSON.stringify(state, null, 2);
}

export function importBackup(json: string) {
  const parsed = JSON.parse(json) as AppState;
  if (parsed.version !== 1 || !parsed.profile) throw new Error('File backup tidak valid');
  replaceState(mergeStates(state, parsed));
}

export function resetAll() {
  clearAllSessions();
  replaceState(defaultState());
}
