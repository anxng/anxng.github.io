import React, { type ReactNode } from 'react';

/** A titled block of the landing page (Featured, All Articles). */
export const Section: React.FC<{
  title: string;
  count: number;
  id?: string;
  children: ReactNode;
}> = ({ title, count, id, children }) => (
  <section className="mb-12 last:mb-0">
    <div className="mb-4 flex items-baseline justify-between gap-4">
      <h2 className="font-display text-display-sm text-fg sm:text-display-md">{title}</h2>
      <p className="shrink-0 font-mono text-xs text-fg-subtle">
        {count} post{count === 1 ? '' : 's'}
      </p>
    </div>
    {/* The fold control lives inside the section, so the region it controls is
        the list itself rather than the wrapper. */}
    <div id={id}>{children}</div>
  </section>
);
