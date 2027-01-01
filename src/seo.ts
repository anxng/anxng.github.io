import type { PostMeta } from './types';
import { postPath } from './utils/postUrl';

export const SITE_ORIGIN = 'https://anxng.github.io';
export const SITE_NAME = 'anxng';
export const SITE_TITLE = 'anxng — terminal tech blog';
export const SITE_DESCRIPTION =
  'anxng writes about development, Neovim, containers and systems work — a keyboard-first, terminal-inspired tech blog.';
export const SITE_AUTHOR = 'anxng';
export const SITE_KEYWORDS =
  'programming, terminal, neovim, vim, devops, containers, kubernetes, backend, systems, anxng';

export interface SeoMeta {
  title: string;
  description: string;
  canonical: string;
  keywords?: string;
  robots?: string;
  type: 'website' | 'article';
  publishedTime?: string;
  section?: string;
  tags?: string[];
  jsonLd: Record<string, unknown>;
}

const absolute = (path: string): string =>
  `${SITE_ORIGIN}${path.startsWith('/') ? path : `/${path}`}`;

const isoDateTime = (date: string): string => {
  const value = /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00Z` : date;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? date : parsed.toISOString();
};

const person = {
  '@type': 'Person',
  name: SITE_AUTHOR,
  url: `${SITE_ORIGIN}/`,
};

export const homeSeo = (): SeoMeta => ({
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  canonical: `${SITE_ORIGIN}/`,
  keywords: SITE_KEYWORDS,
  type: 'website',
  jsonLd: {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${SITE_ORIGIN}/#website`,
        name: SITE_NAME,
        alternateName: 'anxng tech blog',
        url: `${SITE_ORIGIN}/`,
        description: SITE_DESCRIPTION,
        inLanguage: 'en',
        publisher: { '@id': `${SITE_ORIGIN}/#person` },
      },
      {
        '@type': 'Person',
        '@id': `${SITE_ORIGIN}/#person`,
        name: SITE_AUTHOR,
        url: `${SITE_ORIGIN}/`,
        sameAs: [
          'https://github.com/anxng',
          'https://bsky.app/profile/anxng.bsky.social',
          'https://hachyderm.io/@anxng',
        ],
      },
      {
        '@type': 'Blog',
        '@id': `${SITE_ORIGIN}/#blog`,
        name: SITE_TITLE,
        url: `${SITE_ORIGIN}/`,
        description: SITE_DESCRIPTION,
        inLanguage: 'en',
        publisher: { '@id': `${SITE_ORIGIN}/#person` },
      },
    ],
  },
});

export const postSeo = (post: PostMeta): SeoMeta => {
  const url = absolute(postPath(post.id));
  const description = post.excerpt.trim() || `${post.title} — article on ${SITE_NAME}.`;
  const published = isoDateTime(post.date);
  const keywords = [...post.tags, ...post.categories].filter(Boolean).join(', ');

  return {
    title: `${post.title} — ${SITE_NAME}`,
    description,
    canonical: url,
    ...(keywords ? { keywords } : {}),
    type: 'article',
    publishedTime: published,
    ...(post.categories[0] ? { section: post.categories[0] } : {}),
    ...(post.tags.length > 0 ? { tags: post.tags } : {}),
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'BlogPosting',
          '@id': `${url}#article`,
          headline: post.title,
          description,
          url,
          mainEntityOfPage: { '@type': 'WebPage', '@id': url },
          datePublished: published,
          dateModified: published,
          inLanguage: 'en',
          author: person,
          publisher: person,
          ...(keywords ? { keywords } : {}),
          ...(post.categories.length > 0 ? { articleSection: post.categories } : {}),
          isPartOf: { '@id': `${SITE_ORIGIN}/#blog` },
        },
        {
          '@type': 'BreadcrumbList',
          '@id': `${url}#breadcrumb`,
          itemListElement: [
            {
              '@type': 'ListItem',
              position: 1,
              name: 'Home',
              item: `${SITE_ORIGIN}/`,
            },
            {
              '@type': 'ListItem',
              position: 2,
              name: post.title,
              item: url,
            },
          ],
        },
      ],
    },
  };
};

