import { useEffect, useMemo, useRef, useState } from 'react';
import { findLesson, getLessons, useLessons } from '../content';
import { Art, ComboPill, lessonArt, Mascot, Stars, useReaction } from '../components/Art';
import { NewBadges } from '../components/BadgeCard';
import { ExerciseView, type ExerciseResult } from '../components/ExerciseView';
import { FeedbackBar, Options } from '../components/FeedbackBar';
import { Icon } from '../components/Icon';
import { Split } from '../components/Split';
import { VisualBlock } from '../components/Visuals';
import { Confetti, Kbd, Marked, say, SpeakButton } from '../components/ui';
import { lessonStars, newBadges, type Badge } from '../lib/badges';
import { useHotkeys } from '../lib/keys';
import { navigate } from '../lib/nav';
import { clearSession, getSession, lessonPhases, PHASE_LABEL, saveSession, type Phase } from '../lib/session';
import { sfx } from '../lib/sfx';
import { stopSpeaking } from '../lib/speech';
import { newCard } from '../lib/srs';
import { addXp, clearMistake, getState, logActivity, markDone, recordMistake, update } from '../lib/store';
import { miniMarkdown, promptHtml } from '../lib/text';
import type { Lesson, QuizItem } from '../types';

interface LessonResult {
  practice: number;
  pre: number | null;
  post: number | null;
  xp: number;
  newWords: number;
  badges: Badge[];
}

export function LessonPlayer({ id }: { id: string }) {
  useLessons(); // re-render if online lessons arrive
  const lesson = findLesson(id);
  if (!lesson) {
    return (
      <div className="page">
        <p>Lesson tidak ditemukan.</p>
        <button className="btn primary" onClick={() => navigate('/learn')}>
          Kembali ke daftar lesson
        </button>
      </div>
    );
  }
  return <Player key={lesson.id} lesson={lesson} />;
}

/** Study material can be reopened during the lesson; tests cannot. */
const REVISITABLE: Phase[] = ['vocab', 'grammar', 'dialogue', 'practice'];

