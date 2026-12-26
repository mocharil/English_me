import { useMemo, useState } from 'react';
import { getLessons } from '../content';
import { ExerciseView } from '../components/ExerciseView';
import { Art, ComboPill, Mascot } from '../components/Art';
import type { ArtName } from '../components/artwork';
import { Icon } from '../components/Icon';
import { Split } from '../components/Split';
import { FocusBar, Kbd, Marked, say, SpeakButton, StrengthMeter } from '../components/ui';
import { GAMES, recordText } from '../lib/games';
import { useHotkeys } from '../lib/keys';
import { navigate } from '../lib/nav';
import { dueCards } from '../lib/plan';
import {
  CARDS_SIZE,
  LISTENING_SIZE,
  listeningSet,
  MISTAKES_SIZE,
  SPEAKING_SIZE,
  speakingSet,
  type PracticeItem,
  type PracticeMode,
} from '../lib/practice';
import { weakestSkill } from '../lib/recommend';
import { nextIntervalLabel, review, type Card, type Grade } from '../lib/srs';
import { stopSpeaking } from '../lib/speech';
import { addXp, clearMistake, getState, logActivity, markDone, recordMistake, update, useAppState } from '../lib/store';
import { shuffle } from '../lib/text';
import { Game } from './Games';

export function Practice({ mode }: { mode?: string }) {
  switch (mode) {
    case 'cards':
      return <CardSession />;
    case 'listening':
    case 'speaking':
    case 'mistakes':
      return <ExerciseSession key={mode} mode={mode} />;
    case 'match':
    case 'sprint':
    case 'sound':
      return <Game key={mode} id={mode} />;
    default:
      return <Hub />;
  }
}

function leave() {
  stopSpeaking();
  navigate('/practice');
}

// ---------------- Hub ----------------
function Hub() {
  const s = useAppState();
  const due = dueCards(s).length;
  const total = Object.keys(s.cards).length;
  const wrong = s.mistakes.length;
  const rows: { id: PracticeMode; icon: ArtName; title: string; desc: string; count: string; empty?: boolean }[] = [
    {
      id: 'cards',
      icon: 'skill-cards',
      title: 'Kartu kata',
      desc: 'Ingat arti kata sebelum lupa',
      count: due ? `${due} kata siap` : total ? 'Latihan bebas' : 'Selesaikan 1 lesson dulu',
      empty: !total,
    },
    { id: 'listening', icon: 'skill-listening', title: 'Listening', desc: 'Dengar kalimat, lalu ketik', count: `${LISTENING_SIZE} kalimat` },
    { id: 'speaking', icon: 'skill-speaking', title: 'Speaking', desc: 'Tirukan contoh, dinilai dari suaramu', count: `${SPEAKING_SIZE} kalimat` },
    {
      id: 'mistakes',
      icon: 'skill-mistakes',
      title: 'Perbaiki kesalahan',
      desc: 'Ulangi soal yang pernah salah',
      count: wrong ? `${wrong} soal` : 'Tidak ada',
      empty: !wrong,
    },
  ];
  const best: PracticeMode = due ? 'cards' : weakestSkill(s) === 'listening' ? 'listening' : wrong ? 'mistakes' : 'speaking';
  const ordered = [...rows.filter((r) => r.id === best), ...rows.filter((r) => r.id !== best)];

  return (
    <div className="page">
      <header className="page-head">
        <h1>Latihan</h1>
      </header>
      <section className="block">
        <h2>Main sebentar</h2>
        <div className="games">
          {GAMES.map((g) => (
            <button key={g.id} className="game-tile" onClick={() => navigate(`/practice/${g.id}`)}>
              <Art name={`game-${g.id}`} size={104} />
              <span>
                <strong>{g.title}</strong>
                <span>{g.desc}</span>
                <small>{recordText(g.id, s.records?.[g.id])}</small>
              </span>
            </button>
          ))}
        </div>
      </section>
      <section className="block">
        <h2>Latih skill</h2>
        <div className="skills">
          {ordered.map((r) => (
            <button key={r.id} className="sheet skill-tile" disabled={r.empty} onClick={() => navigate(`/practice/${r.id}`)}>
              <Art name={r.icon} size={72} />
              <span className="grow">
                <strong>{r.title}</strong>
                <span className="muted">{r.desc}</span>
                <small className="muted">{r.count}</small>
              </span>
              {r.id === best && !r.empty && <span className="btn primary">Mulai</span>}
            </button>
          ))}
        </div>
      </section>
      <WordList />
    </div>
  );
}

const MASTERED_DAYS = 21;
const FIRST_ROWS = 20;

function dueText(c: Card): string {
  const days = Math.ceil((c.due - Date.now()) / 86400000);
  return days <= 0 ? 'hari ini' : days === 1 ? 'besok' : `${days} hari lagi`;
}

