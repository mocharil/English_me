import { useMemo, useState } from 'react';
import type { Lesson } from '../types';
import { ART, type ArtName } from './artwork';
import { say } from './ui';

/** A decorative illustration. Always sits next to text that says the same thing, so it is hidden from screen readers. */
export function Art({ name, size, className = '' }: { name: ArtName; size?: number; className?: string }) {
  const [w, h, body] = ART[name];
  return (
    <svg
      className={`art ${className}`}
      viewBox={`0 0 ${w} ${h}`}
      width={size}
      height={size ? (size * h) / w : undefined}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      dangerouslySetInnerHTML={{ __html: body }}
    />
  );
}

/** Lessons added online have no picture of their own, so they borrow one from their topic. */
export function lessonArt(l: Lesson): ArtName {
  if (l.id in ART) return l.id as ArtName;
  const tag = l.tags[0];
  return tag ? `goal-${tag}` : 'badge-books';
}

export type Pose = 'wave' | 'cheer' | 'think' | 'oops' | 'listen' | 'run';

/** Things the mascot says. Each one is a phrase worth knowing, so it comes with its meaning. */
export type Phrase = [en: string, id: string];

/** The highlighter pen. With a phrase it gets a speech bubble that can be played aloud. */
export function Mascot({ pose, phrase, size = 150, className = '' }: { pose: Pose; phrase?: Phrase; size?: number; className?: string }) {
  const [playing, setPlaying] = useState(false);
  return (
    <div className={`mascot ${pose} ${className}`}>
      {phrase && (
        <button
          type="button"
          className={`bubble ${playing ? 'playing' : ''}`}
          title="Dengarkan"
          onClick={async () => {
            setPlaying(true);
            await say(phrase[0]);
            setPlaying(false);
          }}
        >
          <strong lang="en">{phrase[0]}</strong>
          <small>{phrase[1]}</small>
        </button>
      )}
      <Art key={pose} name={`mascot-${pose}`} size={size} />
    </div>
  );
}

const CHEERS: Phrase[] = [
  ['Nice one!', 'Bagus!'],
  ['Spot on!', 'Tepat sekali!'],
  ['You nailed it!', 'Kamu berhasil!'],
  ['Well done!', 'Kerja bagus!'],
  ['That’s it!', 'Nah, itu dia!'],
  ['Way to go!', 'Hebat!'],
];
const COMBOS: Record<number, Phrase> = {
  3: ['Three in a row!', 'Tiga kali beruntun!'],
  5: ['You’re on fire!', 'Lagi jago-jagonya!'],
  8: ['Unstoppable!', 'Tak terbendung!'],
  10: ['Flawless!', 'Tanpa cela!'],
};
const COMFORTS: Phrase[] = [
  ['So close!', 'Hampir!'],
  ['No worries.', 'Tidak apa-apa.'],
  ['Almost there.', 'Sedikit lagi.'],
  ['Give it another go.', 'Coba sekali lagi.'],
];
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

/** Reaction to an answer. `combo` counts the correct answers in a row, this one included. */
export function useReaction(ok: boolean | null, combo = 0): { pose: Pose; phrase?: Phrase } {
  return useMemo(() => {
    if (ok === null) return { pose: 'think' };
    if (ok) return { pose: 'cheer', phrase: COMBOS[combo] ?? pick(CHEERS) };
    return { pose: 'oops', phrase: pick(COMFORTS) };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one reaction per answer
  }, [ok]);
}

/** Correct answers in a row, shown once it is worth showing. */
export function ComboPill({ combo }: { combo: number }) {
  if (combo < 2) return null;
  return (
    <span key={combo} className="pill combo" role="status">
      <Art name="combo" size={22} /> {combo} beruntun
    </span>
  );
}

/** One to three stars for a finished lesson. */
export function Stars({ n, size = 20 }: { n: number; size?: number }) {
  return (
    <span className="stars" role="img" aria-label={`${n} dari 3 bintang`}>
      {[1, 2, 3].map((k) => (
        <svg key={k} width={size} height={size} viewBox="0 0 24 24" className={k <= n ? 'on' : ''} aria-hidden>
          <path d="M12 2.8l2.8 5.8 6.4.9-4.6 4.5 1.1 6.4-5.7-3-5.7 3 1.1-6.4L2.8 9.5l6.4-.9z" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      ))}
    </span>
  );
}
