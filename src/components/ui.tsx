import { useEffect, useRef, useState, type ReactNode } from 'react';
import { speak } from '../lib/speech';
import { strength, type Card } from '../lib/srs';
import { getState } from '../lib/store';
import { splitAround } from '../lib/text';
import { Icon } from './Icon';

/** Speak with the learner's own voice and speed settings. */
export function say(text: string, slow = false): Promise<void> {
  const { rate, voice } = getState().settings;
  return speak(text, { rate: slow ? Math.max(0.5, rate - 0.35) : rate, voice });
}

export function SpeakButton({ text, slow, label, hint }: { text: string; slow?: boolean; label?: string; hint?: string }) {
  const [playing, setPlaying] = useState(false);
  const name = label ?? (slow ? 'Putar pelan' : 'Putar suara');
  return (
    <button
      type="button"
      className={`speak-btn ${label ? 'labeled' : ''} ${playing ? 'playing' : ''}`}
      aria-label={name}
      title={name}
      onClick={async (e) => {
        e.stopPropagation();
        setPlaying(true);
        await say(text, slow);
        setPlaying(false);
      }}
    >
      <Icon name={slow ? 'slow' : 'sound'} size={18} />
      {label && <span>{label}</span>}
      {hint && <Kbd>{hint}</Kbd>}
    </button>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="kbd" aria-hidden>
      {children}
    </kbd>
  );
}

export function Bar({ value, className = '', label }: { value: number; className?: string; label?: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div className={`bar ${className}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={label}>
      <div className="bar-fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Sentence with the word being learned marked by the highlighter. */
export function Marked({ text, word }: { text: string; word: string }) {
  const parts = splitAround(text, word);
  if (!parts) return <>{text}</>;
  return (
    <>
      {parts[0]}
      <mark>{parts[1]}</mark>
      {parts[2]}
    </>
  );
}

/** How well a word is remembered, as 4 small segments. */
export function StrengthMeter({ card }: { card: Card }) {
  const s = strength(card);
  const n = s <= 0 ? 0 : s < 0.2 ? 1 : s < 0.45 ? 2 : s < 0.7 ? 3 : 4;
  return (
    <span className="meter" role="img" aria-label={`Kekuatan ingatan ${n} dari 4`} title={`Kekuatan ingatan ${n} dari 4`}>
      {[1, 2, 3, 4].map((k) => (
        <span key={k} className={k <= n ? 'on' : ''} />
      ))}
    </span>
  );
}

/** Top bar for focus screens (tests and practice sessions). */
export function FocusBar({ value, count, onClose, children }: { value: number; count: string; onClose: () => void; children?: ReactNode }) {
  return (
    <header className="focus-bar">
      <button className="icon-btn" aria-label="Tutup" onClick={onClose}>
        <Icon name="close" size={22} />
      </button>
      <Bar value={value} className="grow marker" label="Kemajuan sesi" />
      <span className="focus-count">{count}</span>
      {children}
    </header>
  );
}

export function Confirm({ title, text, yes, no, onYes, onNo }: { title: string; text: string; yes: string; no: string; onYes: () => void; onNo: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="confirm"
      onCancel={(e) => {
        e.preventDefault();
        onNo();
      }}
    >
      <h2>{title}</h2>
      <p>{text}</p>
      <div className="row end">
        <button className="btn ghost" onClick={onYes}>
          {yes}
        </button>
        <button className="btn primary" autoFocus onClick={onNo}>
          {no}
        </button>
      </div>
    </dialog>
  );
}

export function Confetti() {
  return (
    <div className="confetti" aria-hidden>
      {Array.from({ length: 28 }, (_, i) => (
        <span
          key={i}
          className={i % 3 ? '' : 'ink'}
          style={{
            left: `${(i * 37) % 100}%`,
            animationDelay: `${(i % 7) * 0.12}s`,
            animationDuration: `${1.8 + (i % 5) * 0.3}s`,
          }}
        />
      ))}
    </div>
  );
}
