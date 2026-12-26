import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Exercise } from '../types';
import { useHotkeys } from '../lib/keys';
import { sfx } from '../lib/sfx';
import { listenOnce, sttSupported } from '../lib/speech';
import { getState } from '../lib/store';
import { diffWords, judge, normalize, promptHtml, shuffle, similarity, type Verdict } from '../lib/text';
import { Mascot, useReaction } from './Art';
import { FeedbackBar, Options } from './FeedbackBar';
import { Icon } from './Icon';
import { Split } from './Split';
import { Kbd, say, SpeakButton } from './ui';

export interface ExerciseResult {
  ok: boolean;
  given: string;
}

const TYPE_LABEL: Record<Exercise['type'], string> = {
  mcq: 'pilih jawaban yang benar',
  fill: 'isi bagian yang kosong',
  order: 'susun kata menjadi kalimat',
  listen: 'dengarkan, lalu ketik',
  speak: 'ucapkan kalimat ini',
  translate: 'terjemahkan ke bahasa Inggris',
};

const TITLE: Record<Verdict | 'skipped', string> = {
  correct: 'Benar',
  almost: 'Hampir sempurna',
  skipped: 'Oke, lanjut',
  wrong: 'Belum tepat',
};

interface Feedback {
  verdict: Verdict | 'skipped';
  correctAnswer?: string;
  explanation?: string;
  note?: string;
  diff?: boolean; // mark the words that were missed
}

/** The target sentence with missed words underlined. */
function Diff({ target, given }: { target: string; given: string }) {
  return (
    <>
      {diffWords(target, given).map((w, i) => (
        <span key={i}>
          {i > 0 && ' '}
          {w.ok ? w.word : <span className="missed">{w.word}</span>}
        </span>
      ))}
    </>
  );
}

export function ExerciseView({
  exercise,
  count,
  combo = 0,
  onAnswer,
  onDone,
}: {
  exercise: Exercise;
  count?: string;
  combo?: number; // correct answers in a row, kept by the parent
  onAnswer?: (ok: boolean) => void; // as soon as the answer is known
  onDone: (r: ExerciseResult) => void; // after "Lanjut"
}) {
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const given = useRef('');

  function finish(fb: Feedback, answer: string) {
    given.current = answer;
    setFeedback(fb);
    if (fb.verdict === 'skipped') return; // not judged, so it neither builds nor breaks the combo
    const right = fb.verdict !== 'wrong';
    if (right) sfx.correct(combo + 1);
    else sfx.wrong();
    onAnswer?.(right);
  }

  const ok = feedback ? feedback.verdict !== 'wrong' : false;
  const label = TYPE_LABEL[exercise.type];
  const target = feedback?.verdict !== 'correct' ? feedback?.correctAnswer : undefined;

  const reaction = useReaction(feedback ? ok : null, feedback?.verdict === 'skipped' ? 0 : combo);
  const pose = feedback ? reaction.pose : exercise.type === 'listen' ? 'listen' : exercise.type === 'speak' ? 'wave' : 'think';

  return (
    <div className="exercise">
      <Body
        exercise={exercise}
        locked={!!feedback}
        onCheck={finish}
        head={<p className="ex-type">{count ? `${count}, ${label}` : label[0].toUpperCase() + label.slice(1)}</p>}
        foot={<Mascot pose={pose} phrase={reaction.phrase} size={150} />}
      />
      {feedback && (
        <FeedbackBar
          tone={ok ? 'ok' : 'bad'}
          title={TITLE[feedback.verdict]}
          answer={target}
          answerView={target && feedback.diff ? <Diff target={target} given={given.current} /> : undefined}
          note={feedback.note}
          explanation={feedback.explanation}
          pose={reaction.pose}
          onNext={() => onDone({ ok, given: given.current })}
        />
      )}
    </div>
  );
}

type CheckFn = (fb: Feedback, answer: string) => void;

/** `head` (type of question) and `foot` (mascot) frame the question column of every exercise. */
type Frame = { locked: boolean; onCheck: CheckFn; head: ReactNode; foot: ReactNode };

