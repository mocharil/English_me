import type { Badge } from '../lib/badges';
import { Art } from './Art';
import { Bar } from './ui';

export function BadgeCard({ b }: { b: Badge }) {
  const got = b.now >= b.goal;
  const nf = (n: number) => n.toLocaleString('id-ID');
  return (
    <li className={`sheet badge ${got ? 'got' : ''}`}>
      <span className="tile-art">
        <Art name={b.art} size={52} />
      </span>
      <div className="grow">
        <strong>{b.title}</strong>
        <p className="muted">{b.desc}</p>
        {got ? (
          <p className="got-label">Didapat</p>
        ) : (
          <div className="badge-bar">
            <Bar value={b.now / b.goal} className="marker grow" label={b.title} />
            <span className="muted">
              {nf(b.now)} dari {nf(b.goal)}
            </span>
          </div>
        )}
      </div>
    </li>
  );
}

/** Shown on result screens when something was just earned. */
export function NewBadges({ list }: { list: Badge[] }) {
  if (!list.length) return null;
  return (
    <section className="new-badges" aria-label="Badge baru">
      {list.map((b) => (
        <div key={b.id} className="new-badge">
          <Art name={b.art} size={44} />
          <div>
            <small>Badge baru</small>
            <strong>{b.title}</strong>
          </div>
        </div>
      ))}
    </section>
  );
}
