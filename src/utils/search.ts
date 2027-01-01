import type { PostMeta, SearchResult } from '../types';

/**
 * Fuzzy search over post metadata and, when the lazy index is loaded, post
 * bodies.
 *
 * This replaces `fuse.js`. Fuse builds a bitap index of every document and
 * every key, keeps it alive for the lifetime of the page, and ships ~12 kB of
 * machinery to do it. The corpus here is a few dozen posts, so a small scorer
 * is cheaper than the library.
 *
 * The scoring below is the same model Fuse uses:
 *
 *  - a query matches a field when the field contains the query with at most
 *    `threshold * query.length` edits (substitutions, insertions, deletions);
 *  - the field's score is `edits / query.length`, so fewer edits rank higher;
 *  - the field's score is raised to the power `weight * norm`, where `norm`
 *    discounts long fields (a match in a long excerpt counts for less than
 *    the same match in a short title);
 *  - a post's score is the product over the fields that matched, and the
 *    posts are ordered by it.
 *
 * Matching is an approximate *substring* match, not a loose subsequence: the
 * query has to appear in the field, near enough.
 */

/**
 * Field weights, in units of "one perfect match on a title".
 *
 * Body text sits below metadata on purpose: a title/excerpt/tag hit is a
 * stronger signal of what the reader wants than a word somewhere in a long
 * article. The low weight plus the length norm keeps a body-only match from
 * outranking a metadata match.
 */
const WEIGHTS = {
  title: 3,
  tags: 2,
  excerpt: 1.5,
  categories: 1,
  content: 1,
} as const;

/** How many edits a match may cost, as a fraction of the query length. */
const THRESHOLD = 0.32;

/** Shortest run that counts as a match. A one-character query matches nothing. */
const MIN_MATCH_LENGTH = 2;

/** One searchable string of a post, with the weight and norm it is scored by. */
interface Field {
  /** Lowercased. */
  value: string;
  /** Field-length discount: the shorter the field, the closer to 1. */
  norm: number;
  weight: number;
}

interface IndexedPost {
  post: PostMeta;
  fields: Field[];
  /** Readable body text, kept for match snippets only. */
  text?: string;
}

/**
 * The field-length discount, `1 / sqrt(tokens)`, rounded to three decimals.
 */
const fieldNorm = (value: string): number => {
  const tokens = value.split(' ').filter(Boolean).length;
  if (tokens === 0) return 0;
  const norm = 1 / Math.pow(tokens, 0.5);
  return Math.round(norm * 1000) / 1000;
};

/** Turn markdown into searchable prose while keeping code content and words. */
export const normalizeMarkdown = (markdown: string): string =>
  markdown
    .replace(/```[^\n]*\n?/g, ' ')
    .replace(/~~~[^\n]*\n?/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[`*_~]/g, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Lowercased copies of the searchable fields.
 *
 * Built once per corpus and kept: lowercasing on every keystroke would
 * allocate more than the search itself.
 */
export const buildIndex = (
  posts: PostMeta[],
  bodies?: Record<string, string> | null,
): IndexedPost[] =>
  posts.map((post) => {
    const fields: Field[] = [];

    const add = (value: string, weight: number): void => {
      if (!value.trim()) return;
      fields.push({ value: value.toLowerCase(), norm: fieldNorm(value), weight });
    };
    add(post.title, WEIGHTS.title);
    add(post.excerpt, WEIGHTS.excerpt);
    for (const tag of post.tags) add(tag, WEIGHTS.tags);
    for (const category of post.categories) add(category, WEIGHTS.categories);

    let text: string | undefined;
    const body = bodies?.[post.id];
    if (body !== undefined) {
      text = normalizeMarkdown(body);
      add(text, WEIGHTS.content);
    }

    return { post, fields, ...(text ? { text } : {}) };
  });

/**
 * Scratch buffers for the edit-distance rows.
 */
let previousRow: number[] = [];
let currentRow: number[] = [];

/**
 * Smallest number of edits that turns some substring of `text` into
 * `pattern`, or `Infinity` when that costs more than `maxDistance`.
 */