function WordList() {
  const s = useAppState();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | 'learning' | 'mastered'>('all');
  const [more, setMore] = useState(false);
  const all = Object.values(s.cards).sort((a, b) => a.word.localeCompare(b.word));
  if (!all.length) return null;
  const mastered = all.filter((c) => c.interval >= MASTERED_DAYS).length;
  const needle = q.trim().toLowerCase();
  const list = all
    .filter((c) => filter === 'all' || c.interval >= MASTERED_DAYS === (filter === 'mastered'))
    .filter((c) => !needle || c.word.toLowerCase().includes(needle) || c.meaning.toLowerCase().includes(needle));
  const shown = more ? list : list.slice(0, FIRST_ROWS);
  const chips = [
    ['all', `Semua ${all.length}`],
    ['learning', `Masih dipelajari ${all.length - mastered}`],
    ['mastered', `Dikuasai ${mastered}`],
  ] as const;

  return (
    <section className="words">
      <div className="words-head">
        <h2>Kata saya</h2>
        <div className="words-tools">
          <label className="search">
            <Icon name="search" size={18} />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari kata atau arti" aria-label="Cari kata atau arti" />
          </label>
          <div className="chip-select" role="group" aria-label="Saring kata">
            {chips.map(([id, label]) => (
              <button key={id} className="chip-btn" aria-pressed={filter === id} onClick={() => setFilter(id)}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      {shown.length ? (
        <ul className="word-list">
          {shown.map((c) => (
            <li key={c.id} className="sheet">
              <div className="word-main">
                <strong>{c.word}</strong>
                <SpeakButton text={c.word} />
              </div>
              <div className="word-meaning">
                {c.meaning}
                <span className="word-ex">
                  <Marked text={c.example} word={c.word} />
                </span>
              </div>
              <div className="word-foot">
                <StrengthMeter card={c} />
                <span className="muted word-due">Review {dueText(c)}</span>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">{needle ? `Tidak ada kata yang cocok dengan “${q}”.` : 'Belum ada kata di sini.'}</p>
      )}
      {!more && list.length > FIRST_ROWS && (
        <button className="btn ghost" onClick={() => setMore(true)}>
          Tampilkan {list.length - FIRST_ROWS} kata lainnya
        </button>
      )}
    </section>
  );
}

// ---------------- Finished / empty ----------------
function Summary({ title, lines, again, empty }: { title: string; lines: string[]; again?: () => void; empty?: boolean }) {
  return (
    <div className="focus">
      <FocusBar value={empty ? 0 : 1} count="" onClose={leave} />
      <div className="focus-body">
        <Split
          className="cover done-page"
          ask={empty ? <Art name="scene-empty" className="scene" /> : <Mascot pose="cheer" phrase={['Good work today!', 'Kerja bagus hari ini!']} size={210} />}
        >
          <h1>
            <mark>{title}</mark>
          </h1>
          {lines.map((l) => (
            <p key={l} className="big-text">
              {l}
            </p>
          ))}
          <div className="row wrap">
            <button className="btn primary big" autoFocus onClick={() => navigate('/home')}>
              Selesai <Kbd>Enter</Kbd>
            </button>
            {again && (
              <button className="btn ghost big" onClick={again}>
                Satu sesi lagi
              </button>
            )}
          </div>
        </Split>
      </div>
    </div>
  );
}

// ---------------- Word cards ----------------
const GRADES: [Grade, string][] = [
  ['again', 'Lupa'],
  ['hard', 'Sulit'],
  ['good', 'Ingat'],
  ['easy', 'Mudah'],
];

function firstCards(): { cards: Card[]; scheduled: boolean } {
  const s = getState();
  const due = dueCards(s);
  if (due.length) return { cards: shuffle(due).slice(0, CARDS_SIZE), scheduled: true };
  return { cards: shuffle(Object.values(s.cards)).slice(0, 10), scheduled: false };
}

function CardSession() {
  const [{ cards, scheduled }] = useState(firstCards);
  const [queue, setQueue] = useState(cards);
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  // About a third of the cards ask for the English word instead of the meaning.
  const [reversed] = useState(() => new Set(cards.filter(() => Math.random() < 0.3).map((c) => c.id)));
  const card = queue[i];
  const rev = !!card && reversed.has(card.id);
  const repeats = queue.length - cards.length;

  function flip() {
    setFlipped(true);
    void say(card.word);
  }

  function grade(g: Grade) {
    stopSpeaking();
    const updated = review(getState().cards[card.id] ?? card, g);
    update((s) => ({ ...s, cards: { ...s.cards, [card.id]: updated } }));
    addXp(2);
    setFlipped(false);
    if (g === 'again') setQueue([...queue, updated]);
    else if (i + 1 === queue.length) {
      if (scheduled) markDone('review', String(cards.length));
      logActivity('review', null, Math.round((cards.length / queue.length) * 100), { mode: 'cards', cards: cards.length, repeats });
    }
    setI(i + 1);
  }

  useHotkeys(
    flipped ? { '1': () => grade('again'), '2': () => grade('hard'), '3': () => grade('good'), '4': () => grade('easy') } : { ' ': flip, Enter: flip },
    !!card,
  );

  if (!cards.length) return <Summary empty title="Belum ada kata" lines={['Kata dari setiap lesson yang kamu selesaikan akan muncul di sini.']} />;
  if (!card) {
    return (
      <Summary
        title="Review selesai"
        lines={[`${cards.length} kata, +${queue.length * 2} XP.`, repeats ? 'Kata yang terlupa akan muncul lebih cepat berikutnya.' : 'Semua kata masih kamu ingat.']}
      />
    );
  }

  return (
    <div className="focus">
      <FocusBar value={i / queue.length} count={`${i + 1} dari ${queue.length}`} onClose={leave} />
      <div className="focus-body cards">
        <p className="ex-type">{rev ? 'Apa bahasa Inggrisnya?' : 'Apa artinya?'}</p>
        <div className="flashcard sheet">
          <div className="fc-front">
            {rev ? card.meaning : card.word}
            {!rev && <SpeakButton text={card.word} />}
          </div>
          {flipped && (
            <div className="fc-back">
              <p className="fc-answer">
                {rev ? card.word : card.meaning}
                {rev && <SpeakButton text={card.word} />}
              </p>
              <p className="fc-ex">
                <span>
                  <Marked text={card.example} word={card.word} />
                </span>
                <SpeakButton text={card.example} />
              </p>
            </div>
          )}
        </div>
        {flipped ? (
          <>
            <p className="muted">Seberapa ingat kamu?</p>
            <div className="grades">
              {GRADES.map(([g, label], k) => (
                <button key={g} className="grade" onClick={() => grade(g)}>
                  <span>
                    <Kbd>{k + 1}</Kbd> <strong>{label}</strong>
                  </span>
                  <small>{g === 'again' ? 'ulang di sesi ini' : `${nextIntervalLabel(card, g)} lagi`}</small>
                </button>
              ))}
            </div>
          </>
        ) : (
          <button className="btn primary big" onClick={flip}>
            Lihat jawaban <Kbd>Spasi</Kbd>
          </button>
        )}
      </div>
    </div>
  );
}

// ---------------- Listening / speaking / mistakes ----------------
type ExerciseMode = Exclude<PracticeMode, 'cards'>;

function buildSet(mode: ExerciseMode): PracticeItem[] {
  const s = getState();
  if (mode === 'listening') return listeningSet(s, getLessons());
  if (mode === 'speaking') return speakingSet(s, getLessons());
  return shuffle(s.mistakes)
    .slice(0, MISTAKES_SIZE)
    .map((m) => ({ lessonId: m.lessonId, exercise: m.exercise }));
}

const XP_EACH = 5;
const DONE_TITLE: Record<ExerciseMode, string> = {
  listening: 'Listening selesai',
  speaking: 'Speaking selesai',
  mistakes: 'Latihan ulang selesai',
};

function ExerciseSession({ mode }: { mode: ExerciseMode }) {
  const [round, setRound] = useState(0);
  const items = useMemo(() => buildSet(mode), [mode, round]);
  const [i, setI] = useState(0);
  const [right, setRight] = useState(0);
  const [combo, setCombo] = useState(0);
  const item = items[i];

  if (!items.length) return <Summary empty title="Tidak ada kesalahan" lines={['Soal yang kamu jawab salah akan terkumpul di sini untuk dilatih ulang.']} />;

  if (!item) {
    const left = getState().mistakes.length;
    const lines = [mode === 'speaking' ? `${items.length} kalimat diucapkan, +${right * XP_EACH} XP.` : `${right} dari ${items.length} benar, +${right * XP_EACH} XP.`];
    if (mode === 'listening' && right < items.length) lines.push('Yang salah masuk ke “Perbaiki kesalahan”.');
    if (mode === 'mistakes' && left) lines.push(`${left} soal masih perlu dilatih.`);
    const again = () => {
      setI(0);
      setRight(0);
      setRound(round + 1);
    };
    return <Summary title={DONE_TITLE[mode]} lines={lines} again={mode !== 'mistakes' || left ? again : undefined} />;
  }

  return (
    <div className="focus">
      <FocusBar value={i / items.length} count={`${i + 1} dari ${items.length}`} onClose={leave}>
        <ComboPill combo={combo} />
      </FocusBar>
      <div className="focus-body">
        <ExerciseView
          key={`${round}-${i}`}
          exercise={item.exercise}
          combo={combo}
          onAnswer={(ok) => setCombo(ok ? combo + 1 : 0)}
          onDone={(r) => {
            stopSpeaking();
            const total = right + (r.ok ? 1 : 0);
            if (r.ok) {
              addXp(XP_EACH);
              clearMistake(item.exercise);
              setRight(total);
            } else recordMistake(item.lessonId, item.exercise, r.given);
            if (i + 1 === items.length) {
              if (mode !== 'mistakes') markDone(mode, String(items.length));
              logActivity('review', null, Math.round((total / items.length) * 100), { mode, total: items.length });
            }
            setI(i + 1);
          }}
        />
      </div>
    </div>
  );
}
