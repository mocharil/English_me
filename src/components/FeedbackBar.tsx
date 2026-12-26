import type { ReactNode } from 'react';
import { useHotkeys } from '../lib/keys';
import { miniMarkdown } from '../lib/text';
import { Mascot, type Pose } from './Art';
import { Kbd, SpeakButton } from './ui';

export type Tone = 'ok' | 'bad' | 'neutral';

/** Result of an answer, fixed to the bottom of the screen so "Lanjut" is always in the same place. */
export function FeedbackBar({
  tone,
  title,
  answer,
  answerView,
  note,
  explanation,
  next = 'Lanjut',
  pose,
  onNext,
}: {
  tone: Tone;
  title: string;
  answer?: string;
  answerView?: ReactNode;
  note?: string;
  explanation?: string;
  next?: string;
  pose?: Pose; // the mascot, on screens too small to show it next to the question
  onNext: () => void;
}) {
  useHotkeys({ Enter: onNext });
  return (
    <div className={`feedback ${tone}`} role="status">
      <div className="fb-inner">
        {pose && <Mascot pose={pose} size={58} className="fb-mascot" />}
        <div className="fb-text">
          <div className="fb-title">{title}</div>
          {answer && (
            <div className="fb-answer">
              <span>
                Jawaban: <strong>{answerView ?? answer}</strong>
              </span>
              {/[a-z]/i.test(answer) && <SpeakButton text={answer} />}
            </div>
          )}
          {note && <div>{note}</div>}
          {explanation && <div className="fb-expl" dangerouslySetInnerHTML={{ __html: miniMarkdown(explanation) }} />}
        </div>
        <button className="btn primary" autoFocus onClick={onNext}>
          {next} <Kbd>Enter</Kbd>
        </button>
      </div>
    </div>
  );
}

/** Answer rows with number-key shortcuts, shared by exercises, quizzes and the level test. */
export function Options({
  options,
  picked,
  answer,
  reveal,
  locked,
  unsure,
  onPick,
}: {
  options: string[];
  picked: number | null;
  answer: number;
  reveal: boolean; // show which one is right
  locked: boolean;
  unsure?: string; // label for an "I don't know" row (reported as -1)
  onPick: (i: number) => void;
}) {
  const keys: Record<string, () => void> = {};
  options.forEach((_, i) => {
    keys[String(i + 1)] = () => onPick(i);
  });
  if (unsure) keys[String(options.length + 1)] = () => onPick(-1);
  useHotkeys(keys, !locked);

  const row = (i: number, label: string, key: number) => {
    const state = reveal ? (i === answer ? 'right' : i === picked ? 'wrong' : '') : i === picked ? 'selected' : '';
    return (
      <button key={i} type="button" className={`option ${state} ${i < 0 ? 'unsure' : ''}`} disabled={locked} aria-pressed={i === picked} onClick={() => onPick(i)}>
        <Kbd>{key}</Kbd>
        <span className="grow">{label}</span>
        {state === 'right' && <span className="opt-state">Benar</span>}
        {state === 'wrong' && <span className="opt-state">Jawabanmu</span>}
      </button>
    );
  };
  return (
    <div className="options">
      {options.map((o, i) => row(i, o, i + 1))}
      {unsure && row(-1, unsure, options.length + 1)}
    </div>
  );
}
