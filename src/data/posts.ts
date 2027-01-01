import manifest, { loadPostContent as loadRawPostContent } from 'virtual:posts-manifest';
import type { CategoryCount, PostMeta } from '../types';

/**
 * Post metadata, newest first, resolved at build time by `build/postsPlugin.ts`.
 * Only the front matter lives in the initial bundle — post bodies are separate
 * chunks (see `loadPostContent`).
 */
export const posts: PostMeta[] = manifest;

/**
 * Post bodies already fetched or handed over by a prerendered page.
 *
 * Static post pages embed the markdown they were rendered from, and `main.tsx`
 * primes this cache before React mounts. That lets `PostDetail` paint the
 * article synchronously on a deep link instead of replacing the prerendered
 * article with a loading skeleton for a frame.
 */
const contentCache = new Map<string, string>();

/** Markdown for a post if it is already in memory, otherwise `null`. */
export const peekPostContent = (id: string): string | null => contentCache.get(id) ?? null;

/** Store a post body before render so the first read is synchronous. */
export const primePostContent = (id: string, content: string): void => {
  contentCache.set(id, content);
};

/** Lazily load the markdown body of a single post. */
export const loadPostContent = (id: string): Promise<string> => {
  const cached = contentCache.get(id);
  if (cached !== undefined) return Promise.resolve(cached);

  return loadRawPostContent(id).then((content) => {
    contentCache.set(id, content);
    return content;
  });
};

/**
 * Raw markdown of every post, for the on-demand full-text search index.
 *
 * Dynamic import so the body corpus stays out of the initial bundle and is
 * fetched only when a reader opens search.
 */
export const loadSearchBodies = (): Promise<Record<string, string>> =>
  import('virtual:posts-content').then((module) => module.postBodies);

/**
 * Look up a post by id.
 *
 * Returns `null` for a miss: a shared URL can name a post that no longer
 * exists, and that has to be distinguishable from a real result.
 */
export const findPostById = (id: string): PostMeta | null =>
  posts.find((post) => post.id === id) ?? null;

/**
 * Category -> post count, sorted by name. Computed once at module scope so it
 * costs nothing per render.
 */
export const categories: CategoryCount[] = (() => {
  const counts = new Map<string, number>();
  for (const post of posts) {
    for (const category of post.categories) {
      counts.set(category, (counts.get(category) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => a.name.localeCompare(b.name));
})();
