import { useState } from 'react';
import { useLessons } from '../content';
import { Art, lessonArt, Stars } from '../components/Art';
import { Icon } from '../components/Icon';
import { Bar } from '../components/ui';
import { lessonStars } from '../lib/badges';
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

  const list = lessons.filter((l) => l.level === level);
  const lp = levelProgress(s, lessons, level);
  const idx = LEVELS.indexOf(level);
  const next = latestSession(lessons)?.lesson ?? recommendedLessons(s, lessons, 1)[0];
  const suggested = list.find((l) => l.id === next?.id) ?? list.find((l) => !s.lessons[l.id]);
  const upper = LEVELS[idx + 1];

  return (
    <div className="page">
      <header className="page-head">
        <h1>Belajar</h1>
      </header>
      <div className="levels" role="group" aria-label="Pilih level">
        {LEVELS.map((lv) => {
          const p = levelProgress(s, lessons, lv);
          return (
            <button key={lv} aria-pressed={lv === level} onClick={() => setLevel(lv)}>
              <strong>{lv}</strong>
              {s.level === lv && <span className="mine">levelmu</span>}
              <small>
                {p.done} dari {p.total}
              </small>
            </button>
          );
        })}
      </div>

      <div className="level-line">
        <p>
          <strong>{LEVEL_INFO[level].name}.</strong> <span className="muted">{LEVEL_INFO[level].desc}</span>
        </p>
        <div className="level-bar">
          <Bar value={lp.total ? lp.done / lp.total : 0} className="marker grow" label={`Lesson ${level} selesai`} />
          <span>
            {lp.done} dari {lp.total} selesai
          </span>
        </div>
      </div>
      {idx > LEVELS.indexOf(s.level ?? 'A1') + 1 && <p className="hint warn">Level ini jauh di atas levelmu sekarang, jadi mungkin terasa berat.</p>}

      {list.length ? (
        <>
          <ol className="path">
            {list.map((l) => (
              <LessonCard key={l.id} lesson={l} suggested={suggested?.id === l.id} />
            ))}
          </ol>
          <button className="sheet level-test" onClick={() => navigate('/test')}>
            <Art name="scene-level" size={150} />
            <span className="grow">
              <strong>{upper ? `Tes naik level ke ${upper}` : 'Tes level akhir'}</strong>
              <span className="muted">Ambil setelah semua lesson di atas selesai. Sekitar 10 menit.</span>
            </span>
            <Icon name="right" />
          </button>
        </>
      ) : (
        <p className="muted">Belum ada lesson di level ini.</p>
      )}
    </div>
  );
}

function LessonCard({ lesson: l, suggested }: { lesson: Lesson; suggested: boolean }) {
  const s = useAppState();
  const done = s.lessons[l.id];
  const session = getSession(l);
  return (
    <li className={`lesson-card ${done ? 'done' : ''} ${suggested ? 'now' : ''}`}>
      <button className="sheet" onClick={() => navigate(`/lesson/${l.id}`)}>
        <span className="lesson-art">
          <Art name={lessonArt(l)} />
        </span>
        <span className="lesson-text">
          <strong>
            {l.order}. {l.title}
          </strong>
          <span className="muted">{l.titleId}</span>
          <span className="lesson-foot">
            {suggested || session ? (
              <span className={`btn ${suggested ? 'primary' : 'ghost'}`}>{session ? `Lanjut dari ${PHASE_LABEL[session.phase]}` : done ? 'Ulangi' : 'Mulai'}</span>
            ) : done ? (
              <>
                <Stars n={lessonStars(done)} />
                <small className="muted">{done.pre !== undefined && done.post !== undefined ? `${done.pre}% ke ${done.post}%` : `${done.post ?? done.bestScore}%`}</small>
              </>
            ) : (
              <small className="muted">
                {l.vocab.length} kata, {l.exercises.length} soal
              </small>
            )}
          </span>
        </span>
      </button>
    </li>
  );
}
