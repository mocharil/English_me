import type { Level, PlacementQuestion } from '../types';
import { LEVELS } from '../types';
import type { Skill, TestResult } from './store';
import { shuffle } from './text';

export const PER_LEVEL = 6;
export const PASS_MARK = 4; // out of PER_LEVEL

/** Choose PER_LEVEL questions for a level, always including listening + reading. */
export function pickBlock(bank: PlacementQuestion[], level: Level): PlacementQuestion[] {
  const pool = bank.filter((q) => q.level === level);
  const bySkill = (s: string) => shuffle(pool.filter((q) => q.skill === s));
  const chosen = [
    ...bySkill('listening').slice(0, 1),
    ...bySkill('reading').slice(0, 1),
    ...bySkill('vocab').slice(0, 2),
    ...bySkill('grammar').slice(0, 2),
  ];
  const rest = shuffle(pool.filter((q) => !chosen.includes(q)));
  while (chosen.length < PER_LEVEL && rest.length) chosen.push(rest.pop()!);
  return shuffle(chosen);
}

export interface BlockResult {
  level: Level;
  correct: number;
  total: number;
}

/**
 * Adaptive flow: start at A2, go up after a pass, go down after a fail when nothing has been passed yet.
 * Returns the next level to test, or null when finished.
 */
export function nextLevel(blocks: BlockResult[]): Level | null {
  if (!blocks.length) return 'A2';
  const last = blocks[blocks.length - 1];
  const idx = LEVELS.indexOf(last.level);
  const tested = new Set(blocks.map((b) => b.level));
  const passed = last.correct >= PASS_MARK;
  if (passed) {
    const up = LEVELS[idx + 1];
    return up && !tested.has(up) ? up : null;
  }
  const anyPassed = blocks.some((b) => b.correct >= PASS_MARK);
  const down = LEVELS[idx - 1];
  return !anyPassed && down && !tested.has(down) ? down : null;
}

export function finalResult(
  blocks: BlockResult[],
  answers: { q: PlacementQuestion; ok: boolean }[],
): TestResult {
  const passedLevels = blocks.filter((b) => b.correct >= PASS_MARK).map((b) => b.level);
  const assessed = passedLevels.length
    ? LEVELS[Math.max(...passedLevels.map((l) => LEVELS.indexOf(l)))]
    : null;
  let studyLevel: Level;
  if (!assessed) studyLevel = 'A1';
  else {
    const next = LEVELS[LEVELS.indexOf(assessed) + 1];
    const nextBlock = blocks.find((b) => b.level === next);
    // Move up only when the next level was already half-understood; otherwise consolidate.
    studyLevel = next && nextBlock && nextBlock.correct >= PER_LEVEL / 2 ? next : assessed;
    if (assessed === 'C1') studyLevel = 'C1';
  }
  const bySkill: Record<Skill, { c: number; t: number }> = {
    grammar: { c: 0, t: 0 },
    vocab: { c: 0, t: 0 },
    reading: { c: 0, t: 0 },
    listening: { c: 0, t: 0 },
  };
  answers.forEach(({ q, ok }) => {
    bySkill[q.skill].t += 1;
    if (ok) bySkill[q.skill].c += 1;
  });
  const byLevel: TestResult['byLevel'] = {};
  blocks.forEach((b) => (byLevel[b.level] = { c: b.correct, t: b.total }));
  return {
    date: Date.now(),
    assessed,
    studyLevel,
    correct: answers.filter((a) => a.ok).length,
    total: answers.length,
    bySkill,
    byLevel,
  };
}

export const LEVEL_INFO: Record<Level, { name: string; desc: string }> = {
  A1: { name: 'Beginner', desc: 'Bisa memahami & memakai kalimat sederhana sehari-hari.' },
  A2: { name: 'Elementary', desc: 'Bisa berkomunikasi untuk hal rutin: kerja, belanja, perjalanan.' },
  B1: { name: 'Intermediate', desc: 'Bisa bercerita, memberi opini, dan menangani situasi kerja umum.' },
  B2: { name: 'Upper Intermediate', desc: 'Lancar di meeting, diskusi, dan email profesional.' },
  C1: { name: 'Advanced', desc: 'Fleksibel, persuasif, dan natural di hampir semua situasi.' },
};

export const SKILL_LABEL: Record<Skill, string> = {
  grammar: 'Grammar',
  vocab: 'Vocabulary',
  reading: 'Reading',
  listening: 'Listening',
};
