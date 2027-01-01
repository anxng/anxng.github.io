import React, { memo, useEffect, useRef, useState } from 'react';
import { ChevronDown, ListTree } from 'lucide-react';
import { tableOfContents, type TocEntry } from '../utils/toc';

interface TableOfContentsProps {
  /** Every heading in the post, in document order. */
  headings: TocEntry[];
}

/**
 * Collapsible table of contents for the article body. The headings are
 * extracted from the raw Markdown by the caller (see `PostDetail`), so the
 * table of contents and the anchor ids on the headings come from the same
 * entries and always agree. Renders anchor links, so readers get a quick
 * overview of the main points.
 * Hidden when the post has fewer than two sections — a one-item TOC adds
 * chrome without orientation value.
 */
const TableOfContentsBase: React.FC<TableOfContentsProps> = ({ headings }) => {
  /**
   * Open on a wide screen, folded on a phone.
   *
   * A post can have forty headings. Expanded, that is most of a phone's first
   * screen spent on links rather than on the article, and it is the first thing
   * the browser has to lay out after the body arrives. The button is still the
   * first control in the panel, so opening it costs one tap.
   *
   * `null` means "not resolved yet": on the server (and the first client
   * render) CSS chooses the state with `grid-rows-[0fr] sm:grid-rows-[1fr]`,
   * then the effect snapshots the viewport into a boolean. Prerendered HTML
   * therefore has the same height as the mounted app at every breakpoint and
   * the TOC does not collapse/expand on load.
   */
  const [isOpen, setIsOpen] = useState<boolean | null>(null);

  const entries = tableOfContents(headings);
  const panelRef = useRef<HTMLDivElement>(null);
  const isWideScreen = (): boolean =>
    typeof window !== 'undefined' && window.matchMedia('(min-width: 640px)').matches;

  useEffect(() => {
    if (isOpen !== null) return;
    setIsOpen(isWideScreen());
  }, [isOpen]);

  // The panel is collapsed with `grid-rows-[0fr]`, so its links are still in
  // the DOM. `inert` takes them out of the tab order and the accessibility
  // tree while they are clipped, without giving up the height animation.
  useEffect(() => {
    if (panelRef.current) panelRef.current.inert = !(isOpen ?? isWideScreen());
  }, [isOpen]);

  if (entries.length < 2) return null;

  const panelId = 'article-toc';
  const expanded = isOpen ?? isWideScreen();
  const panelRows =
    isOpen === null
      ? 'grid-rows-[0fr] sm:grid-rows-[1fr]'
      : isOpen
        ? 'grid-rows-[1fr]'
        : 'grid-rows-[0fr]';
  const chevronClass =
    isOpen === null ? 'rotate-0 sm:rotate-180' : isOpen ? 'rotate-180' : 'rotate-0';

  return (
    <nav
      aria-label="Table of contents"
      className="mb-8 overflow-hidden rounded-xl border border-border bg-surface"
    >
      <button
        type="button"
        onClick={() => setIsOpen((value) => !(value ?? isWideScreen()))}
        aria-expanded={expanded}
        aria-controls={panelId}
        className="flex w-full items-center gap-2 px-4 py-2.5 text-left font-mono text-xs text-fg-muted transition-colors duration-150 hover:text-fg"
      >
        <ListTree size={14} strokeWidth={2} aria-hidden="true" className="shrink-0 text-accent" />
        <span className="flex-1">
          contents <span className="text-fg-subtle">· {entries.length}</span>
        </span>
        <ChevronDown
          size={14}
          strokeWidth={2}
          aria-hidden="true"
          className={`shrink-0 transition-transform duration-200 ease-out ${chevronClass}`}
        />
      </button>

      {/* Panel: grid-rows animation, no JS height measurement. */}
      <div
        id={panelId}
        ref={panelRef}
        className={`grid transition-[grid-template-rows] duration-300 ease-out ${panelRows}`}
      >
        <div className="overflow-hidden">
          <ol className="border-t border-border px-4 py-3">
            {entries.map(({ id, text, depth }) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  className={`block rounded px-2 py-1 font-mono text-xs leading-relaxed text-fg-muted transition-colors duration-150 hover:bg-accent/10 hover:text-fg ${
                    depth === 3 ? 'pl-6' : depth === 4 ? 'pl-10' : 'pl-2'
                  }`}
                >
                  <span aria-hidden="true" className="mr-1.5 text-accent/60">
                    {depth === 2 ? '›' : depth === 3 ? '··›' : '····›'}
                  </span>
                  {text}
                </a>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </nav>
  );
};

export const TableOfContents = memo(TableOfContentsBase);
export default TableOfContents;
