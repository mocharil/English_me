// Badges are worked out from the saved progress, so there is nothing extra to store or sync.
import type { ArtName } from '../components/artwork';
import type { Lesson } from '../types';
import { LEVELS } from '../types';
import { levelProgress } from './recommend';
import { dailyGoalXp, streak, type AppState } from './store';

export interface Badge {
  id: string;
  art: ArtName;
  title: string;
  desc: string;
  now: number;
  goal: number;
}

export function badges(s: AppState, lessons: Lesson[]): Badge[] {
  const done = Object.values(s.lessons);
  const best = streak(s).best;
  const goal = dailyGoalXp(s);
  const levels = LEVELS.map((lv) => levelProgress(s, lessons, lv)).filter((p) => p.total);
  const closest = levels.sort((a, b) => b.done / b.total - a.done / a.total)[0] ?? { done: 0, total: 6 };
  const list: Badge[] = [];
  const add = (id: string, art: ArtName, title: string, desc: string, now: number, target: number) =>
    list.push({ id, art, title, desc, goal: target, now: Math.min(now, target) });
  add('first', 'badge-seed', 'Langkah pertama', 'Selesaikan 1 lesson', done.length, 1);
  add('streak3', 'streak', 'Mulai panas', 'Belajar 3 hari berturut-turut', best, 3);
  add('goal', 'target', 'Tepat sasaran', 'Capai target harian 5 kali', Object.values(s.daily).filter((x) => x >= goal).length, 5);
  add('perfect', 'star', 'Sempurna', 'Dapat 100% di satu post-test', done.some((l) => l.post === 100) ? 1 : 0, 1);
  add('words', 'skill-cards', 'Kolektor kata', 'Kumpulkan 50 kata', Object.keys(s.cards).length, 50);
  add('sprint', 'game-sprint', 'Secepat kilat', 'Jawab 20 kata di Kilat 60 detik', s.records?.sprint ?? 0, 20);
  add('lessons', 'badge-books', 'Kutu buku', 'Selesaikan 10 lesson', done.length, 10);
  add('streak7', 'badge-medal', 'Seminggu penuh', 'Belajar 7 hari berturut-turut', best, 7);
  add('xp', 'badge-rocket', 'Meluncur', 'Kumpulkan 1.000 XP', s.xp, 1000);
  add('level', 'badge-crown', 'Raja level', 'Tuntaskan semua lesson di satu level', closest.done, closest.total);
  return list;
}

/** Badges earned between two moments, to celebrate them right away. */
export function newBadges(before: AppState, after: AppState, lessons: Lesson[]): Badge[] {
  const had = new Set(badges(before, lessons).filter((b) => b.now >= b.goal).map((b) => b.id));
  return badges(after, lessons).filter((b) => b.now >= b.goal && !had.has(b.id));
}

/** Stars for a finished lesson, from its best score. */
export function lessonStars(p: { bestScore: number; post?: number }): number {
  const score = p.post ?? p.bestScore;
  return score >= 90 ? 3 : score >= 70 ? 2 : 1;
}
