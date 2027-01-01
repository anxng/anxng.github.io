import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Header } from './components/Header';
import { PostList } from './components/PostList';
import { ArticleSkeleton } from './components/ArticleSkeleton';
import { Footer } from './components/Footer';
import { StatusBar } from './components/StatusBar';
import CategoryBar from './components/CategoryBar';
import { Section } from './components/Section';
import { useKeyboard, type KeyBinding } from './hooks/useKeyboard';
import { useSearch } from './hooks/useSearch';
import { useTheme } from './hooks/useTheme';
import { findPostById, posts } from './data/posts';
import type { PostMeta, SearchResult } from './types';
import {
  revealElement,
  scrollBy,
  scrollToBottom,
  scrollToTop,
} from './utils/scroll';
import { isPlainClick, legacyPostId, postPath, postUrl, routeFromLocation } from './utils/postUrl';
import { applyDocumentMeta, homeSeo, notFoundSeo, postSeo } from './seo';

/**
 * Route- and interaction-only surfaces stay out of the entry chunk: the
 * article view (with comments/related/TOC) and the four dialogs are
 * fetched on first use, then warmed during idle time by the effect in
 * App so opening them never pays download latency.
 */
const PostDetail = lazy(() =>
  import('./components/PostDetail').then((m) => ({ default: m.PostDetail })),
);
const HelpOverlay = lazy(() =>
  import('./components/HelpOverlay').then((m) => ({ default: m.HelpOverlay })),
);
const AboutDialog = lazy(() =>
  import('./components/AboutDialog').then((m) => ({ default: m.AboutDialog })),
);
const SearchDialog = lazy(() =>
  import('./components/SearchDialog').then((m) => ({ default: m.SearchDialog })),
);
const ContactDialog = lazy(() =>
  import('./components/ContactDialog').then((m) => ({ default: m.ContactDialog })),
);

const LINE_SCROLL = 96;

/**
 * Featured is a shelf, not an index: three picks is a curated set you can
 * actually take in. Everything past the third — further featured posts included —
 * falls through to All Articles, so capping the shelf never drops a post.
 */
const FEATURED_LIMIT = 3;

/** Cards shown in All Articles before the rest fold away behind the control. */
const COLLAPSED_COUNT = 5;

/**
 * The route the app is showing.
 *
 * `list` is the landing archive, `post` an article, and `notfound` an
 * unrecognised path or a post id that no longer exists.
 */
type View =
  | { kind: 'list' }
  | { kind: 'post'; post: PostMeta }
  | { kind: 'notfound' };

const viewFromLocation = (): View => {
  const route = routeFromLocation(window.location.pathname, window.location.hash);
  if (route.kind === 'post') {
    const post = findPostById(route.id);
    return post ? { kind: 'post', post } : { kind: 'notfound' };
  }
  return route.kind === 'list' ? { kind: 'list' } : { kind: 'notfound' };
};

