import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Calendar, Clock, Folder, Tag } from 'lucide-react';
import type { PostMeta } from '../types';
import { formatLongDate } from '../utils/format';
import { scrollToTop } from '../utils/scroll';
import { extractHeadings } from '../utils/toc';
import { isPlainClick } from '../utils/postUrl';
import { loadPostContent, peekPostContent } from '../data/posts';
import { Markdown } from './Markdown';
import { Comments } from './Comments';
import { RelatedArticles } from './RelatedArticles';
import { TableOfContents } from './TableOfContents';
import { ArticleSkeleton } from './ArticleSkeleton';

interface PostDetailProps {
  post: PostMeta;
  onBack: () => void;
  /** Opens another post in place — used by the related articles trail. */
  onOpenPost: (post: PostMeta) => void;
}

interface LoadedPost {
  id: string;
  content: string | null;
  error: string | null;
}

export const PostDetail: React.FC<PostDetailProps> = ({ post, onBack, onOpenPost }) => {
  /**
   * Start from the in-memory cache: a prerendered post page embeds its markdown
   * and `main.tsx` primes it before mount, so the article paints in the first
   * render instead of flashing a skeleton over the static HTML. Navigating
   * between posts still loads the next body lazily.
   */
  const [loaded, setLoaded] = useState<LoadedPost>(() => ({
    id: post.id,
    content: peekPostContent(post.id),
    error: null,
  }));

  // The render is derived from the post id, so a just-changed post never shows
  // the previous article's body for a frame while the effect fetches its own.
  const current: LoadedPost =
    loaded.id === post.id
      ? loaded
      : { id: post.id, content: peekPostContent(post.id), error: null };
  const content = current.content;
  const error = current.error;

  /**
   * The post's headings, extracted once from the raw markdown.
   *
   * Both the table of contents and the anchor ids on the rendered headings
   * come from this list, so a TOC entry can never point at an id that is not
   * on the page.
   */
  const headings = useMemo(() => (content ? extractHeadings(content) : []), [content]);

  useEffect(() => {
    let active = true;
    scrollToTop();

    const cached = peekPostContent(post.id);
    if (cached !== null) {
      setLoaded((previous) =>
        previous.id === post.id && previous.content === cached && previous.error === null
          ? previous
          : { id: post.id, content: cached, error: null },
      );
      return;
    }

    setLoaded({ id: post.id, content: null, error: null });

    loadPostContent(post.id)
      .then((markdown) => {
        if (active) setLoaded({ id: post.id, content: markdown, error: null });
      })
      .catch(() => {
        if (active) setLoaded({ id: post.id, content: null, error: 'Could not load this post.' });
      });

    return () => {
      active = false;
    };
  }, [post.id]);

  return (
    <article className="animate-enter pb-10">
      {/* Toolbar */}
      {/* Opaque like the header — this bar scrolls over long articles, so a
          `backdrop-filter` here blurred the whole article every frame. */}
      <div className="sticky top-14 z-30 border-b border-border bg-canvas/95">
        <div className="container flex h-11 items-center gap-3">
          <a
            href="/"
            onClick={(event) => {
              if (!isPlainClick(event)) return;
              event.preventDefault();
              onBack();
            }}
            aria-keyshortcuts="q"
            className="flex items-center gap-1.5 rounded-md border border-border px-2 py-1 font-mono text-xs text-fg-muted transition-colors duration-150 hover:border-accent/50 hover:text-fg"
          >
            <ArrowLeft size={13} strokeWidth={2} aria-hidden="true" />
            posts
            <span className="kbd ml-0.5">q</span>
          </a>
          <span className="truncate font-mono text-caption text-fg-subtle">{post.title}</span>
        </div>
      </div>

      <div className="container max-w-3xl pt-8">
        <header className="mb-8">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-caption text-fg-subtle">
            <span className="inline-flex items-center gap-1">
              <Calendar size={11} strokeWidth={1.75} aria-hidden="true" />
              <time dateTime={post.date}>{formatLongDate(post.date)}</time>
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock size={11} strokeWidth={1.75} aria-hidden="true" />
              {post.readingTime} min read
            </span>
            {post.categories.length > 0 && (
              <span className="inline-flex items-center gap-1">
                <Folder size={11} strokeWidth={1.75} aria-hidden="true" />
                {post.categories.join(' / ')}
              </span>
            )}
            {post.featured && (
              <span className="rounded border border-accent/40 px-1.5 py-0.5 text-micro uppercase tracking-[0.12em] text-accent">
                featured
              </span>
            )}
          </div>

          <h1 className="mt-3 font-display text-display-lg leading-[1.1] text-fg sm:text-display-xl">
            {post.title}
          </h1>

          <p className="mt-3 border-l-2 border-accent/50 pl-3 text-sm leading-relaxed text-fg-muted">
            {post.excerpt}
          </p>

          {post.tags.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-1.5">
              {post.tags.map((tag) => (
                <li
                  key={tag}
                  className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5 font-mono text-caption text-fg-subtle"
                >
                  <Tag size={9} strokeWidth={2} aria-hidden="true" />
                  {tag}
                </li>
              ))}
            </ul>
          )}
        </header>

        {/* Body */}
        {error ? (
          <p className="rounded-lg border border-border bg-surface px-4 py-6 text-center font-mono text-sm text-fg-muted">
            {error}
          </p>
        ) : content === null ? (
          <ArticleSkeleton />
        ) : (
          <>
            <TableOfContents headings={headings} />
            <Markdown content={content} headings={headings} />
          </>
        )}

        {/* Before the comment section, not after it: this is still part of
            reading the post, where the visitor wants somewhere to go next. */}
        <RelatedArticles post={post} onOpen={onOpenPost} />

        <section className="mt-14">
          <h2 className="mb-3 font-display text-display-sm text-fg sm:text-display-md">comments</h2>
          <Comments term={post.id} />
        </section>

        <footer className="mt-12 border-t border-border pt-6">
          <a
            href="/"
            onClick={(event) => {
              if (!isPlainClick(event)) return;
              event.preventDefault();
              onBack();
            }}
            className="font-mono text-xs text-fg-subtle transition-colors hover:text-accent"
          >
            ← back to all posts
          </a>
        </footer>
      </div>
    </article>
  );
};