function Player({ lesson }: { lesson: Lesson }) {
  const hasQuiz = !!lesson.quiz?.length;
  const phases = useMemo(() => lessonPhases(lesson), [lesson]);
  const [saved] = useState(() => getSession(lesson));

  const [phase, setPhase] = useState<Phase>(saved?.phase ?? phases[0]);
  const [reached, setReached] = useState(saved?.reached ?? 0);
  const [queue, setQueue] = useState(() => saved?.queue ?? lesson.exercises.map((_, i) => ({ i, retry: false })));
  const [pos, setPos] = useState(saved?.pos ?? 0);
  const [firstTry, setFirstTry] = useState(saved?.firstTry ?? 0);
  const [practiceScore, setPracticeScore] = useState<number | null>(saved?.practiceScore ?? null);
  const [preScore, setPreScore] = useState<number | null>(saved?.preScore ?? null);
  const [result, setResult] = useState<LessonResult | null>(null);
  const [combo, setCombo] = useState(0);
  const onAnswer = (ok: boolean) => setCombo((c) => (ok ? c + 1 : 0));

  const idx = phase === 'done' ? phases.length : phases.indexOf(phase);

  // Remember the spot after every step, so closing the lesson never loses work.
  useEffect(() => {
    if (phase === 'done' || reached === 0) return;
    saveSession(lesson.id, {
      phase,
      reached,
      queue,
      pos,
      firstTry,
      preScore,
      practiceScore,
      exerciseCount: lesson.exercises.length,
      savedAt: Date.now(),
    });
  }, [lesson, phase, reached, queue, pos, firstTry, preScore, practiceScore]);

  useEffect(() => stopSpeaking, []);

  function open(p: Phase) {
    stopSpeaking();
    window.scrollTo(0, 0);
    setPhase(p);
    setReached((r) => Math.max(r, phases.indexOf(p)));
  }

  function goNext() {
    const next = phases[phases.indexOf(phase) + 1];
    if (next) open(next);
  }

  function onExercise(r: ExerciseResult) {
    const item = queue[pos];
    const ex = lesson.exercises[item.i];
    let q = queue;
    let ft = firstTry;
    if (!item.retry) {
      if (r.ok) ft = firstTry + 1;
      else {
        recordMistake(lesson.id, ex, r.given);
        q = [...queue, { i: item.i, retry: true }]; // try once more at the end
        setQueue(q);
      }
      setFirstTry(ft);
    } else if (r.ok) {
      clearMistake(ex);
    }
    if (pos + 1 < q.length) return setPos(pos + 1);
    const score = Math.round((ft / lesson.exercises.length) * 100);
    setPracticeScore(score);
    if (hasQuiz) goNext();
    else finish(score, null);
  }

  function finish(practice: number, post: number | null) {
    const start = getState();
    const before = start.lessons[lesson.id];
    // 10 XP per exercise right first time + completion bonus + post-test bonus (max 20).
    const firstTryCorrect = Math.round((practice / 100) * lesson.exercises.length);
    const xp = firstTryCorrect * 10 + (before ? 5 : 20) + (post !== null ? Math.round(post / 5) : 0);
    // A skipped pre-test is reported as -1: it must not become the baseline.
    const pre = preScore !== null && preScore >= 0 ? preScore : null;
    let newWords = 0;
    update((st) => {
      const cards = { ...st.cards };
      lesson.vocab.forEach((v) => {
        const c = newCard(lesson.id, v);
        if (!cards[c.id]) {
          cards[c.id] = c;
          newWords++;
        }
      });
      return {
        ...st,
        cards,
        lessons: {
          ...st.lessons,
          [lesson.id]: {
            completedAt: before?.completedAt ?? Date.now(),
            bestScore: Math.max(before?.bestScore ?? 0, practice),
            attempts: (before?.attempts ?? 0) + 1,
            pre: before?.pre ?? pre ?? undefined,
            post: post === null ? before?.post : Math.max(before?.post ?? 0, post),
          },
        },
      };
    });
    addXp(xp);
    markDone('lesson', lesson.id);
    logActivity('lesson', lesson.id, practice, { pre, post, xp, level: lesson.level });
    clearSession(lesson.id);
    sfx.finish();
    setResult({ practice, pre: pre ?? before?.pre ?? null, post, xp, newWords, badges: newBadges(start, getState(), getLessons()) });
    window.scrollTo(0, 0);
    setPhase('done');
  }

  const item = queue[pos];
  const inTest = phase === 'pre' || phase === 'post';

  return (
    <div className="focus">
      <header className="focus-bar">
        <button
          className="icon-btn"
          aria-label="Tutup lesson, progres tersimpan"
          title="Tutup, progres tersimpan"
          onClick={() => navigate(phase === 'done' ? '/home' : '/learn')}
        >
          <Icon name="close" size={22} />
        </button>
        <ol className="steps" aria-label="Bagian lesson">
          {phases.map((p, i) => {
            const canOpen = !inTest && phase !== 'done' && i <= reached && i !== idx && REVISITABLE.includes(p);
            return (
              <li key={p} className={i === idx ? 'now' : i <= reached || phase === 'done' ? 'past' : ''} aria-current={i === idx ? 'step' : undefined}>
                <button disabled={!canOpen} onClick={() => open(p)}>
                  {PHASE_LABEL[p]}
                </button>
              </li>
            );
          })}
        </ol>
        <span className="focus-side">
          {(phase === 'practice' || phase === 'post') && combo > 1 ? <ComboPill combo={combo} /> : <span className="focus-count">{lesson.level}</span>}
        </span>
      </header>

      {phase === 'pre' && lesson.quiz && (
        <Quiz
          key="pre"
          mode="pre"
          lesson={lesson}
          items={lesson.quiz}
          skippable={!!getState().lessons[lesson.id]}
          onDone={(score) => {
            setPreScore(score);
            if (score >= 0) logActivity('pretest', lesson.id, score, { level: lesson.level });
            goNext();
          }}
        />
      )}
      {phase === 'vocab' && <Vocab lesson={lesson} onNext={goNext} />}
      {phase === 'grammar' && <Grammar lesson={lesson} onNext={goNext} hasDialogue={phases.includes('dialogue')} />}
      {phase === 'dialogue' && lesson.dialogue && <Dialogue lesson={lesson} onNext={goNext} />}
      {phase === 'practice' && item && (
        <div className="focus-body">
          <ExerciseView
            key={pos}
            exercise={lesson.exercises[item.i]}
            count={item.retry ? 'Ulangi yang tadi salah' : `Soal ${pos + 1} dari ${lesson.exercises.length}`}
            combo={combo}
            onAnswer={onAnswer}
            onDone={onExercise}
          />
        </div>
      )}
      {phase === 'post' && lesson.quiz && (
        <Quiz
          key="post"
          mode="post"
          combo={combo}
          onAnswer={onAnswer}
          lesson={lesson}
          items={lesson.quiz}
          onDone={(score) => {
            logActivity('posttest', lesson.id, score, { pre: preScore, level: lesson.level });
            finish(practiceScore ?? 0, score);
          }}
        />
      )}
      {phase === 'done' && result && <Result lesson={lesson} r={result} />}
    </div>
  );
}

