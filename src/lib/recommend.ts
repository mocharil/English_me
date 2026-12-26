import type { Goal, Lesson, Level } from '../types';
import { LEVELS } from '../types';
import type { AppState, Skill } from './store';

export const GOALS: { id: Goal; label: string; emoji: string; desc: string }[] = [
  { id: 'work', label: 'Kerja sehari-hari', emoji: '💼', desc: 'Ngobrol dengan rekan & atasan, telepon, tugas kantor' },
  { id: 'meeting', label: 'Meeting & presentasi', emoji: '📊', desc: 'Ikut diskusi, kasih pendapat, presentasi' },
  { id: 'email', label: 'Email & tulisan', emoji: '✉️', desc: 'Email profesional, chat, laporan' },
  { id: 'conversation', label: 'Ngobrol santai', emoji: '💬', desc: 'Small talk, teman baru, nonton & dengar native' },
  { id: 'travel', label: 'Traveling', emoji: '✈️', desc: 'Bandara, hotel, restoran, minta tolong' },
  { id: 'exam', label: 'Tes (TOEIC/IELTS)', emoji: '🎓', desc: 'Persiapan skor tes bahasa Inggris' },
];

/** Recommended lesson order: current level first, lessons matching goals first, unfinished only. */
export function recommendedLessons(s: AppState, lessons: Lesson[], limit = 3): Lesson[] {
  const level: Level = s.level ?? 'A1';
  const start = LEVELS.indexOf(level);
  const ordered = [...LEVELS.slice(start), ...LEVELS.slice(0, start)];
  const score = (l: Lesson) => l.tags.filter((t) => s.profile.goals.includes(t)).length;
  const out: Lesson[] = [];
  for (const lv of ordered) {
    const todo = lessons
      .filter((l) => l.level === lv && !s.lessons[l.id])
      .sort((a, b) => score(b) - score(a) || a.order - b.order);
    out.push(...todo);
    if (out.length >= limit) break;
  }
  return out.slice(0, limit);
}

export function levelProgress(s: AppState, lessons: Lesson[], level: Level): { done: number; total: number } {
  const lv = lessons.filter((l) => l.level === level);
  return { done: lv.filter((l) => s.lessons[l.id]).length, total: lv.length };
}

/** Suggest moving up when ≥80% of the current level is done with good scores. */
export function readyToLevelUp(s: AppState, lessons: Lesson[]): Level | null {
  if (!s.level) return null;
  const { done, total } = levelProgress(s, lessons, s.level);
  const lv = lessons.filter((l) => l.level === s.level && s.lessons[l.id]);
  const avg = lv.length ? lv.reduce((a, l) => a + s.lessons[l.id].bestScore, 0) / lv.length : 0;
  const next = LEVELS[LEVELS.indexOf(s.level) + 1];
  return next && total && done / total >= 0.8 && avg >= 75 ? next : null;
}

export function weakestSkill(s: AppState): Skill | null {
  const t = s.tests[s.tests.length - 1];
  if (!t) return null;
  let worst: Skill | null = null;
  let worstPct = 2;
  (Object.keys(t.bySkill) as Skill[]).forEach((k) => {
    const { c, t: total } = t.bySkill[k];
    if (!total) return;
    const pct = c / total;
    if (pct < worstPct) {
      worstPct = pct;
      worst = k;
    }
  });
  return worstPct < 0.75 ? worst : null;
}

export const SKILL_TIPS: Record<Skill, string> = {
  listening: 'Listening kamu paling perlu dilatih. Putar dialog tiap lesson 2–3x dan kerjakan latihan dikte tanpa melihat teks.',
  reading: 'Reading masih bisa ditingkatkan. Baca dialog pelan-pelan, lalu baca lagi dengan suara keras.',
  vocab: 'Vocabulary jadi kunci berikutnya. Review kartu kata setiap hari, walau cuma 5 menit.',
  grammar: 'Grammar perlu dikuatkan. Baca bagian "Tips" di tiap lesson dan ulangi latihan yang salah.',
};

export function greeting(): string {
  const h = new Date().getHours();
  // "Good night" is only for saying goodbye, so it is never a greeting here.
  if (h < 12) return 'Good morning';
  return h < 18 ? 'Good afternoon' : 'Good evening';
}
