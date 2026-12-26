// "Hari ini": turns the learner's state into a short ordered to-do list with one clear next step.
import type { Lesson } from '../types';
import { CARDS_SIZE, LISTENING_SIZE, SPEAKING_SIZE } from './practice';
import { recommendedLessons } from './recommend';
import { latestSession, lessonPhases, type LessonSession } from './session';
import { doneToday, type AppState, type PlanStepId } from './store';

export interface PlanStep {
  id: PlanStepId;
  done: boolean;
  title: string;
  desc: string;
  minutes: number;
  href: string;
  lesson?: Lesson;
  session?: LessonSession;
}

export function dueCards(s: AppState) {
  const now = Date.now();
  return Object.values(s.cards).filter((c) => c.due <= now);
}

export function dailyPlan(s: AppState, lessons: Lesson[]): PlanStep[] {
  const done = doneToday(s);
  const steps: PlanStep[] = [];

  const due = Math.min(CARDS_SIZE, dueCards(s).length);
  if (done.review || due) {
    steps.push({
      id: 'review',
      done: !!done.review,
      title: done.review ? `Review ${done.review} kata` : `Review ${due} kata`,
      desc: 'Ingat artinya dulu, lalu cek jawabannya.',
      minutes: Math.max(1, Math.round(due * 0.2)),
      href: '/practice/cards',
    });
  }

  if (done.lesson) {
    const l = lessons.find((x) => x.id === done.lesson);
    steps.push({ id: 'lesson', done: true, title: l?.title ?? 'Lesson', desc: '', minutes: 0, href: `/lesson/${done.lesson}`, lesson: l });
  } else {
    const open = latestSession(lessons);
    const lesson = open?.lesson ?? recommendedLessons(s, lessons, 1)[0];
    if (lesson) {
      const total = lessonPhases(lesson).length;
      const left = open ? total - lessonPhases(lesson).indexOf(open.session.phase) : total;
      steps.push({
        id: 'lesson',
        done: false,
        title: lesson.title,
        desc: lesson.titleId,
        minutes: left * 2,
        href: `/lesson/${lesson.id}`,
        lesson,
        session: open?.session,
      });
    }
  }

  // Alternate the output skill by day so both get trained; keep whichever was already finished today.
  const speakDay = done.speaking ? true : done.listening ? false : new Date().getDate() % 2 === 0;
  steps.push(
    speakDay
      ? {
          id: 'speaking',
          done: !!done.speaking,
          title: `Latihan ngomong, ${SPEAKING_SIZE} kalimat`,
          desc: 'Dengar contohnya, lalu tirukan dengan suara keras.',
          minutes: 3,
          href: '/practice/speaking',
        }
      : {
          id: 'listening',
          done: !!done.listening,
          title: `Latihan listening, ${LISTENING_SIZE} kalimat`,
          desc: 'Dengar kalimatnya, lalu ketik yang kamu dengar.',
          minutes: 4,
          href: '/practice/listening',
        },
  );

  // Finished steps on top, then an unfinished lesson (pick up where you left off), then the rest in order.
  const rank = (x: PlanStep) => (x.done ? 0 : x.session ? 1 : 2);
  return steps.sort((a, b) => rank(a) - rank(b));
}