/** Main action of a study page, always visible at the bottom of the screen. */
function NextBar({ label, onNext }: { label: string; onNext: () => void }) {
  return (
    <div className="next-bar">
      <button className="btn primary big" onClick={onNext}>
        {label}
      </button>
    </div>
  );
}

// ---------------- Pre-test / Post-test ----------------
function Quiz({
  mode,
  lesson,
  items,
  skippable,
  combo = 0,
  onAnswer,
  onDone,
}: {
  mode: 'pre' | 'post';
  lesson: Lesson;
  items: QuizItem[];
  skippable?: boolean;
  combo?: number;
  onAnswer?: (ok: boolean) => void;
  onDone: (score: number) => void;
}) {
  const [started, setStarted] = useState(false);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [correct, setCorrect] = useState(0);
  const q = items[i];
  const isPre = mode === 'pre';
  const reveal = picked !== null && !isPre;
  const ok = picked === q.answer;
  const reaction = useReaction(reveal ? ok : null, combo);

  if (!started) {
    return (
      <div className="focus-body">
        <Split
          className="cover"
          ask={
            isPre ? (
              <div className="art-panel">
                <Art name={lessonArt(lesson)} />
              </div>
            ) : (
              <Mascot pose="wave" phrase={['Show me what you’ve got!', 'Tunjukkan kemampuanmu!']} size={210} />
            )
          }
        >
          <h1>{isPre ? lesson.title : 'Post-test'}</h1>
          {isPre && <p className="muted big-text">{lesson.titleId}</p>}
          {isPre && <p>{lesson.intro}</p>}
          {isPre && (
            <ul className="facts">
              <li>Grammar: {lesson.grammar.title}</li>
              <li>
                {lesson.vocab.length} kata, {lesson.exercises.length} soal latihan
              </li>
            </ul>
          )}
          <p>
            {isPre
              ? `Mulai dengan ${items.length} soal singkat untuk tahu titik awalmu. Salah itu wajar, materinya memang belum kamu pelajari.`
              : 'Soalnya sama seperti pre-test. Lihat seberapa jauh kamu berkembang.'}
          </p>
          <div className="row wrap">
            <button className="btn primary big" autoFocus onClick={() => setStarted(true)}>
              Mulai {isPre ? 'pre-test' : 'post-test'}
            </button>
            {isPre && skippable && (
              <button className="btn ghost big" onClick={() => onDone(-1)}>
                Lewati, sudah pernah
              </button>
            )}
          </div>
        </Split>
      </div>
    );
  }

  function choose(k: number) {
    if (picked !== null) return;
    setPicked(k);
    const ok = k === q.answer;
    if (ok) setCorrect((c) => c + 1);
    if (isPre) return;
    if (ok) sfx.correct(combo + 1);
    else sfx.wrong();
    onAnswer?.(ok);
  }

  function next() {
    if (i + 1 < items.length) {
      setI(i + 1);
      setPicked(null);
    } else onDone(Math.round((correct / items.length) * 100));
  }

  const nextLabel = i + 1 < items.length ? 'Lanjut' : isPre ? 'Mulai belajar' : 'Lihat hasil';
  return (
    <div className="focus-body">
      <Split
        ask={
          <>
            <p className="ex-type">
              Soal {i + 1} dari {items.length}, pilih jawaban yang benar
            </p>
            <div className="prompt" dangerouslySetInnerHTML={{ __html: promptHtml(q.prompt, reveal ? q.options[q.answer] : undefined) }} />
            <Mascot pose={reaction.pose} phrase={reaction.phrase} size={150} />
          </>
        }
      >
        <Options
          options={q.options}
          picked={picked}
          answer={q.answer}
          reveal={reveal}
          locked={picked !== null}
          unsure={isPre ? 'Belum tahu' : undefined}
          onPick={choose}
        />
      </Split>
      {picked !== null &&
        (reveal ? (
          <FeedbackBar
            tone={ok ? 'ok' : 'bad'}
            title={ok ? 'Benar' : 'Belum tepat'}
            answer={ok ? undefined : q.options[q.answer]}
            explanation={q.explanation}
            pose={reaction.pose}
            next={nextLabel}
            onNext={next}
          />
        ) : (
          <FeedbackBar tone="neutral" title="Jawaban tersimpan" note="Pembahasannya ada setelah kamu belajar." next={nextLabel} onNext={next} />
        ))}
    </div>
  );
}