function Body({ exercise, ...frame }: { exercise: Exercise } & Frame) {
  switch (exercise.type) {
    case 'mcq':
      return <Mcq ex={exercise} {...frame} />;
    case 'fill':
      return <Fill ex={exercise} {...frame} />;
    case 'order':
      return <Order ex={exercise} {...frame} />;
    case 'listen':
      return <Listen ex={exercise} {...frame} />;
    case 'speak':
      return <Speak ex={exercise} {...frame} />;
    case 'translate':
      return <Translate ex={exercise} {...frame} />;
  }
}

type P<T extends Exercise['type']> = { ex: Extract<Exercise, { type: T }> } & Frame;

function CheckButton({ disabled }: { disabled: boolean }) {
  return (
    <button className="btn primary check-btn" disabled={disabled}>
      Cek jawaban <Kbd>Enter</Kbd>
    </button>
  );
}

function Mcq({ ex, locked, onCheck, head, foot }: P<'mcq'>) {
  const [picked, setPicked] = useState<number | null>(null);
  const right = ex.options[ex.answer];
  return (
    <Split
      ask={
        <>
          {head}
          <div className="prompt" dangerouslySetInnerHTML={{ __html: promptHtml(ex.prompt, locked ? right : undefined) }} />
          {foot}
        </>
      }
    >
      <Options
        options={ex.options}
        picked={picked}
        answer={ex.answer}
        reveal={locked}
        locked={locked}
        onPick={(i) => {
          setPicked(i);
          onCheck({ verdict: i === ex.answer ? 'correct' : 'wrong', correctAnswer: right, explanation: ex.explanation }, ex.options[i]);
        }}
      />
    </Split>
  );
}

function Fill({ ex, locked, onCheck, head, foot }: P<'fill'>) {
  const [val, setVal] = useState('');
  const [before, after] = ex.prompt.split(/_{2,}/);
  const check = () => {
    if (!val.trim()) return;
    const ok = ex.answers.some((a) => normalize(a) === normalize(val));
    onCheck({ verdict: ok ? 'correct' : 'wrong', correctAnswer: ex.answers[0], explanation: ex.explanation, note: ok ? undefined : `Jawabanmu: ${val.trim()}` }, val);
  };
  return (
    <Split
      ask={
        <>
          {head}
          {ex.hint && <p className="hint">Petunjuk: {ex.hint}</p>}
          {foot}
        </>
      }
    >
      <form
        className="sheet work-card"
        onSubmit={(e) => {
          e.preventDefault();
          check();
        }}
      >
        {locked ? (
          <div className="prompt fill-line" dangerouslySetInnerHTML={{ __html: promptHtml(ex.prompt, ex.answers[0]) }} />
        ) : (
          <div className="prompt fill-line">
            {before}
            <input
              className="blank"
              aria-label="Jawaban"
              value={val}
              autoFocus
              autoCapitalize="off"
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => setVal(e.target.value)}
              style={{ width: `${Math.max(6, val.length + 2)}ch` }}
            />
            {after}
          </div>
        )}
        {!locked && <CheckButton disabled={!val.trim()} />}
      </form>
    </Split>
  );
}

