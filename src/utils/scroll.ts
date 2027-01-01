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