// ---------------- Result ----------------
function Result({ lesson, r }: { lesson: Lesson; r: LessonResult }) {
  const hasCompare = r.pre !== null && r.post !== null;
  const gain = hasCompare ? r.post! - r.pre! : 0;
  const main = r.post ?? r.practice;
  return (
    <div className="focus-body">
      <Confetti />
      <Split
        className="cover done-page"
        ask={
          <>
            <Art name="scene-trophy" className="scene" />
            <Stars n={lessonStars({ bestScore: r.practice, post: r.post ?? undefined })} size={52} />
          </>
        }
      >
        <h1>
          <mark>{main >= 80 ? 'Luar biasa' : main >= 50 ? 'Kerja bagus' : 'Terus berlatih'}</mark>
        </h1>
        <p className="big-text">Lesson “{lesson.title}” selesai.</p>

        {hasCompare && (
          <section className="sheet growth" aria-label="Perkembanganmu">
            <Growth label="Sebelum" value={r.pre!} kind="pre" />
            <Growth label="Sesudah" value={r.post!} kind="post" />
            <p className="muted">
              {gain > 0
                ? `Naik ${gain} poin setelah belajar.`
                : gain === 0 && r.post === 100
                  ? 'Sempurna sejak awal.'
                  : 'Coba ulangi lesson ini besok, biasanya hasilnya naik.'}
            </p>
          </section>
        )}

        <ul className="earned">
          <li>
            <Art name="star" size={40} />
            <span>
              <strong>+{r.xp} XP</strong>
              <small>dari lesson ini</small>
            </span>
          </li>
          <li>
            <Art name="target" size={40} />
            <span>
              <strong>{r.practice}%</strong>
              <small>benar di percobaan pertama</small>
            </span>
          </li>
          {r.newWords > 0 && (
            <li>
              <Art name="skill-cards" size={40} />
              <span>
                <strong>{r.newWords} kata baru</strong>
                <small>masuk ke kartu kata</small>
              </span>
            </li>
          )}
        </ul>
        <NewBadges list={r.badges} />
        <div className="row wrap">
          <button className="btn primary big" autoFocus onClick={() => navigate('/home')}>
            Kembali ke rencana hari ini
          </button>
          {r.newWords > 0 && (
            <button className="btn ghost big" onClick={() => navigate('/practice/match')}>
              Main dengan kata barunya
            </button>
          )}
        </div>
      </Split>
    </div>
  );
}

function Growth({ label, value, kind }: { label: string; value: number; kind: 'pre' | 'post' }) {
  return (
    <div className="growth-row">
      <span>{label}</span>
      <div className="growth-track">
        <div className={`growth-fill ${kind}`} style={{ width: `${Math.max(value, 2)}%` }} />
      </div>
      <strong>{value}%</strong>
    </div>
  );
}

// ---------------- Study phases ----------------
function Vocab({ lesson, onNext }: { lesson: Lesson; onNext: () => void }) {
  const [flipped, setFlipped] = useState<Set<number>>(new Set());
  function toggle(i: number) {
    const n = new Set(flipped);
    if (n.has(i)) n.delete(i);
    else {
      n.add(i);
      void say(lesson.vocab[i].word);
    }
    setFlipped(n);
  }
  const keys: Record<string, () => void> = {};
  lesson.vocab.slice(0, 9).forEach((_, i) => {
    keys[String(i + 1)] = () => toggle(i);
  });
  useHotkeys(keys);

  return (
    <div className="focus-body wide">
      <header className="study-head">
        <span className="tile-art">
          <Art name={lessonArt(lesson)} size={64} />
        </span>
        <div>
          <h1>Kosakata baru</h1>
          <p className="muted">
            Tebak artinya dulu, lalu buka kartunya. {flipped.size} dari {lesson.vocab.length} terbuka.
          </p>
        </div>
      </header>
      {!lesson.quiz?.length && <p>{lesson.intro}</p>}
      <div className="vocab-grid">
        {lesson.vocab.map((v, i) => {
          const on = flipped.has(i);
          return (
            <div key={v.word} className={`vcard sheet ${on ? 'on' : ''}`}>
              <button className="vcard-main" aria-expanded={on} onClick={() => toggle(i)}>
                {v.emoji && (
                  <span className="vcard-pic" aria-hidden>
                    {v.emoji}
                  </span>
                )}
                <span className="vcard-word">{on ? <mark>{v.word}</mark> : v.word}</span>
                {on ? (
                  <>
                    <span className="vcard-meaning">{v.meaning}</span>
                    <span className="vcard-ex">
                      <Marked text={v.example} word={v.word} />
                    </span>
                  </>
                ) : (
                  <span className="muted">
                    {i < 9 && <Kbd>{i + 1}</Kbd>} Lihat arti
                  </span>
                )}
              </button>
              <SpeakButton text={on ? v.example : v.word} />
            </div>
          );
        })}
      </div>
      <NextBar label="Lanjut ke grammar" onNext={onNext} />
    </div>
  );
}

