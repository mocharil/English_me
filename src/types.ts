export type Level = 'A1' | 'A2' | 'B1' | 'B2' | 'C1';
export const LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2', 'C1'];

export type Goal = 'work' | 'meeting' | 'email' | 'conversation' | 'travel' | 'exam';

export interface VocabItem {
  word: string;
  pos: string; // noun, verb, adj, phrase, ...
  meaning: string; // Indonesian meaning
  example: string; // English example sentence
  emoji?: string; // one emoji that pictures the word
}

/** Colour-coded roles used by formula visuals. */
export type Role = 'subject' | 'verb' | 'aux' | 'object' | 'time' | 'neg' | 'question' | 'extra';

export interface FormulaPart {
  text: string;
  role: Role;
}

/** Visual explanation blocks rendered as diagrams. */
export type Visual =
  | { kind: 'formula'; title?: string; parts: FormulaPart[]; example?: FormulaPart[] }
  | {
      kind: 'timeline';
      title?: string;
      events: {
        at: 'earlier-past' | 'past' | 'past-to-now' | 'now' | 'around-now' | 'repeated' | 'future';
        label: string;
        example?: string;
      }[];
    }
  | { kind: 'table'; title?: string; headers: string[]; rows: string[][] }
  | { kind: 'compare'; title?: string; pairs: { wrong: string; right: string; note?: string }[] }
  | { kind: 'cards'; title?: string; items: { emoji: string; label: string; text: string }[] }
  | { kind: 'scale'; title?: string; left: string; right: string; items: { text: string; pos: number }[] };

export interface GrammarPoint {
  title: string;
  summary?: string; // Indonesian one-liner: "Intinya: ..."
  explanation: string; // Indonesian; may use **bold**, *italic* and line breaks
  visuals?: Visual[];
  examples: { en: string; id: string }[];
  tip?: string; // Indonesian: common mistake for Indonesian speakers
  mnemonic?: string; // Indonesian: "cara gampang ingat"
}

/** Multiple-choice item used for the lesson pre-test and post-test. */
export interface QuizItem {
  prompt: string;
  options: string[];
  answer: number;
  explanation: string; // Indonesian
}

export interface DialogueLine {
  speaker: string;
  text: string;
}

export type Exercise =
  | { type: 'mcq'; prompt: string; options: string[]; answer: number; explanation: string }
  | { type: 'fill'; prompt: string; answers: string[]; hint?: string; explanation: string }
  | { type: 'order'; words: string[]; translation: string }
  | { type: 'listen'; text: string }
  | { type: 'speak'; text: string; translation: string }
  | { type: 'translate'; source: string; answers: string[] };

export interface Lesson {
  id: string; // e.g. "b1-03"
  level: Level;
  order: number;
  title: string;
  titleId: string; // Indonesian title
  emoji: string;
  tags: Goal[];
  intro: string; // Indonesian: why this lesson matters
  vocab: VocabItem[];
  grammar: GrammarPoint;
  dialogue?: DialogueLine[];
  exercises: Exercise[];
  quiz?: QuizItem[]; // same set used as pre-test (before) and post-test (after)
}

export interface PlacementQuestion {
  id: string;
  level: Level;
  skill: 'grammar' | 'vocab' | 'reading' | 'listening';
  prompt: string;
  passage?: string; // reading passage, or text to be spoken for listening
  options: string[];
  answer: number;
}