function Order({ ex, locked, onCheck, head, foot }: P<'order'>) {
  const tiles = useMemo(() => {
    let s = shuffle(ex.words.map((w, i) => ({ w, i })));
    // avoid presenting the already-solved order
    if (s.every((t, k) => t.i === k) && s.length > 1) s = [...s.slice(1), s[0]];
    return s;
  }, [ex]);
  const [chosen, setChosen] = useState<number[]>([]);
  const sentence = chosen.map((i) => tiles[i].w).join(' ');
  const full = chosen.length === tiles.length;

  function check() {
    if (!full) return;
    const correct = ex.words.join(' ');
    const ok = normalize(sentence) === normalize(correct);
    if (ok) void say(correct);
    onCheck({ verdict: ok ? 'correct' : 'wrong', correctAnswer: correct }, sentence);
  }
  // Number keys place the matching tile, Backspace takes the last one back.
  const keys: Record<string, () => void> = {
    Backspace: () => setChosen((c) => c.slice(0, -1)),
  };
  // Leave Enter to the focused tile until the sentence is complete.
  if (full) keys.Enter = check;
  tiles.slice(0, 9).forEach((_, ti) => {
    keys[String(ti + 1)] = () => setChosen((c) => (c.includes(ti) ? c : [...c, ti]));
  });
  useHotkeys(keys, !locked);

  return (
    <Split
      ask={
        <>
          {head}
          <div className="prompt">{ex.translation}</div>
          {foot}
        </>
      }
    >
      <div className="order-answer" aria-label="Kalimatmu">
        {chosen.length === 0 && <span className="muted">Ketuk kata di bawah sesuai urutan</span>}
        {chosen.map((ti) => (
          <button key={ti} className="tile" disabled={locked} onClick={() => setChosen(chosen.filter((x) => x !== ti))}>
            {tiles[ti].w}
          </button>
        ))}
      </div>
      <div className="order-bank">
        {tiles.map((t, ti) => (
          <button
            key={ti}
            className={`tile ${chosen.includes(ti) ? 'used' : ''}`}
            disabled={locked || chosen.includes(ti)}
            onClick={() => setChosen([...chosen, ti])}
          >
            {ti < 9 && <Kbd>{ti + 1}</Kbd>}
            {t.w}
          </button>
        ))}
      </div>
      {!locked && (
        <button className="btn primary check-btn" disabled={!full} onClick={check}>
          Cek jawaban <Kbd>Enter</Kbd>
        </button>
      )}
    </Split>
  );
}

/** Enter submits the form; Shift+Enter adds a line. */
function submitOnEnter(e: React.KeyboardEvent<HTMLTextAreaElement>) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    if (!e.repeat) e.currentTarget.form?.requestSubmit();
  }
}

function Listen({ ex, locked, onCheck, head, foot }: P<'listen'>) {
  const [val, setVal] = useState('');
  useEffect(() => {
    if (getState().settings.autoplay) {
      const t = setTimeout(() => void say(ex.text), 300);
      return () => clearTimeout(t);
    }
  }, [ex]);
  // Replay without leaving the text box.
  useHotkeys({ 'Ctrl+ ': () => void say(ex.text) }, !locked);
  return (
    <Split
      ask={
        <>
          {head}
          <div className="listen-buttons">
            <SpeakButton text={ex.text} label="Putar" hint="Ctrl Spasi" />
            <SpeakButton text={ex.text} slow label="Pelan" />
          </div>
          {foot}
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!val.trim()) return;
          const { verdict } = judge(val, [ex.text]);
          onCheck(
            { verdict, correctAnswer: ex.text, diff: true, note: verdict === 'almost' ? 'Ada sedikit salah ketik, tetap dihitung benar.' : undefined },
            val,
          );
        }}
      >
        <textarea
          className="answer-box"
          rows={2}
          aria-label="Kalimat yang kamu dengar"
          placeholder="Ketik yang kamu dengar"
          value={val}
          disabled={locked}
          autoFocus
          autoCapitalize="off"
          spellCheck={false}
          onChange={(e) => setVal(e.target.value)}
          onKeyDown={submitOnEnter}
        />
        {!locked && <CheckButton disabled={!val.trim()} />}
      </form>
    </Split>
  );
}