function Grammar({ lesson, onNext, hasDialogue }: { lesson: Lesson; onNext: () => void; hasDialogue: boolean }) {
  const g = lesson.grammar;
  return (
    <div className="focus-body wide">
      <h1>{g.title}</h1>
      {g.summary && <div className="summary" dangerouslySetInnerHTML={{ __html: miniMarkdown(g.summary) }} />}

      <div className="study-cols">
        {!!g.visuals?.length && <div className="study-col">{g.visuals.map((v, i) => <VisualBlock key={i} v={v} />)}</div>}

        <div className="study-col">
          <div className="explain">
            {g.explanation.split(/\n{2,}/).map((c, i) => (
              <div key={i} dangerouslySetInnerHTML={{ __html: miniMarkdown(c) }} />
            ))}
          </div>

          <h2 className="block-title">Contoh</h2>
          <ul className="sheet examples">
            {g.examples.map((e, i) => (
              <li key={i}>
                <SpeakButton text={e.en} />
                <div>
                  <strong>{e.en}</strong>
                  <div className="muted">{e.id}</div>
                </div>
              </li>
            ))}
          </ul>

          {g.tip && (
            <div className="callout">
              <h2 className="block-title">Sering salah</h2>
              <div dangerouslySetInnerHTML={{ __html: miniMarkdown(g.tip) }} />
            </div>
          )}
          {g.mnemonic && (
            <div className="callout">
              <h2 className="block-title">Cara gampang ingat</h2>
              <div dangerouslySetInnerHTML={{ __html: miniMarkdown(g.mnemonic) }} />
            </div>
          )}
        </div>
      </div>
      <NextBar label={hasDialogue ? 'Lanjut ke percakapan' : 'Mulai latihan'} onNext={onNext} />
    </div>
  );
}

function Dialogue({ lesson, onNext }: { lesson: Lesson; onNext: () => void }) {
  const lines = lesson.dialogue!;
  const [active, setActive] = useState<number | null>(null);
  const [hidden, setHidden] = useState(true);
  const run = useRef(0); // increases to cancel a running playback
  const speakers = useMemo(() => [...new Set(lines.map((d) => d.speaker))], [lines]);

  useEffect(
    () => () => {
      run.current++;
    },
    [],
  );

  async function playAll() {
    const id = ++run.current;
    for (let i = 0; i < lines.length; i++) {
      setActive(i);
      await say(lines[i].text);
      await new Promise((r) => setTimeout(r, 250));
      if (run.current !== id) return;
    }
    setActive(null);
  }

  function stop() {
    run.current++;
    stopSpeaking();
    setActive(null);
  }

  const playing = active !== null;
  return (
    <div className="focus-body wide">
      <Split
        className="talk"
        ask={
          <>
            <h1>Dengarkan percakapannya</h1>
            <p className="muted">Putar dulu tanpa teks. Setelah itu tampilkan teksnya dan putar lagi sambil membaca.</p>
            <div className="row wrap">
              <button className="btn ghost" onClick={playing ? stop : playAll}>
                <Icon name={playing ? 'stop' : 'play'} /> {playing ? 'Berhenti' : 'Putar semua'}
              </button>
              <button className="btn ghost" aria-pressed={!hidden} onClick={() => setHidden(!hidden)}>
                <Icon name={hidden ? 'eye' : 'eyeOff'} /> {hidden ? 'Tampilkan teks' : 'Sembunyikan teks'}
              </button>
            </div>
            <Mascot pose="listen" size={190} className={playing ? 'dancing' : ''} />
          </>
        }
      >
        <ul className="dialogue">
          {lines.map((d, i) => (
            <li key={i} className={`${speakers.indexOf(d.speaker) % 2 ? 'b' : 'a'} ${active === i ? 'active' : ''}`}>
              <div className="speaker">{d.speaker}</div>
              <div className="line">
                <span className={hidden ? 'blurred' : ''} aria-hidden={hidden}>
                  {d.text}
                </span>
                <SpeakButton text={d.text} />
              </div>
            </li>
          ))}
        </ul>
      </Split>
      <NextBar label="Mulai latihan" onNext={onNext} />
    </div>
  );
}
