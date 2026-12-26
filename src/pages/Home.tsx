import { useMemo } from 'react';
import { useLessons } from '../content';
import { Art, Mascot, type Phrase } from '../components/Art';
import type { ArtName } from '../components/artwork';
import { Icon } from '../components/Icon';
import { Bar, Marked, SpeakButton } from '../components/ui';
import { badges } from '../lib/badges';
import { gameOfTheDay, recordText } from '../lib/games';
import { navigate } from '../lib/nav';
import { SKILL_LABEL } from '../lib/placement';
import { dailyPlan, type PlanStep } from '../lib/plan';
import { greeting, levelProgress, readyToLevelUp, recommendedLessons, weakestSkill } from '../lib/recommend';
import { lessonPhases, PHASE_LABEL } from '../lib/session';
import { dailyGoalXp, streak, update, useAppState, type PlanStepId, type Skill } from '../lib/store';
import { useSyncStatus } from '../lib/sync';
import { daysBetween, todayKey } from '../lib/text';

const SKILL_HREF: Record<Skill, string> = {
  listening: '/practice/listening',
  vocab: '/practice/cards',
  grammar: '/learn',
  reading: '/learn',
};
const SKILL_ART: Record<Skill, ArtName> = {
  listening: 'skill-listening',
  vocab: 'skill-cards',
  grammar: 'b2-02',
  reading: 'badge-books',
};
const STEP_ART: Record<PlanStepId, ArtName> = {
  review: 'skill-cards',
  lesson: 'badge-books',
  speaking: 'skill-speaking',
  listening: 'skill-listening',
};

export function Home() {
  const s = useAppState();
  const lessons = useLessons();
  const plan = dailyPlan(s, lessons);
  const todo = plan.filter((p) => !p.done);
  const game = gameOfTheDay();

  return (
    <div className="page home">
      <Notice />
      {todo[0] ? <Hero step={todo[0]} left={todo.length} total={plan.length} minutes={todo.reduce((a, p) => a + p.minutes, 0)} /> : <AllDone />}
      <Goal />
      <section className="tiles" aria-label="Sisa rencana hari ini">
        {[...todo.slice(1), ...plan.filter((p) => p.done)].map((p) => (
          <StepTile key={p.id} step={p} />
        ))}
        <button className="sheet tile-link play" onClick={() => navigate(`/practice/${game.id}`)}>
          <span className="tile-art">
            <Art name={`game-${game.id}`} size={52} />
          </span>
          <span className="grow">
            <strong>Main: {game.title}</strong>
            <span className="muted">{recordText(game.id, s.records?.[game.id])}</span>
          </span>
        </button>
      </section>
      <WordOfTheDay />
      <NeedsWork />
      <NextBadge />
    </div>
  );
}

const DAILY: Phrase[] = [
  ['Ready? Let’s go!', 'Siap? Ayo mulai!'],
  ['You’ve got this!', 'Kamu pasti bisa!'],
  ['Small steps, every day.', 'Langkah kecil, setiap hari.'],
  ['Let’s give it a go!', 'Yuk, kita coba!'],
  ['Practice makes perfect.', 'Makin sering latihan, makin mahir.'],
];

function useHello(resuming: boolean): Phrase {
  const s = useAppState();
  if (resuming) return ['Let’s pick up where we left off.', 'Ayo lanjut dari yang terakhir.'];
  const last = Object.keys(s.daily).sort().pop();
  if (last && daysBetween(last, todayKey()) > 2) return ['Long time no see!', 'Lama tak jumpa!'];
  return DAILY[new Date().getDate() % DAILY.length];
}

function Hello() {
  const s = useAppState();
  return (
    <h1 className="hello">
      {greeting()}, {s.profile.name || 'friend'}
    </h1>
  );
}

/** The one thing to do now. */
function Hero({ step, left, total, minutes }: { step: PlanStep; left: number; total: number; minutes: number }) {
  const s = useAppState();
  const lessons = useLessons();
  const { lesson, session } = step;
  const phrase = useHello(!!session);
  const phases = lesson ? lessonPhases(lesson) : [];
  const at = session ? phases.indexOf(session.phase) : 0;
  const inLevel = lesson ? levelProgress(s, lessons, lesson.level).total : 0;
  return (
    <section className="sheet hero" aria-label="Langkah berikutnya">
      <div className="hero-text">
        <div>
          <Hello />
          <p className="muted">
            {left} langkah {left < total ? 'lagi' : 'hari ini'}, sekitar {minutes} menit.
          </p>
        </div>
        <div>
          {lesson && (
            <p className="tag">
              Lesson {lesson.level}, {lesson.order} dari {inLevel}
            </p>
          )}
          <h2>{step.title}</h2>
          <p className="muted big-text">{step.desc}</p>
        </div>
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
          {session ? 'Lanjutkan' : 'Mulai'} <Icon name="right" size={18} />
        </button>
      </div>
      <Mascot pose="wave" phrase={phrase} size={190} />
    </section>
  );
}

