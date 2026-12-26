import { useSyncExternalStore } from 'react';
import type { Lesson, Level } from '../types';
import { LEVELS } from '../types';
import { lessonsA1 } from './lessons-a1';
import { lessonsA2 } from './lessons-a2';
import { lessonsB1 } from './lessons-b1';
import { lessonsB2 } from './lessons-b2';
import { lessonsC1 } from './lessons-c1';

/** Lessons shipped inside the app — always available offline. */
export const bundledLessons: Lesson[] = [...lessonsA1, ...lessonsA2, ...lessonsB1, ...lessonsB2, ...lessonsC1];

const REMOTE_KEY = 'em.remoteLessons.v1';

function isLesson(x: unknown): x is Lesson {
  const l = x as Lesson;
  return (
    !!l &&
    typeof l.id === 'string' &&
    LEVELS.includes(l.level) &&
    typeof l.title === 'string' &&
    Array.isArray(l.vocab) &&
    Array.isArray(l.exercises) &&
    !!l.grammar
  );
}

function loadRemote(): Lesson[] {
  try {
    const raw = localStorage.getItem(REMOTE_KEY);
    return raw ? (JSON.parse(raw) as unknown[]).filter(isLesson) : [];
  } catch {
    return [];
  }
}

let remote: Lesson[] = loadRemote();
let all: Lesson[] = compute();
const listeners = new Set<() => void>();

function compute(): Lesson[] {
  const map = new Map<string, Lesson>();
  bundledLessons.forEach((l) => map.set(l.id, l));
  remote.forEach((l) => map.set(l.id, l)); // online version wins over bundled version
  return [...map.values()].sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.order - b.order);
}

/** Called by sync after downloading lessons from Supabase; cached for offline use. */
export function setRemoteLessons(list: unknown[]): number {
  remote = list.filter(isLesson);
  localStorage.setItem(REMOTE_KEY, JSON.stringify(remote));
  all = compute();
  listeners.forEach((l) => l());
  return remote.length;
}

export function remoteLessonCount(): number {
  return remote.length;
}

export function getLessons(): Lesson[] {
  return all;
}

export function useLessons(): Lesson[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => all,
  );
}

export function lessonsByLevel(list: Lesson[], level: Level): Lesson[] {
  return list.filter((l) => l.level === level);
}

export function findLesson(id: string): Lesson | undefined {
  return all.find((l) => l.id === id);
}