function App() {
  const { toggleTheme } = useTheme();
  const {
    term,
    setTerm,
    results,
    isOpen: isSearchOpen,
    isFiltering,
    open: openSearch,
    close: closeSearch,
    reset: resetSearch,
  } = useSearch(posts);

  const [category, setCategory] = useState<string | null>(null);
  const [isCategoriesOpen, setIsCategoriesOpen] = useState(false);
  const [allExpanded, setAllExpanded] = useState(false);
  const [cursor, setCursor] = useState(0);
  /**
   * Read the route during the first render so a deep link paints the article
   * (or the 404) immediately instead of flashing the landing page for a frame.
   * The effect below owns every later URL change (Back/Forward, links).
   */
  const [view, setView] = useState<View>(viewFromLocation);
  const openPost = view.kind === 'post' ? view.post : null;
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [isContactOpen, setIsContactOpen] = useState(false);
  /** Transient confirmation for a key action; see `sharePost`. */
  const [notice, setNotice] = useState('');

  /**
   * Warm the lazy chunks during idle time, after first paint. They stay
   * off the critical path (no entry-chunk parse, no preload contention with
   * fonts/CSS), but by the time a reader opens a post or a dialog — actions
   * that happen seconds into a visit at the earliest — the modules are
   * already in the registry and the open is instant. Imports are deduped
   * by the module registry, so this never double-fetches.
   */
  useEffect(() => {
    const warm = () => {
      void import('./components/PostDetail');
      void import('./components/HelpOverlay');
      void import('./components/AboutDialog');
      void import('./components/SearchDialog');
      void import('./components/ContactDialog');
    };
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(warm, { timeout: 3000 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = setTimeout(warm, 1500);
    return () => clearTimeout(timer);
  }, []);

  /* ---------------------------------------------------------- deep links -- */

  /**
   * The route lives in the real pathname (`/post/<slug>/`), so every post has
   * its own prerendered, indexable URL. In-app navigation pushes that path; the
   * browser's Back/Forward fires `popstate`, which is the only external writer
   * of `view`. Keeping one sync path means the address bar and the rendered
   * article cannot disagree.
   */
  useEffect(() => {
    const syncFromLocation = () => {
      // A legacy `#/post/<id>` fragment can arrive after load too (edited URL,
      // old bookmark in the same tab). Rewrite it to the clean path first.
      const legacy = legacyPostId(window.location.pathname, window.location.hash);
      if (legacy !== null) {
        window.history.replaceState(null, '', postPath(legacy));
      }

      setView((previous) => {
        const next = viewFromLocation();
        if (previous.kind === next.kind) {
          if (previous.kind !== 'post' || next.kind !== 'post') return previous;
          if (previous.post.id === next.post.id) return previous;
        }
        return next;
      });
    };

    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, []);

  const openPostById = useCallback((id: string) => {
    const post = findPostById(id);
    window.history.pushState(null, '', postPath(id));
    setView(post ? { kind: 'post', post } : { kind: 'notfound' });
  }, []);

  const closePost = useCallback(() => {
    // Assigning the root path (with no fragment) clears any section anchor the
    // reader followed inside the article and pushes a real history entry.
    if (window.location.pathname !== '/' || window.location.hash) {
      window.history.pushState(null, '', '/');
    }
    setView({ kind: 'list' });
  }, []);

  const goHome = useCallback(() => {
    if (window.location.pathname !== '/' || window.location.hash) {
      window.history.pushState(null, '', '/');
    }
    setView({ kind: 'list' });
    scrollToTop();
  }, []);

  /** Keep title, description, canonical, Open Graph and JSON-LD in step. */
  useEffect(() => {
    const meta =
      view.kind === 'post'
        ? postSeo(view.post)
        : view.kind === 'notfound'
          ? notFoundSeo()
          : homeSeo();
    applyDocumentMeta(meta);
  }, [view]);

  /* ---------------------------------------------------------------- data -- */

  const filtered = useMemo(
    () =>
      category === null
        ? results
        : results.filter((result) => result.item.categories.includes(category)),
    [results, category],
  );

  /**
   * Curated picks come out of the *filtered* set, not the raw corpus, so a
   * category or a search query never surfaces a featured post that the active
   * filter excluded. Capped at three — see `FEATURED_LIMIT`.
   */
  const featuredResults = useMemo(
    () => filtered.filter((result) => result.item.featured).slice(0, FEATURED_LIMIT),
    [filtered],
  );

  /**
   * Everything the Featured shelf did not claim, in its existing order (newest
   * first, or search rank while searching). Featured posts ranked fourth and
   * beyond land here, which is what keeps "every post appears exactly once" true
   * once the shelf is capped.
   */
  const articleResults = useMemo(() => {
    const onShelf = new Set(featuredResults.map((result) => result.item.id));
    return filtered.filter((result) => !onShelf.has(result.item.id));
  }, [filtered, featuredResults]);

  // The two-block layout only makes sense while browsing the whole archive; once
  // a query or category is active the visitor wants the matching set as one
  // ranked list, so the split collapses.
  const isExploring = category === null && !isFiltering;

  /**
   * The list the cursor walks, in visual order. Featured first, then the rest —
   * which is also the order the two sections render in, so `j`/`k`, `gg`/`G` and
   * the numbered badges stay aligned with what is on screen.
   */
  const visible = useMemo<SearchResult[]>(
    () => (isExploring ? [...featuredResults, ...articleResults] : filtered),
    [articleResults, featuredResults, filtered, isExploring],
  );

  // Derived rather than synchronised with an effect: one fewer render pass and
  // the cursor can never point past the end of a filtered list.
  const safeCursor = visible.length === 0 ? 0 : Math.min(cursor, visible.length - 1);

  const hasFilters = category !== null || isFiltering;

  // The landing page folds All Articles down to `COLLAPSED_COUNT`. The cursor
  // still walks the *whole* archive, so the fold has to yield whenever a cursor
  // motion would land on a card that is not on screen — otherwise `G` silently
  // means "last visible card" instead of "last post".
  const isAllExpanded = isExploring && allExpanded;
  const revealedArticles = useMemo(
    () => (isAllExpanded ? articleResults : articleResults.slice(0, COLLAPSED_COUNT)),
    [articleResults, isAllExpanded],
  );
  const hiddenArticleCount = articleResults.length - revealedArticles.length;

  // Leaving the landing view (search, category filter) resets the fold, so
  // coming back lands on the compact default rather than a fully expanded
  // archive. Adjusting state during render rather than in an effect avoids a
  // commit where the stale `allExpanded` paints against the new view.
  const [wasExploring, setWasExploring] = useState(isExploring);
  if (wasExploring !== isExploring) {
    setWasExploring(isExploring);
    if (!isExploring) setAllExpanded(false);
  }

  // Index of the last card that is actually rendered, i.e. where the fold begins.
  const lastRenderedIndex = featuredResults.length + revealedArticles.length - 1;

  // Where the cursor has to land once All Articles is folded. Computed from the
  // collapsed length, not `lastRenderedIndex` — clamping to the expanded bound
  // would leave the cursor pointing at a card that no longer exists.
  const lastCollapsedIndex = featuredResults.length + COLLAPSED_COUNT - 1;

  const clearFilters = useCallback(() => {
    setCategory(null);
    setIsCategoriesOpen(false);
    resetSearch();
  }, [resetSearch]);

  /* ------------------------------------------------------------ movement -- */

  /**
   * Unfold All Articles if the cursor is about to point past the fold. Called
   * from the motion handlers rather than from an effect on `cursor`, so the fold
   * opens in the same commit as the move and `zz`/`zt`/`zb` always have a card
   * to scroll to.
   */
  const ensureRevealed = useCallback(
    (index: number) => {
      if (index > lastRenderedIndex) setAllExpanded(true);
    },
    [lastRenderedIndex],
  );

  const moveCursor = useCallback(
    (delta: number) => {
      const total = visible.length;
      const from = total === 0 ? 0 : Math.min(cursor, total - 1);
      const next = total === 0 ? 0 : (from + delta + total) % total;
      ensureRevealed(next);
      setCursor(next);
    },
    [cursor, ensureRevealed, visible.length],
  );

  const jumpCursor = useCallback(
    (position: 'first' | 'last') => {
      const next = position === 'first' ? 0 : Math.max(0, visible.length - 1);
      ensureRevealed(next);
      setCursor(next);
    },
    [ensureRevealed, visible.length],
  );

  /**
   * `gg`/`G` and their Home/End aliases: move the cursor to an end of the list
   * *and* take the viewport with it.
   *
   * The scroll has to be driven from here rather than by revealing the cursor,
   * because the cursor row is committed by React after this handler returns —
   * querying `[data-cursor]` now would still find the row the cursor is leaving.
   * Top and bottom of the document need no DOM read, are exact, and are what
   * these keys have always meant in Vim.
   */
  const jumpToEnd = useCallback(
    (position: 'first' | 'last') => {
      jumpCursor(position);
      if (position === 'first') scrollToTop();
      else scrollToBottom();
    },
    [jumpCursor],
  );

  const toggleAllExpanded = useCallback(() => {
    if (isAllExpanded) {
      setAllExpanded(false);
      // Folding must not strand the cursor on a card that no longer exists.
      setCursor((current) => Math.min(current, Math.max(0, lastCollapsedIndex)));
    } else {
      setAllExpanded(true);
    }
  }, [isAllExpanded, lastCollapsedIndex]);

  const openPostDetail = useCallback(
    (post: PostMeta) => {
      // The category bar is hidden while reading; leaving its flag set would make
      // `q`/Escape "close" an invisible panel instead of leaving the post.
      setIsCategoriesOpen(false);
      openPostById(post.id);
    },
    [openPostById],
  );

  const openCursorPost = useCallback(() => {
    const target = visible[safeCursor];
    if (target) openPostDetail(target.item);
  }, [openPostDetail, safeCursor, visible]);

  const openFromSearch = useCallback(
    (post: PostMeta) => {
      closeSearch();
      openPostDetail(post);
    },
    [closeSearch, openPostDetail],
  );

  const revealCursor = useCallback(
    (block: ScrollLogicalPosition) => {
      ensureRevealed(safeCursor);
      revealElement(document.querySelector<HTMLElement>('[data-cursor]'), block);
    },
    [ensureRevealed, safeCursor],
  );

  /* -------------------------------------------------------------- layers -- */

  // Dismiss the topmost layer first: overlays, then drawers, then the post.
  const dismiss = useCallback(() => {
    if (isHelpOpen) return setIsHelpOpen(false);
    if (isAboutOpen) return setIsAboutOpen(false);
    if (isContactOpen) return setIsContactOpen(false);
    if (isSearchOpen) return resetSearch();
    if (isCategoriesOpen) return setIsCategoriesOpen(false);
    if (openPost) return closePost();
    if (view.kind === 'notfound') return goHome();
    if (isFiltering) resetSearch();
  }, [
    goHome,
    isAboutOpen,
    isCategoriesOpen,
    isContactOpen,
    isFiltering,
    isHelpOpen,
    isSearchOpen,
    openPost,
    resetSearch,
    closePost,
    view.kind,
  ]);

  const backToList = useCallback(() => {
    closePost();
    scrollToTop();
  }, [closePost]);

  /* ------------------------------------------------------------- sharing -- */

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 1600);
    return () => clearTimeout(timer);
  }, [notice]);

  /**
   * `yy` — copy a link to the post. The point of the fragment route is that a
   * reader can hand someone the exact article, and this is the only key that
   * gets the URL out of the browser.
   *
   * Failure is reported rather than swallowed. The clipboard is unavailable over
   * plain http and can be denied by permissions or a hostile embedder, and
   * `CodeBlock` can afford to ignore that because its button is visibly still
   * there to press again — a keypress leaves no such trace, so a silent no-op
   * would look exactly like success.
   */
  const sharePost = useCallback(async (post: PostMeta) => {
    try {
      await navigator.clipboard.writeText(postUrl(post.id));
      setNotice('link copied');
    } catch {
      setNotice('copy blocked');
    }
  }, []);

  const shareCursorPost = useCallback(() => {
    const target = visible[safeCursor];
    if (target) void sharePost(target.item);
  }, [safeCursor, sharePost, visible]);

  /* ------------------------------------------------------------ bindings -- */

  const bindings = useMemo<KeyBinding[]>(() => {
    const reading = openPost !== null;
    const list: KeyBinding[] = [
      {
        keys: 'Escape',
        group: 'global',
        description: 'close the topmost panel, or go back',
        primary: true,
        allowInInput: true,
        run: dismiss,
      },
      {
        keys: 'q',
        group: 'global',
        description: 'close the topmost panel, or go back',
        primary: true,
        // Deliberately not `allowInInput`: with it, `q` was swallowed by every
        // text field on the site — it could not be typed into search, a comment
        // or the contact form. Escape still works from inside a field.
        run: dismiss,
      },
      {
        keys: '?',
        group: 'global',
        description: 'toggle this help',
        primary: true,
        run: () => setIsHelpOpen((value) => !value),
      },
      {
        keys: 'd',
        group: 'global',
        description: 'toggle dark / light theme',
        primary: true,
        run: toggleTheme,
      },
      {
        keys: 'i',
        group: 'global',
        description: 'about this site',
        primary: true,
        run: () => setIsAboutOpen(true),
      },
      {
        keys: 'm',
        group: 'global',
        description: 'get in touch',
        primary: true,
        run: () => setIsContactOpen(true),
      },
      {
        keys: '/',
        group: 'search',
        description: 'open the search popup',
        primary: true,
        run: openSearch,
      },
    ];

    // One vocabulary per direction, and it is `j`/`k` plus `gg`/`G` alone.
    //
    // These bindings used to carry a second, overlapping set: `Ctrl-d`/`Ctrl-u`
    // scrolled half a page and `H`/`M`/`L` jumped to the top, middle and bottom
    // of the page. They duplicated movement `j`/`k` already did, and `H` in
    // particular collided with reading mode, where it meant "top of the post"
    // while `G` meant "end of the post" — so the same letter moved the reader in
    // two different directions depending on what was open. Page scrolling is now
    // reachable from the keyboard through the cursor itself: `gg`/`G` move the
    // cursor to the first/last post *and* take the viewport with them (below).

    if (!reading) {
      list.push({
        keys: 'c',
        group: 'view',
        description: 'toggle the category panel',
        primary: true,
        run: () => setIsCategoriesOpen((value) => !value),
      });
    }

    if (reading) {
      list.push(
        {
          keys: 'j',
          group: 'reading',
          description: 'scroll down a line',
          primary: true,
          run: () => scrollBy(LINE_SCROLL),
        },
        {
          keys: 'k',
          group: 'reading',
          description: 'scroll up a line',
          primary: true,
          run: () => scrollBy(-LINE_SCROLL),
        },
        {
          // Reading mode had no `gg` at all: `g` matched no binding, the chord
          // was dropped, and a post could only be escaped upward one line at a
          // time. `gg`/`G` are now top and bottom of the post, mirroring the
          // pair that already exists in the list.
          keys: 'gg',
          group: 'reading',
          description: 'jump to the top of the post',
          primary: true,
          run: scrollToTop,
        },
        {
          keys: 'G',
          group: 'reading',
          description: 'jump to the end of the post',
          primary: true,
          run: scrollToBottom,
        },
        {
          keys: 'yy',
          group: 'reading',
          description: 'copy a link to this post',
          primary: true,
          run: () => {
            if (openPost) void sharePost(openPost);
          },
        },
      );
    } else {
      list.push(
        {
          keys: 'j',
          group: 'navigate',
          description: 'next post',
          primary: true,
          run: () => moveCursor(1),
        },
        {
          keys: 'ArrowDown',
          group: 'navigate',
          description: 'next post',
          run: () => moveCursor(1),
        },
        {
          keys: 'k',
          group: 'navigate',
          description: 'previous post',
          primary: true,
          run: () => moveCursor(-1),
        },
        {
          keys: 'ArrowUp',
          group: 'navigate',
          description: 'previous post',
          run: () => moveCursor(-1),
        },
        {
          keys: 'gg',
          group: 'navigate',
          description: 'first post, top of page',
          primary: true,
          run: () => jumpToEnd('first'),
        },
        {
          keys: 'G',
          group: 'navigate',
          description: 'last post, bottom of page',
          primary: true,
          run: () => jumpToEnd('last'),
        },
        {
          keys: 'Home',
          group: 'navigate',
          description: 'first post, top of page',
          run: () => jumpToEnd('first'),
        },
        {
          keys: 'End',
          group: 'navigate',
          description: 'last post, bottom of page',
          run: () => jumpToEnd('last'),
        },
        {
          keys: 'Enter',
          group: 'navigate',
          description: 'open the post under the cursor',
          primary: true,
          run: openCursorPost,
        },
        {
          keys: 'o',
          group: 'navigate',
          description: 'open the post under the cursor',
          run: openCursorPost,
        },
        {
          keys: 'zz',
          group: 'navigate',
          description: 'centre the post under the cursor',
          run: () => revealCursor('center'),
        },
        {
          keys: 'zt',
          group: 'navigate',
          description: 'put the cursor post at the top',
          run: () => revealCursor('start'),
        },
        {
          keys: 'zb',
          group: 'navigate',
          description: 'put the cursor post at the bottom',
          run: () => revealCursor('end'),
        },
        {
          // Same chord as in reading mode, aimed at whatever the cursor is on:
          // a link worth sharing is usually found while browsing, not only after
          // opening the post.
          keys: 'yy',
          group: 'navigate',
          description: 'copy a link to the post under the cursor',
          run: shareCursorPost,
        },
      );
    }

    return list;
  }, [
    dismiss,
    jumpToEnd,
    moveCursor,
    openCursorPost,
    openPost,
    openSearch,
    revealCursor,
    shareCursorPost,
    sharePost,
    toggleTheme,
  ]);

  /**
   * While a dialog owns the screen, the layer underneath must go quiet. Help,
   * About and Search all focus their panel rather than a text field, so the
   * typing guard in `useKeyboard` never engaged for them: `Enter` opened a post
   * behind the dialog, `c`/`d`/`j`/`k` fired against the page behind it.
   */
  const isOverlayOpen = isHelpOpen || isAboutOpen || isSearchOpen || isContactOpen;

  const overlayBindings = useMemo<KeyBinding[]>(() => {
    const list: KeyBinding[] = [
      {
        keys: 'Escape',
        group: 'global',
        description: 'close the dialog',
        primary: true,
        allowInInput: true,
        run: dismiss,
      },
      {
        keys: 'q',
        group: 'global',
        description: 'close the dialog',
        primary: true,
        run: dismiss,
      },
    ];

    // Only close the help overlay with `?`; opening it on top of About would
    // stack two modals with a single keypress.
    if (isHelpOpen) {
      list.push({
        keys: '?',
        group: 'global',
        description: 'close this help',
        primary: true,
        run: () => setIsHelpOpen(false),
      });
    }

    return list;
  }, [dismiss, isHelpOpen]);

  // The help overlay always renders the *full* table, including the bindings it
  // has just disabled, so it stays a reference rather than a snapshot.
  const { pending } = useKeyboard(isOverlayOpen ? overlayBindings : bindings);

  /* ---------------------------------------------------------------- view -- */

  const heading = isFiltering
    ? `results for “${term.trim()}”`
    : category
      ? category
      : 'latest writing';

  const showSections = isExploring && visible.length > 0;

  return (
    <div className="app-shell flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:border focus:border-accent focus:bg-surface focus:px-3 focus:py-2 focus:font-mono focus:text-sm focus:text-accent"
      >
        Skip to content
      </a>

      <Header
        onHome={goHome}
        onToggleTheme={toggleTheme}
        onOpenSearch={openSearch}
        onOpenHelp={() => setIsHelpOpen(true)}
        onOpenAbout={() => setIsAboutOpen(true)}
        onOpenContact={() => setIsContactOpen(true)}
      />

      {view.kind === 'list' && (
        <CategoryBar
          activeCategory={category}
          onSelectCategory={setCategory}
          isOpen={isCategoriesOpen}
          onToggle={() => setIsCategoriesOpen((value) => !value)}
          resultCount={visible.length}
          resultTotal={posts.length}
        />
      )}

      <main id="main" className="container flex-1 py-6">
        {view.kind === 'notfound' ? (
          <div className="panel mx-auto max-w-xl rounded-xl px-6 py-14 text-center">
            <p className="font-mono text-caption uppercase tracking-[0.14em] text-accent">
              error 404
            </p>
            <h1 className="mt-2 font-display text-display-md text-fg sm:text-display-lg">
              page not found
            </h1>
            <p className="mt-2 font-mono text-xs leading-relaxed text-fg-subtle">
              the post or page you asked for is not here
            </p>
            <a
              href="/"
              onClick={(event) => {
                if (!isPlainClick(event)) return;
                event.preventDefault();
                goHome();
              }}
              className="mt-5 inline-flex items-center rounded-md border border-accent/50 px-3 py-1.5 font-mono text-xs text-accent transition-colors hover:bg-accent/10"
            >
              back to all posts
            </a>
          </div>
        ) : openPost ? (
          <Suspense fallback={<ArticleSkeleton />}>
            <PostDetail post={openPost} onBack={backToList} onOpenPost={openPostDetail} />
          </Suspense>
        ) : (
          <>
            <div className="mb-6 flex items-baseline justify-between gap-4">
              <h1 className="font-display text-display-sm text-fg sm:text-display-md">{heading}</h1>
              <p className="shrink-0 font-mono text-xs text-fg-subtle">
                {visible.length} post{visible.length === 1 ? '' : 's'}
              </p>
            </div>

            {showSections ? (
              <>
                {featuredResults.length > 0 && (
                  <Section title="Featured" count={featuredResults.length}>
                    <PostList
                      posts={featuredResults}
                      query={term}
                      cursorIndex={safeCursor}
                      cursorStart={0}
                      onOpen={openPostDetail}
                      onClearFilters={clearFilters}
                      hasFilters={hasFilters}
                    />
                  </Section>
                )}

                {articleResults.length > 0 && (
                  <Section
                    id="all-articles"
                    title="All Articles"
                    count={articleResults.length}
                  >
                    <PostList
                      posts={revealedArticles}
                      query={term}
                      cursorIndex={safeCursor}
                      cursorStart={featuredResults.length}
                      onOpen={openPostDetail}
                      onClearFilters={clearFilters}
                      hasFilters={hasFilters}
                    />

                    {/* Always rendered once there is something to unfold, so
                        expanding is not a one-way trip down a very long page. */}
                    {articleResults.length > COLLAPSED_COUNT && (
                      <button
                        type="button"
                        onClick={toggleAllExpanded}
                        aria-expanded={isAllExpanded}
                        aria-controls="all-articles"
                        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border py-2.5 font-mono text-xs text-fg-subtle transition-colors duration-150 hover:border-accent/50 hover:bg-accent/5 hover:text-accent"
                      >
                        <ChevronDown
                          size={13}
                          strokeWidth={2}
                          aria-hidden="true"
                          className={`transition-transform duration-200 ${
                            isAllExpanded ? 'rotate-180' : ''
                          }`}
                        />
                        {isAllExpanded
                          ? 'collapse'
                          : `expand · ${hiddenArticleCount} more`}
                      </button>
                    )}
                  </Section>
                )}
              </>
            ) : (
              // Filtered, searching, or nothing to show — `PostList` owns the
              // empty state, including the reset-filters affordance.
              <PostList
                posts={visible}
                query={term}
                cursorIndex={safeCursor}
                onOpen={openPostDetail}
                onClearFilters={clearFilters}
                hasFilters={hasFilters}
              />
            )}
          </>
        )}
      </main>

      {view.kind !== 'post' && <Footer />}

      <StatusBar
        mode={view.kind === 'post' ? 'READ' : view.kind === 'notfound' ? '404' : 'NORMAL'}
        cursor={safeCursor}
        total={visible.length}
        category={category}
        searchTerm={term}
        pending={pending}
        notice={notice}
      />

      {isHelpOpen && (
        <Suspense fallback={null}>
          <HelpOverlay open onClose={() => setIsHelpOpen(false)} bindings={bindings} />
        </Suspense>
      )}

      {isAboutOpen && (
        <Suspense fallback={null}>
          <AboutDialog open onClose={() => setIsAboutOpen(false)} />
        </Suspense>
      )}

      {isContactOpen && (
        <Suspense fallback={null}>
          <ContactDialog open onClose={() => setIsContactOpen(false)} />
        </Suspense>
      )}

      {isSearchOpen && (
        <Suspense fallback={null}>
          <SearchDialog
            open
            term={term}
            onTermChange={setTerm}
            results={filtered}
            onSelect={openFromSearch}
            onClose={closeSearch}
          />
        </Suspense>
      )}
    </div>
  );
}

export default App;