const editDistance = (text: string, pattern: string, maxDistance: number): number => {
  const patternLength = pattern.length;
  const textLength = text.length;
  if (patternLength === 0) return 0;
  if (textLength === 0) return patternLength;

  if (previousRow.length < textLength + 1) {
    previousRow = new Array<number>(textLength + 1).fill(0);
    currentRow = new Array<number>(textLength + 1).fill(0);
  }

  previousRow.fill(0, 0, textLength + 1);

  for (let i = 1; i <= patternLength; i++) {
    currentRow[0] = i;
    let best = i;
    const expected = pattern[i - 1];

    for (let j = 1; j <= textLength; j++) {
      const cost = expected === text[j - 1] ? 0 : 1;
      const value = Math.min(
        previousRow[j] + 1,
        currentRow[j - 1] + 1,
        previousRow[j - 1] + cost,
      );
      currentRow[j] = value;
      if (value < best) best = value;
    }

    if (best > maxDistance) return Infinity;

    const swap = previousRow;
    previousRow = currentRow;
    currentRow = swap;
  }

  let best = Infinity;
  for (let j = 0; j <= textLength; j++) {
    if (previousRow[j] < best) best = previousRow[j];
  }
  return best;
};

/**
 * The score of `pattern` against one field, or `null` when it does not match.
 */
const fieldScore = (value: string, pattern: string, maxDistance: number): number | null => {
  if (value === pattern) return 0;

  if (pattern.length < MIN_MATCH_LENGTH) return null;

  const distance = value.includes(pattern) ? 0 : editDistance(value, pattern, maxDistance);
  if (distance > maxDistance) return null;

  return Math.max(0.001, distance / pattern.length);
};

const SNIPPET_RADIUS = 90;

/**
 * A short window of body text around the query, for the result card. Only
 * exact term hits get a snippet: a fuzzy-only hit has no honest substring to
 * highlight.
 */
const buildSnippet = (text: string, pattern: string): string | undefined => {
  const haystack = text.toLowerCase();
  const terms = pattern.split(/\s+/).filter((term) => term.length >= MIN_MATCH_LENGTH);

  let needle = haystack.includes(pattern) ? pattern : undefined;
  if (!needle) {
    for (const term of terms) {
      if (haystack.includes(term)) {
        needle = term;
        break;
      }
    }
  }
  if (!needle) return undefined;

  const at = haystack.indexOf(needle);
  let start = Math.max(0, at - SNIPPET_RADIUS);
  let end = Math.min(text.length, at + needle.length + SNIPPET_RADIUS);

  if (start > 0) {
    const space = text.indexOf(' ', start);
    if (space !== -1 && space < at) start = space + 1;
  }
  if (end < text.length) {
    const space = text.lastIndexOf(' ', end);
    if (space > at) end = space;
  }

  const slice = text.slice(start, end).trim();
  return `${start > 0 ? '…' : ''}${slice}${end < text.length ? '…' : ''}`;
};

/**
 * Posts matching `query`, best first.
 *
 * With no query, the corpus comes back in its own order.
 */
export const searchPosts = (index: IndexedPost[], query: string): SearchResult[] => {
  const pattern = query.trim().toLowerCase();
  if (!pattern) return index.map((entry) => ({ item: entry.post }));

  const maxDistance = Math.floor(THRESHOLD * pattern.length);

  const scored: SearchResult[] = [];
  for (const entry of index) {
    let score = 1;
    let matched = false;

    for (const field of entry.fields) {
      const value = fieldScore(field.value, pattern, maxDistance);
      if (value === null) continue;

      matched = true;
      const base = value === 0 ? Number.EPSILON : value;
      score *= Math.pow(base, field.weight * field.norm);
    }

    if (matched) {
      const snippet = entry.text ? buildSnippet(entry.text, pattern) : undefined;
      scored.push({ item: entry.post, score, ...(snippet ? { snippet } : {}) });
    }
  }

  scored.sort((a, b) => (a.score ?? 0) - (b.score ?? 0));
  return scored;
};
