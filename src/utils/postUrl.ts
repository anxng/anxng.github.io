/**
 * Post links are real paths (`/post/<slug>/`), not fragments.
 *
 * A fragment (`#/post/<slug>`) is never sent to the server and search engines
 * treat every fragment of a page as the same URL, so hash routes are invisible
 * to indexing. Clean paths get their own prerendered HTML document, canonical
 * URL and sitemap entry while still being navigated client-side with the
 * History API — the keyboard-first SPA behaviour is unchanged.
 *
 * Older `#/post/<slug>` links are still recognised and rewritten to the path
 * form on load, so previously shared links keep working.
 */

const POST_PATH = /^\/post\/([^/]+)$/;
const LEGACY_POST_HASH = /^#\/post\/(.+)$/;

/**
 * What the current URL means.
 *
 * `other` is an unrecognised path; callers render a 404 rather than silently
 * treating it as the home page.
 */
export type Route =
  | { kind: 'post'; id: string }
  | { kind: 'list' }
  | { kind: 'other' };

const safeDecode = (value: string): string => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

/** Site-relative path for a post, with a trailing slash for directory index hosting. */
export const postPath = (id: string): string => `/post/${encodeURIComponent(id)}/`;

const normalizePath = (pathname: string): string => {
  let path = pathname || '/';
  if (path.length > 1) path = path.replace(/\/+$/, '');
  if (path === '/index.html' || path === '') return '/';
  return path;
};

/**
 * The old fragment route, or `null` when the URL is not a legacy post link.
 * Only a root path is treated as legacy: a path route always wins.
 */
export const legacyPostId = (pathname: string, hash: string): string | null => {
  if (normalizePath(pathname) !== '/') return null;
  const match = LEGACY_POST_HASH.exec(hash);
  if (!match) return null;
  return safeDecode(match[1]);
};

export const routeFromLocation = (pathname: string, hash: string): Route => {
  const path = normalizePath(pathname);

  if (path === '/') {
    const legacy = legacyPostId(pathname, hash);
    return legacy !== null ? { kind: 'post', id: legacy } : { kind: 'list' };
  }

  const match = POST_PATH.exec(path);
  if (match) return { kind: 'post', id: safeDecode(match[1]) };

  return { kind: 'other' };
};

/**
 * Absolute URL for a post, for the clipboard and canonical tags.
 *
 * Built from `origin` + path rather than `href` so any hash or query the
 * reader is currently sitting on is dropped instead of being baked into a link
 * that is supposed to point at a post.
 */
export const postUrl = (id: string): string => {
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  return `${origin}${postPath(id)}`;
};

/**
 * Whether a click on an in-app anchor should be handled by the SPA rather than
 * the browser. Modified clicks (new tab, copy link, etc.) and non-primary
 * buttons stay native so the prerendered static page loads normally.
 */
export const isPlainClick = (event: {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented?: boolean;
}): boolean =>
  event.button === 0 &&
  !event.metaKey &&
  !event.ctrlKey &&
  !event.shiftKey &&
  !event.altKey &&
  !event.defaultPrevented;