export const notFoundSeo = (): SeoMeta => ({
  title: `Page not found — ${SITE_NAME}`,
  description: 'The page you requested does not exist on anxng.',
  canonical: `${SITE_ORIGIN}/404.html`,
  robots: 'noindex, follow',
  type: 'website',
  jsonLd: {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: `Page not found — ${SITE_NAME}`,
    url: `${SITE_ORIGIN}/404.html`,
  },
});

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** Serialise JSON-LD safely for an inline <script> data block. */
const serializeJsonLd = (value: Record<string, unknown>): string =>
  JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');

/**
 * Full route-specific head markup. `index.html` carries the default tags
 * between `<!-- seo:start -->` and `<!-- seo:end -->`; the prerender step
 * swaps that block per page.
 */
export const seoHeadHtml = (meta: SeoMeta): string => {
  const esc = escapeHtml;
  const tags: string[] = [
    `<title>${esc(meta.title)}</title>`,
    `<meta name="description" content="${esc(meta.description)}" />`,
  ];

  if (meta.keywords) tags.push(`<meta name="keywords" content="${esc(meta.keywords)}" />`);
  if (meta.robots) tags.push(`<meta name="robots" content="${esc(meta.robots)}" />`);
  tags.push(
    `<link rel="canonical" href="${esc(meta.canonical)}" />`,
    `<meta property="og:type" content="${meta.type}" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:title" content="${esc(meta.title)}" />`,
    `<meta property="og:description" content="${esc(meta.description)}" />`,
    `<meta property="og:url" content="${esc(meta.canonical)}" />`,
    `<meta property="og:locale" content="en_US" />`,
    `<meta name="twitter:card" content="summary" />`,
    `<meta name="twitter:title" content="${esc(meta.title)}" />`,
    `<meta name="twitter:description" content="${esc(meta.description)}" />`,
  );

  if (meta.type === 'article') {
    if (meta.publishedTime) {
      tags.push(`<meta property="article:published_time" content="${esc(meta.publishedTime)}" />`);
    }
    tags.push(`<meta property="article:author" content="${SITE_AUTHOR}" />`);
    if (meta.section) tags.push(`<meta property="article:section" content="${esc(meta.section)}" />`);
    for (const tag of meta.tags ?? []) {
      tags.push(`<meta property="article:tag" content="${esc(tag)}" />`);
    }
  }

  tags.push(
    `<script type="application/ld+json" id="route-jsonld">${serializeJsonLd(meta.jsonLd)}</script>`,
  );

  return tags.join('\n    ');
};

const setMeta = (attribute: 'name' | 'property', key: string, content: string | null): void => {
  const existing = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (content === null) {
    existing?.remove();
    return;
  }
  if (existing) {
    existing.setAttribute('content', content);
    return;
  }
  const element = document.createElement('meta');
  element.setAttribute(attribute, key);
  element.setAttribute('content', content);
  document.head.appendChild(element);
};

/**
 * Keep the head in sync during client-side navigation. Prerendered pages
 * already ship these tags; this only matters after the SPA navigates without a
 * full page load (including Back/Forward).
 */
export const applyDocumentMeta = (meta: SeoMeta): void => {
  if (typeof document === 'undefined') return;

  document.title = meta.title;
  setMeta('name', 'description', meta.description);
  setMeta('name', 'keywords', meta.keywords ?? null);
  setMeta('name', 'robots', meta.robots ?? null);

  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.rel = 'canonical';
    document.head.appendChild(canonical);
  }
  canonical.href = meta.canonical;

  setMeta('property', 'og:type', meta.type);
  setMeta('property', 'og:title', meta.title);
  setMeta('property', 'og:description', meta.description);
  setMeta('property', 'og:url', meta.canonical);
  setMeta('name', 'twitter:title', meta.title);
  setMeta('name', 'twitter:description', meta.description);

  document.head
    .querySelectorAll('meta[property^="article:"]')
    .forEach((element) => element.remove());

  if (meta.type === 'article') {
    if (meta.publishedTime) {
      setMeta('property', 'article:published_time', meta.publishedTime);
    }
    setMeta('property', 'article:author', SITE_AUTHOR);
    if (meta.section) setMeta('property', 'article:section', meta.section);
    for (const tag of meta.tags ?? []) {
      setMeta('property', 'article:tag', tag);
    }
  }

  let jsonLd = document.getElementById('route-jsonld');
  if (!jsonLd) {
    jsonLd = document.createElement('script');
    jsonLd.id = 'route-jsonld';
    jsonLd.setAttribute('type', 'application/ld+json');
    document.head.appendChild(jsonLd);
  }
  jsonLd.textContent = JSON.stringify(meta.jsonLd);
};
