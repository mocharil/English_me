import { useEffect, useMemo, useRef, useState } from 'react';
import { getLessons } from '../content';
import { Art, ComboPill, Mascot, useReaction } from '../components/Art';
import { NewBadges } from '../components/BadgeCard';
import { FeedbackBar } from '../components/FeedbackBar';
import { Icon } from '../components/Icon';
import { Split } from '../components/Split';
import { Confetti, FocusBar, Kbd, say, SpeakButton } from '../components/ui';
import { newBadges, type Badge } from '../lib/badges';
import {
  choices,
  finishGame,
  GAMES,
  gameWords,
  MISS_PENALTY,
  PAIRS,
  recordText,
  SOUND_ROUNDS,
  SPRINT_SECONDS,
  type GameWord,
} from '../lib/games';
import { useHotkeys } from '../lib/keys';
import { navigate } from '../lib/nav';
import { sfx } from '../lib/sfx';
import { stopSpeaking } from '../lib/speech';
import { getState, useAppState, type GameId } from '../lib/store';
import { shuffle } from '../lib/text';

interface Outcome {
  score: number;
  xp: number;
  missed: GameWord[];
}

function leave() {
  stopSpeaking();
  navigate('/practice');
}

export function Game({ id }: { id: GameId }) {
  const s = useAppState();
  const info = GAMES.find((g) => g.id === id)!;
  const [stage, setStage] = useState<'ready' | 'play' | 'done'>('ready');
  const [end, setEnd] = useState<(Outcome & { record: boolean; badges: Badge[] }) | null>(null);

  function onEnd(o: Outcome) {
    const before = getState();
    const { record } = finishGame(id, o.score, o.xp, o.missed);
    sfx.finish();
    setEnd({ ...o, record, badges: newBadges(before, getState(), getLessons()) });
    setStage('done');
  }

  if (stage === 'ready') {
    return (
      <div className="focus">
        <FocusBar value={0} count="" onClose={leave} />
        <div className="focus-body">
          <Split
            className="cover"
            ask={
              <div className="art-panel">
                <Art name={`game-${id}`} />
              </div>
            }
          >
            <h1>{info.title}</h1>
            <ul className="facts">
              {info.rules.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
            <p className="muted">{recordText(id, s.records?.[id])}</p>
            <button className="btn primary big" autoFocus onClick={() => setStage('play')}>
              Mulai <Kbd>Enter</Kbd>
            </button>
          </Split>
        </div>
      </div>
    );
  }

  if (stage === 'done' && end) return <GameOver id={id} end={end} again={() => setStage('play')} />;
  const Play = id === 'match' ? Match : id === 'sprint' ? Sprint : Sound;
  return <Play onEnd={onEnd} />;
}

function GameOver({ id, end, again }: { id: GameId; end: Outcome & { record: boolean; badges: Badge[] }; again: () => void }) {
  const best = getState().records?.[id];
  const line = id === 'match' ? `Semua pasangan ketemu dalam ${end.score} detik.` : id === 'sprint' ? `${end.score} kata benar dalam 60 detik.` : `${end.score} dari ${SOUND_ROUNDS} benar.`;
  return (
    <div className="focus">
      {end.record && <Confetti />}
      <FocusBar value={1} count="" onClose={leave} />
      <div className="focus-body">
        <Split
          className="cover done-page"
          ask={
            end.record ? (
              <Art name="scene-trophy" className="scene" />
            ) : (
              <Mascot pose="wave" phrase={['Good game!', 'Permainan yang bagus!']} size={200} />
            )
          }
        >
          <h1>
            <mark>{end.record ? 'Rekor baru' : 'Selesai'}</mark>
          </h1>
          <p className="big-text">{line}</p>
          <p className="muted">
            {end.xp > 0 && `+${end.xp} XP. `}
            {!end.record && recordText(id, best)}
          </p>
          <NewBadges list={end.badges} />
          {end.missed.length > 0 && (
            <section className="sheet missed-list">
              <h2>Yang tadi meleset</h2>
              <ul>
                {end.missed.map((w) => (
                  <li key={w.id}>
                    <SpeakButton text={w.word} />
                    <strong>{w.word}</strong>
                    <span className="muted">{w.meaning}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <div className="row wrap">
            <button className="btn primary big" autoFocus onClick={again}>
              Main lagi <Kbd>Enter</Kbd>
            </button>
            <button className="btn ghost big" onClick={leave}>
              Kembali ke Latihan
            </button>
          </div>
        </Split>
      </div>
    </div>
  );
}

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

function ClockPill({ sec, low }: { sec: number; low?: boolean }) {
  return (
    <span className={`pill clock ${low ? 'low' : ''}`}>
      <Icon name="slow" size={18} /> {clock(sec)}
    </span>
  );
}

/** setTimeout that dies with the screen. */
function useLater() {
  const t = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(t.current), []);
  return (fn: () => void, ms: number) => {
    clearTimeout(t.current);
    t.current = setTimeout(fn, ms);
  };
}

const addMissed = (list: GameWord[], ...words: GameWord[]) => [...list, ...words.filter((w) => !list.some((x) => x.id === w.id))];

// ---------------- Match the pairs ----------------
const RIGHT_KEYS = ['q', 'w', 'e', 'r', 't', 'y'];

function Match({ onEnd }: { onEnd: (o: Outcome) => void }) {
  const [words] = useState(() => gameWords(getState(), getLessons()).slice(0, PAIRS));
  const [right] = useState(() => shuffle(words));
  const [started] = useState(Date.now);
  const [now, setNow] = useState(started);
  const [pickEn, setPickEn] = useState<string | null>(null);
  const [pickId, setPickId] = useState<string | null>(null);
  const [found, setFound] = useState<string[]>([]);
  const [bad, setBad] = useState(false); // the two picked tiles do not belong together
  const [missed, setMissed] = useState<GameWord[]>([]);
  const [misses, setMisses] = useState(0);
  const [combo, setCombo] = useState(0);
  const later = useLater();
  const reaction = useReaction(bad ? false : found.length ? true : null, combo);

  const over = found.length === words.length;
  useEffect(() => {
    if (over) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [over]);
  const seconds = Math.max(0, Math.floor((now - started) / 1000)) + misses * MISS_PENALTY;

  function choose(side: 'en' | 'id', id: string) {
    if (bad || over || found.includes(id)) return;
    if (side === 'en') void say(words.find((w) => w.id === id)!.word);
    const en = side === 'en' ? (pickEn === id ? null : id) : pickEn;
    const me = side === 'id' ? (pickId === id ? null : id) : pickId;
    setPickEn(en);
    setPickId(me);
    if (!en || !me) return;
    if (en === me) {
      const all = [...found, en];
      setFound(all);
      setCombo(combo + 1);
      setPickEn(null);
      setPickId(null);
      sfx.correct(combo + 1);
      if (all.length === words.length) {
        const score = Math.max(1, Math.round((Date.now() - started) / 1000)) + misses * MISS_PENALTY;
        later(() => onEnd({ score, xp: 5, missed }), 700);
      }
    } else {
      setBad(true);
      setMisses(misses + 1);
      setCombo(0);
      setMissed(addMissed(missed, words.find((w) => w.id === en)!));
      sfx.wrong();
      later(() => {
        setBad(false);
        setPickEn(null);
        setPickId(null);
      }, 650);
    }
  }

  const keys: Record<string, () => void> = {};
  words.forEach((w, i) => (keys[String(i + 1)] = () => choose('en', w.id)));
  right.forEach((w, i) => (keys[RIGHT_KEYS[i]] = keys[RIGHT_KEYS[i].toUpperCase()] = () => choose('id', w.id)));
  useHotkeys(keys);

  const tile = (w: GameWord, side: 'en' | 'id', key: string) => {
    const on = (side === 'en' ? pickEn : pickId) === w.id;
    const ok = found.includes(w.id);
    return (
      <button key={w.id} className={`option ${ok ? 'right' : on ? (bad ? 'wrong shake' : 'selected') : ''}`} disabled={ok} aria-pressed={on} onClick={() => choose(side, w.id)}>
        <Kbd>{key}</Kbd>
        <span className="grow">{side === 'en' ? w.word : w.meaning}</span>
        {ok && <Icon name="check" />}
      </button>
    );
  };

  return (
    <div className="focus">
      <FocusBar value={found.length / words.length} count={`${found.length} dari ${words.length}`} onClose={leave}>
        <ComboPill combo={combo} />
        <ClockPill sec={seconds} />
      </FocusBar>
      <div className="focus-body match">
        <div className="options" lang="en" role="group" aria-label="Kata bahasa Inggris">
          {words.map((w, i) => tile(w, 'en', String(i + 1)))}
        </div>
        <Mascot pose={bad ? 'oops' : found.length ? 'cheer' : 'run'} phrase={reaction.phrase} size={150} />
        <div className="options" role="group" aria-label="Arti">
          {right.map((w, i) => tile(w, 'id', RIGHT_KEYS[i].toUpperCase()))}
        </div>
      </div>
    </div>
  );
}

// ---------------- 60-second sprint ----------------
function Sprint({ onEnd }: { onEnd: (o: Outcome) => void }) {
  const [pool] = useState(() => gameWords(getState(), getLessons()));
  const [endsAt] = useState(() => Date.now() + SPRINT_SECONDS * 1000);
  const [left, setLeft] = useState(SPRINT_SECONDS);
  const [n, setN] = useState(0); // question number
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [missed, setMissed] = useState<GameWord[]>([]);
  const later = useLater();
  const word = pool[n % pool.length];
  const options = useMemo(() => choices(word, pool, 3), [word, pool, n]);

  const latest = useRef({ score, missed, onEnd });
  latest.current = { score, missed, onEnd };
  useEffect(() => {
    const t = setInterval(() => {
      const sec = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setLeft(sec);
      if (sec > 0) return;
      clearInterval(t);
      const r = latest.current;
      r.onEnd({ score: r.score, xp: Math.ceil(r.score / 2), missed: r.missed });
    }, 200);
    return () => clearInterval(t);
  }, [endsAt]);

  function choose(id: string) {
    if (picked || left <= 0) return;
    const ok = id === word.id;
    setPicked(id);
    setCombo(ok ? combo + 1 : 0);
    if (ok) {
      setScore(score + 1);
      sfx.correct(combo + 1);
    } else {
      setMissed(addMissed(missed, word));
      sfx.wrong();
    }
    later(
      () => {
        setPicked(null);
        setN(n + 1);
      },
      ok ? 300 : 1200,
    );
  }
  const keys: Record<string, () => void> = {};
  options.forEach((w, i) => (keys[String(i + 1)] = () => choose(w.id)));
  useHotkeys(keys);

  return (
    <div className="focus">
      <FocusBar value={left / SPRINT_SECONDS} count={`${score} benar`} onClose={leave}>
        <ComboPill combo={combo} />
        <ClockPill sec={left} low={left <= 10} />
      </FocusBar>
      <div className="focus-body">
        <Split
          ask={
            <>
              <p className="ex-type">Apa artinya?</p>
              <div className="prompt giant" lang="en">
                {word.word}
              </div>
              <Mascot pose={picked ? (picked === word.id ? 'cheer' : 'oops') : 'run'} size={150} />
            </>
          }
        >
          <div className="options">
            {options.map((w, i) => {
              const state = !picked ? '' : w.id === word.id ? 'right' : w.id === picked ? 'wrong shake' : '';
              return (
                <button key={`${n}-${w.id}`} className={`option ${state}`} disabled={!!picked} onClick={() => choose(w.id)}>
                  <Kbd>{i + 1}</Kbd>
                  <span className="grow">{w.meaning}</span>
                </button>
              );
            })}
          </div>
        </Split>
      </div>
    </div>
  );
}

// ---------------- Hear a word, pick its picture ----------------
function Sound({ onEnd }: { onEnd: (o: Outcome) => void }) {
  const [pool] = useState(() => gameWords(getState(), getLessons(), true));
  const rounds = Math.min(SOUND_ROUNDS, pool.length);
  const [n, setN] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [missed, setMissed] = useState<GameWord[]>([]);
  const word = pool[n];
  const options = useMemo(() => choices(word, pool, 4), [word, pool]);
  const ok = picked === word.id;
  const reaction = useReaction(picked ? ok : null, combo);

  useEffect(() => {
    const t = setTimeout(() => void say(word.word), 350);
    return () => {
      clearTimeout(t);
      stopSpeaking();
    };
  }, [word]);

  function choose(id: string) {
    if (picked) return;
    const hit = id === word.id;
    setPicked(id);
    setCombo(hit ? combo + 1 : 0);
    if (hit) {
      setScore(score + 1);
      sfx.correct(combo + 1);
    } else {
      setMissed(addMissed(missed, word));
      sfx.wrong();
    }
  }
  function next() {
    if (n + 1 === rounds) return onEnd({ score, xp: Math.ceil(score / 2), missed });
    setPicked(null);
    setN(n + 1);
  }
  const keys: Record<string, () => void> = { ' ': () => void say(word.word) };
  options.forEach((w, i) => (keys[String(i + 1)] = () => choose(w.id)));
  useHotkeys(keys, !picked);

  return (
    <div className="focus">
      <FocusBar value={n / rounds} count={`${n + 1} dari ${rounds}`} onClose={leave}>
        <ComboPill combo={combo} />
      </FocusBar>
      <div className="focus-body">
        <Split
          ask={
            <>
              <p className="ex-type">Kata apa yang kamu dengar?</p>
              <div className="listen-buttons">
                <SpeakButton text={word.word} label="Putar" hint="Spasi" />
                <SpeakButton text={word.word} slow label="Pelan" />
              </div>
              <Mascot pose={picked ? reaction.pose : 'listen'} phrase={reaction.phrase} size={170} />
            </>
          }
        >
          <div className="pictures">
            {options.map((w, i) => {
              const state = !picked ? '' : w.id === word.id ? 'right' : w.id === picked ? 'wrong' : '';
              return (
                <button key={`${n}-${w.id}`} className={`option picture ${state}`} disabled={!!picked} aria-label={picked ? undefined : `Gambar ${i + 1}: ${w.meaning}`} onClick={() => choose(w.id)}>
                  <Kbd>{i + 1}</Kbd>
                  <span className="pic" aria-hidden>
                    {w.emoji}
                  </span>
                  {/* Space is reserved so nothing moves when the words appear. */}
                  <span className={picked ? 'pic-label' : 'pic-label hidden'}>
                    <strong lang="en">{w.word}</strong>
                    <small>{w.meaning}</small>
                  </span>
                </button>
              );
            })}
          </div>
        </Split>
      </div>
      {picked && (
        <FeedbackBar tone={ok ? 'ok' : 'bad'} title={ok ? 'Benar' : 'Belum tepat'} answer={word.word} note={word.meaning} pose={reaction.pose} next={n + 1 === rounds ? 'Lihat hasil' : 'Lanjut'} onNext={next} />
      )}
    </div>
  );
}
