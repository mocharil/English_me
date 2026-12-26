import type { FormulaPart, Role, Visual } from '../types';
import { inlineMd } from '../lib/text';
import { Icon } from './Icon';
import { SpeakButton } from './ui';

export const ROLE_LABEL: Record<Role, string> = {
  subject: 'Subjek',
  verb: 'Kata kerja',
  aux: 'Kata bantu',
  object: 'Objek',
  time: 'Waktu',
  neg: 'Negatif',
  question: 'Tanya',
  extra: 'Pelengkap',
};

export function VisualBlock({ v }: { v: Visual }) {
  return (
    <figure className={`visual visual-${v.kind}`}>
      {v.title && <figcaption className="visual-title" dangerouslySetInnerHTML={{ __html: inlineMd(v.title) }} />}
      {v.kind === 'formula' && <Formula parts={v.parts} example={v.example} />}
      {v.kind === 'timeline' && <Timeline events={v.events} />}
      {v.kind === 'table' && <Table headers={v.headers} rows={v.rows} />}
      {v.kind === 'compare' && <Compare pairs={v.pairs} />}
      {v.kind === 'cards' && <Cards items={v.items} />}
      {v.kind === 'scale' && <Scale left={v.left} right={v.right} items={v.items} />}
    </figure>
  );
}

function Formula({ parts, example }: { parts: FormulaPart[]; example?: FormulaPart[] }) {
  const roles = [...new Set([...parts, ...(example ?? [])].map((p) => p.role))];
  const sentence = example?.map((p) => p.text).join(' ');
  return (
    <div className="formula">
      <div className="formula-row">
        {parts.map((p, i) => (
          <span key={i} className="formula-item">
            {i > 0 && <span className="plus">+</span>}
            <span className={`chunk role-${p.role}`}>{p.text}</span>
          </span>
        ))}
      </div>
      {example && (
        <div className="formula-row formula-example">
          {example.map((p, i) => (
            <span key={i} className={`chunk soft role-${p.role}`}>
              {p.text}
            </span>
          ))}
          {sentence && <SpeakButton text={sentence} />}
        </div>
      )}
      <div className="role-legend">
        {roles.map((r) => (
          <span key={r} className={`legend-dot role-${r}`}>
            {ROLE_LABEL[r]}
          </span>
        ))}
      </div>
    </div>
  );
}

// Horizontal positions (%) on the time axis; "now" sits at 62%.
const NOW = 62;
const POS: Record<string, { from: number; to?: number }> = {
  'earlier-past': { from: 12 },
  past: { from: 32 },
  'past-to-now': { from: 26, to: NOW },
  now: { from: NOW },
  'around-now': { from: NOW - 8, to: NOW + 8 },
  repeated: { from: 0 },
  future: { from: 88 },
};

function Timeline({ events }: { events: Extract<Visual, { kind: 'timeline' }>['events'] }) {
  return (
    <div className="timeline">
      <div className="tl-axis-labels">
        <span>Dulu</span>
        <span className="tl-now-label" style={{ left: `${NOW}%` }}>
          Sekarang
        </span>
        <span>Nanti</span>
      </div>
      {events.map((e, i) => {
        const p = POS[e.at] ?? POS.now;
        return (
          <div key={i} className={`tl-lane tl-c${i % 4}`}>
            <div className="tl-track">
              <div className="tl-line" />
              <div className="tl-nowline" style={{ left: `${NOW}%` }} />
              {e.at === 'repeated' ? (
                [10, 24, 38, 52, 66, 80].map((x) => <span key={x} className="tl-dot small" style={{ left: `${x}%` }} />)
              ) : p.to !== undefined ? (
                <span className={`tl-span ${e.at === 'around-now' ? 'wavy' : ''}`} style={{ left: `${p.from}%`, width: `${p.to - p.from}%` }} />
              ) : (
                <span className={`tl-dot ${e.at === 'future' ? 'future' : ''}`} style={{ left: `${p.from}%` }} />
              )}
            </div>
            <div className="tl-text">
              <strong dangerouslySetInnerHTML={{ __html: inlineMd(e.label) }} />
              {e.example && (
                <span className="tl-ex">
                  “{e.example}” <SpeakButton text={e.example} />
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Table({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return (
    <div className="vtable-wrap">
      <table className="vtable">
        <thead>
          <tr>
            {headers.map((h, i) => (
              <th key={i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} dangerouslySetInnerHTML={{ __html: inlineMd(c) }} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Compare({ pairs }: { pairs: { wrong: string; right: string; note?: string }[] }) {
  return (
    <div className="compare">
      {pairs.map((p, i) => (
        <div key={i} className="compare-pair">
          <div className="cmp wrong">
            <span className="cmp-icon" role="img" aria-label="Salah"><Icon name="close" size={14} /></span>
            <span className="cmp-text">{p.wrong}</span>
          </div>
          <div className="cmp right">
            <span className="cmp-icon" role="img" aria-label="Benar"><Icon name="check" size={14} /></span>
            <span className="cmp-text">{p.right}</span>
            <SpeakButton text={p.right} />
          </div>
          {p.note && <div className="cmp-note" dangerouslySetInnerHTML={{ __html: inlineMd(p.note) }} />}
        </div>
      ))}
    </div>
  );
}

function Cards({ items }: { items: { emoji: string; label: string; text: string }[] }) {
  return (
    <div className="use-cards">
      {items.map((it, i) => (
        <div key={i} className="use-card">
          <span className="use-emoji">{it.emoji}</span>
          <strong>{it.label}</strong>
          <span className="use-text" dangerouslySetInnerHTML={{ __html: inlineMd(it.text) }} />
        </div>
      ))}
    </div>
  );
}

function Scale({ left, right, items }: { left: string; right: string; items: { text: string; pos: number }[] }) {
  const sorted = [...items].sort((a, b) => a.pos - b.pos);
  return (
    <div className="scale">
      <div className="scale-ends">
        <span>{left}</span>
        <span>{right}</span>
      </div>
      <div className="scale-bar">
        {sorted.map((it, i) => (
          <span key={i} className="scale-mark" style={{ left: `${Math.min(97, Math.max(3, it.pos))}%` }} />
        ))}
      </div>
      <div className="scale-items">
        {sorted.map((it, i) => (
          <div key={i} className="scale-item">
            <span className="scale-pct" style={{ ['--p' as string]: `${it.pos}%` }}>
              <span className="scale-fill" />
            </span>
            <span dangerouslySetInnerHTML={{ __html: inlineMd(it.text) }} />
          </div>
        ))}
      </div>
    </div>
  );
}
