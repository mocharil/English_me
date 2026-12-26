import { useState } from 'react';
import { useLessons } from '../content';
import { Icon } from '../components/Icon';
import { Bar } from '../components/ui';
import { navigate } from '../lib/nav';
import { LEVEL_INFO } from '../lib/placement';
import { levelProgress, recommendedLessons } from '../lib/recommend';
import { getSession, latestSession, PHASE_LABEL } from '../lib/session';
import { useAppState } from '../lib/store';
import { LEVELS, type Lesson, type Level } from '../types';

export function Learn() {
  const s = useAppState();
  const lessons = useLessons();
  const [level, setLevel] = useState<Level>(s.level ?? 'A1');
  const [opened, setOpened] = useState<string | null>(null); // null = follow the suggestion, '' = all closed

  const list = lessons.filter((l) => l.level === level);
  const lp = levelProgress(s, lessons, level);
  const idx = LEVELS.indexOf(level);
  const next = latestSession(lessons)?.lesson ?? recommendedLessons(s, lessons, 1)[0];
  const suggested = list.find((l) => l.id === next?.id) ?? list.find((l) => !s.lessons[l.id]);
  const open = opened ?? suggested?.id;
  const upper = LEVELS[idx + 1];

  return (
    <div className="page narrow">
      <header className="page-head">
        <h1>Belajar</h1>
      </header>
      <div className="levels" role="group" aria-label="Pilih level">
        {LEVELS.map((lv) => {
          const p = levelProgress(s, lessons, lv);
          return (
            <button
              key={lv}
              aria-pressed={lv === level}
              onClick={() => {
                setLevel(lv);
                setOpened(null);
              }}
            >
              <strong>{lv}</strong>
              <small>{s.level === lv ? 'levelmu' : `${p.done} dari ${p.total}`}</small>
            </button>
          );
        })}
      </div>

      <p>
        <strong>{LEVEL_INFO[level].name}.</strong> <span className="muted">{LEVEL_INFO[level].desc}</span>
      </p>
      <div className="level-bar">
        <Bar value={lp.total ? lp.done / lp.total : 0} className="marker grow" label={`Lesson ${level} selesai`} />
        <span className="muted">
          {lp.done} dari {lp.total} selesai
        </span>
      </div>
      {idx > LEVELS.indexOf(s.level ?? 'A1') + 1 && <p className="hint warn">Level ini jauh di atas levelmu sekarang, jadi mungkin terasa berat.</p>}

      <ol className="course">
        {list.map((l) => (
          <LessonItem key={l.id} lesson={l} open={open === l.id} suggested={next?.id === l.id} onToggle={() => setOpened(open === l.id ? '' : l.id)} />
        ))}
        {list.length > 0 && (
          <li className="course-item">
            <span className="marker-dot">
              <Icon name="flag" size={16} />
            </span>
            <button className="course-head" onClick={() => navigate('/test')}>
              <span className="grow">
                <strong>{upper ? `Tes naik level ke ${upper}` : 'Tes level akhir'}</strong>
                <span className="muted">Ambil setelah lesson di atas selesai</span>
              </span>
              <Icon name="right" size={18} />
            </button>
          </li>
        )}
      </ol>
      {!list.length && <p className="muted">Belum ada lesson di level ini.</p>}
    </div>
  );
}

function LessonItem({ lesson: l, open, suggested, onToggle }: { lesson: Lesson; open: boolean; suggested: boolean; onToggle: () => void }) {
  const s = useAppState();
  const done = s.lessons[l.id];
  const session = getSession(l);
  const match = l.tags.some((t) => s.profile.goals.includes(t));
  const id = `lesson-${l.id}`;
  let state = '';
  if (session) state = 'Belum selesai';
  else if (done) state = done.pre !== undefined && done.post !== undefined ? `${done.pre}% ke ${done.post}%` : `${done.post ?? done.bestScore}%`;

  return (
    <li className={`course-item ${done ? 'done' : ''} ${open ? 'open' : ''}`}>
      <span className="marker-dot">{done ? <Icon name="check" size={16} /> : l.order}</span>
      <button className="course-head" aria-expanded={open} aria-controls={id} onClick={onToggle}>
        <span className="grow">
          <strong>{l.title}</strong>
          <span className="muted">{l.titleId}</span>
        </span>
        {state && <span className="muted course-state">{state}</span>}
        <Icon name="down" size={18} />
      </button>
      {open && (
        <div className="course-body" id={id}>
          <p>{l.intro}</p>
          <ul className="facts">
            <li>Grammar: {l.grammar.title}</li>
            <li>
              {l.vocab.length} kata, {l.exercises.length} soal latihan
            </li>
            {suggested && !session && match && <li>Disarankan karena cocok dengan tujuanmu</li>}
          </ul>
          <button className="btn primary" onClick={() => navigate(`/lesson/${l.id}`)}>
            {session ? `Lanjut dari ${PHASE_LABEL[session.phase]}` : done ? 'Ulangi lesson' : 'Mulai'}
          </button>
        </div>
      )}
    </li>
  );
}
