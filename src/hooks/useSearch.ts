import { useCallback, useMemo, useRef, useState } from 'react';
import type { PostMeta, SearchResult } from '../types';
import { buildIndex, searchPosts } from '../utils/search';
import { loadSearchBodies } from '../data/posts';

/**
 * Fuzzy search over metadata and — once search is opened — full post bodies.
 *
 * The metadata index is built once from the build-time manifest and is
 * available immediately. The raw body corpus is a separate chunk fetched the
 * first time search opens, so a reader who never searches pays nothing for it;
 * when it arrives the index is rebuilt and results include content matches
 * with a context snippet.
 */
const ALL: SearchResult[] = [];

type Bodies = Record<string, string>;

export const useSearch = (posts: PostMeta[]) => {
  const [term, setTerm] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [bodies, setBodies] = useState<Bodies | null>(null);
  const requested = useRef(false);

  // The index is built once per corpus/body loading state, not per keystroke.
  const index = useMemo(() => buildIndex(posts, bodies), [posts, bodies]);

  // The corpus is small enough to score synchronously, so the result list
  // never lags the field and no second (deferred) render pass is needed.
  const results = useMemo<SearchResult[]>(() => searchPosts(index, term), [index, term]);

  const loadBodies = useCallback(() => {
    if (requested.current) return;
    requested.current = true;
    loadSearchBodies()
      .then(setBodies)
      .catch(() => {
        // Search still works over metadata if the optional chunk fails.
        requested.current = false;
      });
  }, []);

  const open = useCallback(() => {
    setIsOpen(true);
    loadBodies();
  }, [loadBodies]);

  const close = useCallback(() => setIsOpen(false), []);

  const reset = useCallback(() => {
    setTerm('');
    setIsOpen(false);
  }, []);

  return {
    term,
    setTerm,
    results,
    isOpen,
    isFiltering: term.trim().length > 0,
    open,
    close,
    reset,
    matchCount: term.trim() ? results.length : ALL.length,
  };
};
