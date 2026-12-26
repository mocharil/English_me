import { useMemo } from 'react';
import { useLessons } from '../content';
import { Icon } from '../components/Icon';
import { Bar, Marked, SpeakButton } from '../components/ui';
import { navigate } from '../lib/nav';
import { SKILL_LABEL } from '../lib/placement';
import { dailyPlan, type PlanStep } from '../lib/plan';
import { greeting, levelProgress, readyToLevelUp, recommendedLessons, weakestSkill } from '../lib/recommend';
import { lessonPhases, PHASE_LABEL } from '../lib/session';
import { dailyGoalXp, streak, update, useAppState, type Skill } from '../lib/store';
import { useSyncStatus } from '../lib/sync';
import { todayKey } from '../lib/text';

const SKILL_HREF: Record<Skill, string> = {
  listening: '/practice/listening',
  vocab: '/practice/cards',
  grammar: '/learn',
  reading: '/learn',
};

export function Home() {
  const s = useAppState();
  const lessons = useLessons();
  const plan = dailyPlan(s, lessons);
  const todo = plan.filter((p) => !p.done);
  const minutes = todo.reduce((a, p) => a + p.minutes, 0);
  const extra = recommendedLessons(s, lessons, 1)[0];

  return (
    <div className="page home">
      <div className="home-main">
        <header className="page-head">
          <h1>
            {greeting()}, {s.profile.name || 'friend'}
          </h1>
          <p className="muted">
            {todo.length
              ? `${todo.length} langkah ${todo.length < plan.length ? 'lagi' : 'hari ini'}, sekitar ${minutes} menit.`
              : 'Rencana hari ini selesai. Sampai besok!'}
          </p>
        </header>

        <Notice />

        <section className="sheet plan" aria-label="Rencana hari ini">
          {plan.map((p) => (p === todo[0] ? <CurrentStep key={p.id} step={p} /> : <StepRow key={p.id} step={p} />))}
          {!todo.length && extra && (
            <button className="plan-row" onClick={() => navigate(`/lesson/${extra.id}`)}>
              <Icon name="book" />
              <span className="grow">Masih semangat? Mulai “{extra.title}”</span>
              <Icon name="right" size={18} />
            </button>
          )}
        </section>

        <WordOfTheDay />
      </div>

      <aside className="home-side">
        <Goal />
        <NeedsWork />
        {s.profile.reason && (
          <div className="side-block">
            <h2 className="side-title">Alasanmu belajar</h2>
            <p>{s.profile.reason}</p>
          </div>
        )}
      </aside>
    </div>
  );
}

function StepRow({ step }: { step: PlanStep }) {
  if (step.done) {
    return (
      <div className="plan-row done">
        <span className="tick on">
          <Icon name="check" size={14} />
        </span>
        <span className="grow">{step.title}</span>
        <span className="sr-only">selesai</span>
      </div>
    );
  }
  return (
    <button className="plan-row" onClick={() => navigate(step.href)}>
      <span className="tick" />
      <span className="grow">{step.lesson ? `Lesson: ${step.title}` : step.title}</span>
      <span className="muted">{step.minutes} menit</span>
    </button>
  );
}

function CurrentStep({ step }: { step: PlanStep }) {
  const s = useAppState();
  const lessons = useLessons();
  const { lesson, session } = step;
  const phases = lesson ? lessonPhases(lesson) : [];
  const at = session ? phases.indexOf(session.phase) : 0;
  const total = lesson ? levelProgress(s, lessons, lesson.level).total : 0;
  return (
    <div className="plan-now">
      {lesson && (
        <p className="muted">
          Lesson {lesson.level}, {lesson.order} dari {total}
        </p>
      )}
      <h2>{step.title}</h2>
      <p className="muted">{step.desc}</p>
      {session && (
        <div className="resume">
          <p className="muted">Lanjut dari bagian {PHASE_LABEL[session.phase]}</p>
          <div className="stages" role="img" aria-label={`${at} dari ${phases.length} bagian selesai`}>
            {phases.map((p, i) => (
              <span key={p} className={i < at ? 'on' : ''} />
            ))}
          </div>
        </div>
      )}
      <button className="btn primary big" onClick={() => navigate(step.href)}>
        {session ? 'Lanjutkan' : 'Mulai'}
      </button>
    </div>
  );
}

