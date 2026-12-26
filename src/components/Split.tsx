import type { ReactNode } from 'react';

/** Full-width focus layout: what to look at on the left, what to do on the right. Stacks on small screens. */
export function Split({ ask, children, className = '' }: { ask: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={`split ${className}`}>
      <div className="ask">{ask}</div>
      <div className="work">{children}</div>
    </div>
  );
}