function Speak({ ex, locked, onCheck, head, foot }: P<'speak'>) {
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState<{ text: string; score: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const canListen = sttSupported() && navigator.onLine;

  async function record() {
    if (listening) return;
    setErr(null);
    setHeard(null);
    setListening(true);
    try {
      const alts = await listenOnce().promise;
      if (!alts.length) {
        setErr('Suaramu tidak terdengar. Dekatkan ke mikrofon, lalu coba lagi.');
        return;
      }
      const best = alts.reduce((a, b) => (similarity(b, ex.text) > similarity(a, ex.text) ? b : a));
      const score = similarity(best, ex.text);
      setHeard({ text: best, score });
      if (score >= 0.75) {
        const pct = Math.round(score * 100);
        onCheck(
          score >= 0.92
            ? { verdict: 'correct', note: `Terdengar “${best}”, cocok ${pct}%.` }
            : { verdict: 'almost', correctAnswer: ex.text, diff: true, note: `Terdengar “${best}”, cocok ${pct}%.` },
          best,
        );
      }
    } catch (e) {
      setErr(
        (e as Error).message === 'not-allowed'
          ? 'Izin mikrofon ditolak. Aktifkan mikrofon untuk halaman ini di pengaturan browser.'
          : 'Penilaian suara sedang tidak tersedia. Ucapkan dengan keras, lalu tandai selesai.',
      );
    } finally {
      setListening(false);
    }
  }

  return (
    <Split
      ask={
        <>
          {head}
          <div className="prompt speak-text">{ex.text}</div>
          <p className="muted">{ex.translation}</p>
          {foot}
        </>
      }
    >
      <div className="sheet work-card">
        <p>Dengar contohnya, lalu tirukan dengan suara keras.</p>
        <div className="listen-buttons">
          <SpeakButton text={ex.text} label="Dengar contoh" />
          <SpeakButton text={ex.text} slow label="Pelan" />
        </div>
        {!locked && (
          <>
            <div aria-live="polite">
              {heard && (
                <div className="heard">
                  <p>
                    Terdengar “{heard.text}”, cocok {Math.round(heard.score * 100)}%. Ulangi kata yang digarisbawahi:
                  </p>
                  <p className="heard-target">
                    <Diff target={ex.text} given={heard.text} />
                  </p>
                </div>
              )}
              {err && <p className="hint warn">{err}</p>}
              {!canListen && <p className="hint">Penilaian suara butuh internet dan Chrome atau Edge. Tanpa itu, tirukan contohnya lalu tandai selesai.</p>}
            </div>
            <div className="row wrap">
              {canListen && (
                <button className={`btn primary ${listening ? 'live' : ''}`} onClick={record} disabled={listening}>
                  <Icon name="mic" /> {listening ? 'Mendengarkan…' : heard ? 'Coba lagi' : 'Mulai bicara'}
                </button>
              )}
              <button
                className={`btn ${canListen ? 'ghost' : 'primary'}`}
                onClick={() => onCheck({ verdict: 'skipped', note: 'Dihitung selesai tanpa penilaian suara.' }, '(self)')}
              >
                Sudah saya ucapkan
              </button>
            </div>
          </>
        )}
      </div>
    </Split>
  );
}

function Translate({ ex, locked, onCheck, head, foot }: P<'translate'>) {
  const [val, setVal] = useState('');
  return (
    <Split
      ask={
        <>
          {head}
          <div className="prompt">{ex.source}</div>
          {foot}
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!val.trim()) return;
          const { verdict, best } = judge(val, ex.answers);
          const others = ex.answers.filter((a) => a !== best).slice(0, 2);
          onCheck(
            {
              verdict,
              correctAnswer: best,
              diff: true,
              note:
                verdict === 'almost'
                  ? 'Ada salah ketik kecil, tetap dihitung benar.'
                  : verdict === 'wrong' && others.length
                    ? `Juga benar: ${others.join(' / ')}`
                    : undefined,
            },
            val,
          );
        }}
      >
        <textarea
          className="answer-box"
          rows={2}
          aria-label="Terjemahan bahasa Inggris"
          placeholder="Tulis dalam bahasa Inggris"
          value={val}
          disabled={locked}
          autoFocus
          autoCapitalize="sentences"
          spellCheck={false}
          onChange={(e) => setVal(e.target.value)}
          onKeyDown={submitOnEnter}
        />
        {!locked && <CheckButton disabled={!val.trim()} />}
      </form>
    </Split>
  );
}
