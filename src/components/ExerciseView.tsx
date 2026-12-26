import { useEffect, useMemo, useRef, useState } from 'react';
import type { Exercise } from '../types';
import { useHotkeys } from '../lib/keys';
import { sfx } from '../lib/sfx';
import { listenOnce, sttSupported } from '../lib/speech';
import { getState } from '../lib/store';
import { diffWords, judge, normalize, promptHtml, shuffle, similarity, type Verdict } from '../lib/text';
import { FeedbackBar, Options } from './FeedbackBar';
import { Icon } from './Icon';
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

export function ExerciseView({ exercise, count, onDone }: { exercise: Exercise; count?: string; onDone: (r: ExerciseResult) => void }) {
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const given = useRef('');

  function finish(fb: Feedback, answer: string) {
    given.current = answer;
    setFeedback(fb);
    if (fb.verdict === 'correct' || fb.verdict === 'almost') sfx.correct();
    else if (fb.verdict === 'wrong') sfx.wrong();
  }

  const ok = feedback ? feedback.verdict !== 'wrong' : false;
  const label = TYPE_LABEL[exercise.type];
  const target = feedback?.verdict !== 'correct' ? feedback?.correctAnswer : undefined;

  return (
    <div className="exercise">
      <p className="ex-type">{count ? `${count}, ${label}` : label[0].toUpperCase() + label.slice(1)}</p>
      <Body exercise={exercise} locked={!!feedback} onCheck={finish} />
      {feedback && (
        <FeedbackBar
          tone={ok ? 'ok' : 'bad'}
          title={TITLE[feedback.verdict]}
          answer={target}
          answerView={target && feedback.diff ? <Diff target={target} given={given.current} /> : undefined}
          note={feedback.note}
          explanation={feedback.explanation}
          onNext={() => onDone({ ok, given: given.current })}
        />
      )}
    </div>
  );
}

type CheckFn = (fb: Feedback, answer: string) => void;

function Body({ exercise, locked, onCheck }: { exercise: Exercise; locked: boolean; onCheck: CheckFn }) {
  switch (exercise.type) {
    case 'mcq':
      return <Mcq ex={exercise} locked={locked} onCheck={onCheck} />;
    case 'fill':
      return <Fill ex={exercise} locked={locked} onCheck={onCheck} />;
    case 'order':
      return <Order ex={exercise} locked={locked} onCheck={onCheck} />;
    case 'listen':
      return <Listen ex={exercise} locked={locked} onCheck={onCheck} />;
    case 'speak':
      return <Speak ex={exercise} locked={locked} onCheck={onCheck} />;
    case 'translate':
      return <Translate ex={exercise} locked={locked} onCheck={onCheck} />;
  }
}

type P<T extends Exercise['type']> = { ex: Extract<Exercise, { type: T }>; locked: boolean; onCheck: CheckFn };

function CheckButton({ disabled }: { disabled: boolean }) {
  return (
    <button className="btn primary check-btn" disabled={disabled}>
      Cek jawaban <Kbd>Enter</Kbd>
    </button>
  );
}

function Mcq({ ex, locked, onCheck }: P<'mcq'>) {
  const [picked, setPicked] = useState<number | null>(null);
  const right = ex.options[ex.answer];
  return (
    <>
      <div className="prompt" dangerouslySetInnerHTML={{ __html: promptHtml(ex.prompt, locked ? right : undefined) }} />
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
    </>
  );
}

function Fill({ ex, locked, onCheck }: P<'fill'>) {
  const [val, setVal] = useState('');
  const [before, after] = ex.prompt.split(/_{2,}/);
  const check = () => {
    if (!val.trim()) return;
    const ok = ex.answers.some((a) => normalize(a) === normalize(val));
    onCheck({ verdict: ok ? 'correct' : 'wrong', correctAnswer: ex.answers[0], explanation: ex.explanation, note: ok ? undefined : `Jawabanmu: ${val.trim()}` }, val);
  };
  return (
    <form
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
      {ex.hint && <p className="hint">Petunjuk: {ex.hint}</p>}
      {!locked && <CheckButton disabled={!val.trim()} />}
    </form>
  );
}

function Order({ ex, locked, onCheck }: P<'order'>) {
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
    <>
      <div className="prompt">{ex.translation}</div>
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
    </>
  );
}

/** Enter submits the form; Shift+Enter adds a line. */
function submitOnEnter(e: React.KeyboardEvent<HTMLTextAreaElement>) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    if (!e.repeat) e.currentTarget.form?.requestSubmit();
  }
}

function Listen({ ex, locked, onCheck }: P<'listen'>) {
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
      <div className="listen-buttons">
        <SpeakButton text={ex.text} label="Putar" hint="Ctrl Spasi" />
        <SpeakButton text={ex.text} slow label="Pelan" />
      </div>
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
  );
}

function Speak({ ex, locked, onCheck }: P<'speak'>) {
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
    <>
      <div className="prompt speak-text">{ex.text}</div>
      <p className="muted">{ex.translation}</p>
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
    </>
  );
}

function Translate({ ex, locked, onCheck }: P<'translate'>) {
  const [val, setVal] = useState('');
  return (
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
      <div className="prompt">{ex.source}</div>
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
  );
}
