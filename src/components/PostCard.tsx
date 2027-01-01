import React, { memo, useRef } from 'react';
import type { PostMeta } from '../types';
import { formatIsoDate } from '../utils/format';
import { highlight } from '../utils/highlight';
import { prefetchPost } from '../utils/prefetch';
import { isPlainClick, postPath } from '../utils/postUrl';
import { Calendar, Clock, Folder, Tag } from 'lucide-react';

interface PostCardProps {
  post: PostMeta;
  index: number;
  /** Raw search query; empty when no search is active. */
  query: string;
  /** Body excerpt around a content match, when search matched the article text. */
  snippet?: string;
  isCursor: boolean;
  onOpen: (post: PostMeta) => void;
}

const PostCardBase: React.FC<PostCardProps> = ({
  post,
  index,
  query,
  snippet,
  isCursor,
  onOpen,
}) => {
  const hoverTimer = useRef<number>();

  const cancelHover = () => {
    if (hoverTimer.current !== undefined) {
      window.clearTimeout(hoverTimer.current);
      hoverTimer.current = undefined;
    }
  };

  // A pointer crossing the list should not start a download per card; only a
  // deliberate pause on one does. Keyboard focus is immediate: the reader has
  // already landed on the card.
  const warmOnHover = () => {
    cancelHover();
    hoverTimer.current = window.setTimeout(() => prefetchPost(post.id), 140);
  };

  React.useEffect(() => cancelHover, []);

  return (
    <article
      data-cursor={isCursor || undefined}
      aria-current={isCursor ? 'true' : undefined}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') warmOnHover();
      }}
      onPointerLeave={cancelHover}
      onFocus={() => prefetchPost(post.id)}
      onBlur={cancelHover}
      className={[
        'group relative rounded-xl border bg-surface p-4 sm:p-5',
        'transition-[border-color,background-color,transform,box-shadow] duration-200 ease-out',
        'hover:-translate-y-px hover:shadow-panel',
        isCursor
          ? 'border-accent/70 bg-accent/[0.07] shadow-panel'
          : 'border-border hover:border-accent/40',
      ].join(' ')}
    >
      {/* Cursor rail — the visual equivalent of Neovim's current-line bar. */}
      <span
        aria-hidden="true"
        className={`absolute inset-y-3 left-0 w-0.5 rounded-full bg-accent transition-opacity duration-200 ${
          isCursor ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-caption text-fg-subtle">
        <span className="tabular-nums text-accent">
          {String(index + 1).padStart(2, '0')}
        </span>
        <span className="inline-flex items-center gap-1">
          <Calendar size={11} strokeWidth={1.75} aria-hidden="true" />
          <time dateTime={post.date}>{formatIsoDate(post.date)}</time>
        </span>
        <span className="inline-flex items-center gap-1">
          <Clock size={11} strokeWidth={1.75} aria-hidden="true" />
          {post.readingTime} min
        </span>
        {post.categories.length > 0 && (
          <span className="inline-flex min-w-0 items-center gap-1">
            <Folder size={11} strokeWidth={1.75} aria-hidden="true" />
            <span className="truncate">{post.categories.join(' / ')}</span>
          </span>
        )}
        {post.featured && (
          <span className="ml-auto rounded border border-accent/40 px-1.5 py-0.5 text-micro uppercase tracking-[0.12em] text-accent">
            featured
          </span>
        )}
      </div>

      {/* A real anchor, not a button: crawlers get a followable link to the
          prerendered post page, while plain clicks stay client-side through
          the History API. The `::after` overlay keeps the whole card clickable
          and modified clicks still open in a new tab. */}
      <h2 className="mt-2 font-display text-display-xs leading-tight text-fg sm:text-display-sm">
        <a
          href={postPath(post.id)}
          onClick={(event) => {
            if (!isPlainClick(event)) return;
            event.preventDefault();
            onOpen(post);
          }}
          className="text-left transition-colors duration-150 after:absolute after:inset-0 after:content-[''] hover:text-accent"
        >
          {highlight(post.title, query)}
        </a>
      </h2>

      <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-fg-muted">
        {highlight(post.excerpt, query)}
      </p>

      {snippet && (
        <p className="mt-1.5 line-clamp-2 font-mono text-xs leading-relaxed text-fg-subtle">
          {highlight(snippet, query)}
        </p>
      )}

      {post.tags.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5">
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
    </article>
  );
};

/** Re-renders only when this card's own data or cursor state changes. */
export const PostCard = memo(PostCardBase);

export type { PostCardProps };