/** At most one message at a time, so it never competes with the plan. */
function Notice() {
  const s = useAppState();
  const lessons = useLessons();
  const sync = useSyncStatus();
  const levelUp = readyToLevelUp(s, lessons);
  if (levelUp) {
    return (
      <div className="notice">
        <p className="grow">
          <strong>Kamu siap naik ke {levelUp}.</strong> Sebagian besar materi {s.level} sudah kamu kuasai.
        </p>
        <button className="btn ghost" onClick={() => navigate('/test')}>
          Tes dulu
        </button>
        <button className="btn ghost" onClick={() => update((x) => ({ ...x, level: levelUp }))}>
          Naik ke {levelUp}
        </button>
      </div>
    );
  }
  if (!s.tests.length) {
    return (
      <div className="notice">
        <p className="grow">
          <strong>Belum tes level.</strong> Sekitar 10 menit, supaya lesson pas dengan kemampuanmu.
        </p>
        <button className="btn ghost" onClick={() => navigate('/test')}>
          Ikuti tes
        </button>
      </div>
    );
  }
  if (sync.configured && !sync.email) {
    return (
      <div className="notice">
        <p className="grow">
          <strong>Progresmu hanya ada di browser ini.</strong> Masuk supaya tidak hilang.
        </p>
        <button className="btn ghost" onClick={() => navigate('/settings')}>
          Masuk
        </button>
      </div>
    );
  }
  return null;
}

function Goal() {
  const s = useAppState();
  const today = s.daily[todayKey()] || 0;
  const goal = dailyGoalXp(s);
  const st = streak(s);
  // Monday to Sunday of this week.
  const now = new Date();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const days = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((label, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const k = todayKey(d);
    return { k, label, on: (s.daily[k] || 0) > 0 };
  });
  return (
    <section className="sheet goal-sheet" aria-label="Target hari ini">
      <p>
        <strong>
          {today} dari {goal} XP
        </strong>
        {today >= goal && <span className="muted"> tercapai</span>}
      </p>
      <Bar value={today / goal} className="marker" label="Target XP hari ini" />
      <ul className="week">
        {days.map((d) => (
          <li key={d.k} className={d.k === todayKey() ? 'today' : ''}>
            <span>{d.label}</span>
            <span className={`dot ${d.on ? 'on' : ''}`} role="img" aria-label={d.on ? 'belajar' : 'belum belajar'} />
          </li>
        ))}
      </ul>
      <p className="streak">{st.current ? `Streak ${st.current} hari` : 'Belajar hari ini untuk memulai streak'}</p>
    </section>
  );
}

function NeedsWork() {
  const s = useAppState();
  const weak = weakestSkill(s);
  const items = [
    ...(weak ? [{ label: SKILL_LABEL[weak], href: SKILL_HREF[weak] }] : []),
    ...(s.mistakes.length ? [{ label: `${s.mistakes.length} soal yang pernah salah`, href: '/practice/mistakes' }] : []),
  ];
  if (!items.length) return null;
  return (
    <div className="side-block">
      <h2 className="side-title">Perlu dilatih</h2>
      <ul className="link-list">
        {items.map((it) => (
          <li key={it.href}>
            <a href={`#${it.href}`}>
              <span className="grow">{it.label}</span>
              <Icon name="right" size={18} />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function WordOfTheDay() {
  const s = useAppState();
  const lessons = useLessons();
  const word = useMemo(() => {
    const all = lessons.flatMap((l) => l.vocab.map((v) => ({ ...v, level: l.level })));
    const pool = all.filter((v) => !s.level || v.level === s.level);
    const list = pool.length ? pool : all;
    if (!list.length) return null;
    let h = 0;
    for (const ch of todayKey()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return list[h % list.length];
  }, [lessons, s.level]);
  if (!word) return null;
  return (
    <section className="wotd" aria-label="Kata hari ini">
      <p className="muted">Kata hari ini</p>
      <div className="wotd-word">
        <mark>{word.word}</mark>
        <SpeakButton text={word.word} />
      </div>
      <p className="muted">{word.meaning}</p>
      <p className="wotd-ex">
        <span>
          <Marked text={word.example} word={word.word} />
        </span>
        <SpeakButton text={word.example} />
      </p>
    </section>
  );
}
