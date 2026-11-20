/**
 * Scroll helpers.
 *
 * Every scroll is instant, including the reading-mode `j`/`k` motions.
 * `behavior: 'smooth'` looks pleasant for a single jump, but each call starts
 * or restarts an animation: holding `j` restarted the same animation faster
 * than it could progress, so a burst of keypresses moved the page a fraction of
 * the requested distance and kept the compositor busy the whole time. Instant
 * scrolling is what these keys mean in Vim, costs one layout per keypress, and
 * cannot queue.
 */

export const scrollToTop = (): void => window.scrollTo({ top: 0, behavior: 'auto' });

export const scrollToBottom = (): void =>
  window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'auto' });

export const scrollBy = (delta: number): void =>
  window.scrollBy({ top: delta, behavior: 'auto' });

/** Scroll an element into view without yanking the whole page. */
export const revealElement = (
  element: HTMLElement | null | undefined,
  block: ScrollLogicalPosition = 'center',
): void => {
  element?.scrollIntoView({ behavior: 'auto', block });
};

/**
 * Scroll to a heading by id without touching `location.hash`.
 * Post routes live in the fragment (`#/post/<id>`), so a plain `href="#slug"`
 * would replace the route and break share/reload/back — scroll instead and
 * leave the URL intact. `scroll-margin-top` on the prose headings accounts
 * for the sticky header.
 *
 * Retries briefly when the target is not in the DOM yet: the TOC renders as
 * soon as the Markdown string arrives, while the heading elements appear only
 * after the lazy `Markdown` chunk resolves — a click in that window would
 * otherwise silently do nothing.
 */
export const scrollToId = (id: string): void => {
  const target = document.getElementById(id);
  if (target) {
    target.scrollIntoView({ behavior: 'auto', block: 'start' });
    return;
  }
  let attempts = 0;
  const retry = (): void => {
    const late = document.getElementById(id);
    if (late) {
      late.scrollIntoView({ behavior: 'auto', block: 'start' });
      return;
    }
    if (++attempts < 10) requestAnimationFrame(retry);
  };
  requestAnimationFrame(retry);
};
