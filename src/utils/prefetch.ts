import { loadPostContent } from '../data/posts';

/**
 * Warm the chunks a post needs before it is opened.
 *
 * The article body is already a small lazy chunk, but the renderer
 * (react-markdown + Prism) is a separate 60 kB download that is only
 * discovered after the click. Hovering a card and tabbing to it are strong
 * signals that the reader is about to open it, so both start the same imports
 * the click would; the module registry then makes the click synchronous.
 *
 * Only mouse hover and keyboard focus call this — a touch `pointerenter` is
 * already the tap, too late to fetch anything, and would just spend bandwidth.
 */
const started = new Set<string>();
let renderer: Promise<unknown> | null = null;

export const prefetchPost = (id: string): void => {
  // One import for the whole session: the browser module registry dedupes it
  // anyway, but this keeps repeat calls from re-entering the loader.
  renderer ??= import('../components/Markdown').catch(() => undefined);

  if (started.has(id)) return;
  started.add(id);
  void loadPostContent(id).catch(() => {
    // A prefetch must never surface an error; opening the post reports it.
  });
};