function AllDone() {
  const s = useAppState();
  const lessons = useLessons();
  const extra = recommendedLessons(s, lessons, 1)[0];
  return (
    <section className="sheet hero" aria-label="Rencana hari ini selesai">
      <div className="hero-text">
        <Hello />
        <div>
          <h2>Rencana hari ini selesai</h2>
          <p className="muted big-text">Sampai besok! Istirahat juga bagian dari belajar.</p>
        </div>
        {extra && (
          <button className="btn ghost big" onClick={() => navigate(`/lesson/${extra.id}`)}>
            Masih semangat? Mulai “{extra.title}”
          </button>
        )}
      </div>
      <Art name="scene-done" className="scene" />
    </section>
  );
}

function StepTile({ step }: { step: PlanStep }) {
  const body = (
    <>
      <span className="tile-art">
        <Art name={STEP_ART[step.id]} size={52} />
      </span>
      <span className="grow">
        <strong>{step.lesson ? `Lesson: ${step.title}` : step.title}</strong>
        <span className="muted">{step.done ? 'Selesai hari ini' : `${step.minutes} menit`}</span>
      </span>
    </>
  );
  if (!step.done) {
    return (
      <button className="sheet tile-link" onClick={() => navigate(step.href)}>
        {body}
      </button>
    );
  }
  return (
    <div className="sheet tile-link done">
      {body}
      <span className="tick on">
        <Icon name="check" size={14} />
      </span>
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
      <p className="goal-head">
        <span>{today >= goal ? 'Target tercapai' : 'Target hari ini'}</span>
        <strong>
          {today} dari {goal} XP
        </strong>
      </p>
      <Bar value={today / goal} className="marker" label="Target XP hari ini" />
      <ul className="week">
        {days.map((d) => (
          <li key={d.k} className={d.k === todayKey() ? 'today' : ''}>
            <span className={`dot ${d.on ? 'on' : ''}`} role="img" aria-label={d.on ? 'belajar' : 'belum belajar'}>
              {d.on && <Icon name="check" size={16} />}
            </span>
            <span>{d.label}</span>
          </li>
        ))}
      </ul>
      <div className={`streak ${st.current ? '' : 'cold'}`}>
        <Art name="streak" size={52} />
        <div>
          <strong>{st.current ? `Streak ${st.current} hari` : 'Belum ada streak'}</strong>
          <p className="muted">{!st.current ? 'Belajar hari ini untuk memulainya.' : today ? 'Hari ini sudah aman.' : 'Belajar hari ini supaya tidak putus.'}</p>
        </div>
      </div>
      {s.profile.reason && <p className="reason">Alasanmu belajar: {s.profile.reason}</p>}
    </section>
  );
}

function NeedsWork() {
  const s = useAppState();
  const weak = weakestSkill(s);
  const items = [
    ...(weak ? [{ label: SKILL_LABEL[weak], href: SKILL_HREF[weak], art: SKILL_ART[weak] }] : []),
    ...(s.mistakes.length ? [{ label: `${s.mistakes.length} soal yang pernah salah`, href: '/practice/mistakes', art: 'skill-mistakes' as ArtName }] : []),
  ];
  if (!items.length) return null;
  return (
    <section className="sheet pad needs">
      <h2 className="side-title">Perlu dilatih</h2>
      <ul className="link-list">
        {items.map((it) => (
          <li key={it.href}>
            <a href={`#${it.href}`}>
              <Art name={it.art} size={40} />
              <span className="grow">{it.label}</span>
              <Icon name="right" size={18} />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The unearned badge that is closest to being finished. */
function NextBadge() {
  const s = useAppState();
  const lessons = useLessons();
  const next = badges(s, lessons)
    .filter((b) => b.now < b.goal)
    .sort((a, b) => b.now / b.goal - a.now / a.goal)[0];
  if (!next) return null;
  return (
    <a className="sheet pad next-badge" href="#/progress">
      <h2 className="side-title">Badge berikutnya</h2>
      <Art name={next.art} size={64} />
      <span>
        <strong>{next.title}</strong>
        <span className="muted">{next.desc}</span>
      </span>
      <Bar value={next.now / next.goal} className="marker" label={next.title} />
      <span className="muted">
        {next.now.toLocaleString('id-ID')} dari {next.goal.toLocaleString('id-ID')}
      </span>
    </a>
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
    <section className="sheet pad wotd" aria-label="Kata hari ini">
      <h2 className="side-title">Kata hari ini</h2>
      <div className="wotd-word">
        <mark>{word.word}</mark>
        <SpeakButton text={word.word} />
        {word.emoji && (
          <span className="wotd-pic" aria-hidden>
            {word.emoji}
          </span>
        )}
      </div>
      <p className="big-text">{word.meaning}</p>
      <p className="wotd-ex">
        <span>
          <Marked text={word.example} word={word.word} />
        </span>
        <SpeakButton text={word.example} />
      </p>
    </section>
  );
}
