import { renderToStaticMarkup } from 'react-dom/server';
import { ChevronDown } from 'lucide-react';
import { postBodies } from 'virtual:posts-content';
import { posts, primePostContent } from './data/posts';
import { CategoryBar } from './components/CategoryBar';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { PostDetail } from './components/PostDetail';
import { PostList } from './components/PostList';
import { Section } from './components/Section';
import { StatusBar } from './components/StatusBar';
import {
  homeSeo,
  notFoundSeo,
  postSeo,
  seoHeadHtml,
  SITE_AUTHOR,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_ORIGIN,
  SITE_TITLE,
} from './seo';
import type { PostMeta } from './types';
import { postPath } from './utils/postUrl';

export const site = {
  origin: SITE_ORIGIN,
  name: SITE_NAME,
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  author: SITE_AUTHOR,
};

export interface StaticPage {
  /** Site-relative URL, or `/` for the home page. */
  path: string;
  /** Markup for `#root`. */
  html: string;
  /** Route-specific tags for the SEO placeholder in `index.html`. */
  head: string;
  title: string;
  description: string;
  /** ISO date used as `<lastmod>` in the sitemap and pubDate in the feed. */
  lastmod?: string;
  /** Raw markdown embedded in a post page so the client paints it synchronously. */
  embeddedPost?: { id: string; content: string };
}

const noop = (): void => {};

const FEATURED_LIMIT = 3;
const COLLAPSED_COUNT = 5;

const skipLink = (
  <a
    href="#main"
    className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:border focus:border-accent focus:bg-surface focus:px-3 focus:py-2 focus:font-mono focus:text-sm focus:text-accent"
  >
    Skip to content
  </a>
);

const header = (
  <Header
    onHome={noop}
    onToggleTheme={noop}
    onOpenSearch={noop}
    onOpenHelp={noop}
    onOpenAbout={noop}
    onOpenContact={noop}
  />
);

const renderHome = (): string => {
  const featured = posts.filter((post) => post.featured).slice(0, FEATURED_LIMIT);
  const shelf = new Set(featured.map((post) => post.id));
  const rest = posts.filter((post) => !shelf.has(post.id));
  const revealed = rest.slice(0, COLLAPSED_COUNT);
  const hiddenCount = rest.length - revealed.length;

  const toResults = (list: PostMeta[]) => list.map((item) => ({ item }));

  return renderToStaticMarkup(
    <div className="app-shell flex min-h-dvh flex-col">
      {skipLink}
      {header}
      <CategoryBar
        activeCategory={null}
        onSelectCategory={noop}
        isOpen={false}
        onToggle={noop}
        resultCount={posts.length}
        resultTotal={posts.length}
      />

      <main id="main" className="container flex-1 py-6">
        <div className="mb-6 flex items-baseline justify-between gap-4">
          <h1 className="font-display text-display-sm text-fg sm:text-display-md">
            latest writing
          </h1>
          <p className="shrink-0 font-mono text-xs text-fg-subtle">
            {posts.length} post{posts.length === 1 ? '' : 's'}
          </p>
        </div>

        {featured.length > 0 && (
          <Section title="Featured" count={featured.length}>
            <PostList
              posts={toResults(featured)}
              query=""
              cursorIndex={0}
              cursorStart={0}
              onOpen={noop}
              onClearFilters={noop}
              hasFilters={false}
            />
          </Section>
        )}

        {rest.length > 0 && (
          <Section id="all-articles" title="All Articles" count={rest.length}>
            <PostList
              posts={toResults(revealed)}
              query=""
              cursorIndex={0}
              cursorStart={featured.length}
              onOpen={noop}
              onClearFilters={noop}
              hasFilters={false}
            />

            {rest.length > COLLAPSED_COUNT && (
              <button
                type="button"
                aria-expanded={false}
                aria-controls="all-articles"
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border py-2.5 font-mono text-xs text-fg-subtle transition-colors duration-150 hover:border-accent/50 hover:bg-accent/5 hover:text-accent"
              >
                <ChevronDown
                  size={13}
                  strokeWidth={2}
                  aria-hidden="true"
                  className="transition-transform duration-200"
                />
                expand · {hiddenCount} more
              </button>
            )}
          </Section>
        )}
      </main>

      <Footer />

      <StatusBar
        mode="NORMAL"
        cursor={0}
        total={posts.length}
        category={null}
        searchTerm=""
        pending=""
        notice=""
      />
    </div>,
  );
};

const renderPost = (post: PostMeta): string => {
  const body = postBodies[post.id];
  if (typeof body === 'string') primePostContent(post.id, body);

  return renderToStaticMarkup(
    <div className="app-shell flex min-h-dvh flex-col">
      {skipLink}
      {header}
      <main id="main" className="container flex-1 py-6">
        <PostDetail post={post} onBack={noop} onOpenPost={noop} />
      </main>
      <StatusBar
        mode="READ"
        cursor={0}
        total={posts.length}
        category={null}
        searchTerm=""
        pending=""
        notice=""
      />
    </div>,
  );
};

const renderNotFound = (): string =>
  renderToStaticMarkup(
    <div className="app-shell flex min-h-dvh flex-col">
      {skipLink}
      {header}
      <main id="main" className="container flex-1 py-6">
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
            className="mt-5 inline-flex items-center rounded-md border border-accent/50 px-3 py-1.5 font-mono text-xs text-accent transition-colors hover:bg-accent/10"
          >
            back to all posts
          </a>
        </div>
      </main>
      <Footer />
      <StatusBar
        mode="404"
        cursor={0}
        total={posts.length}
        category={null}
        searchTerm=""
        pending=""
        notice=""
      />
    </div>,
  );

/** Every statically prerendered page, home first. */
export const getStaticPages = (): StaticPage[] => {
  const latest = posts[0]?.date;

  const home: StaticPage = {
    path: '/',
    html: renderHome(),
    head: seoHeadHtml(homeSeo()),
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    ...(latest ? { lastmod: latest } : {}),
  };

  const postPages: StaticPage[] = posts.map((post) => ({
    path: postPath(post.id),
    html: renderPost(post),
    head: seoHeadHtml(postSeo(post)),
    title: post.title,
    description: post.excerpt,
    ...(post.date ? { lastmod: post.date } : {}),
    ...(typeof postBodies[post.id] === 'string'
      ? { embeddedPost: { id: post.id, content: postBodies[post.id] } }
      : {}),
  }));

  return [home, ...postPages];
};

export const getNotFoundPage = (): StaticPage => {
  const seo = notFoundSeo();
  return {
    path: '/404.html',
    html: renderNotFound(),
    head: seoHeadHtml(seo),
    title: seo.title,
    description: seo.description,
  };
};
