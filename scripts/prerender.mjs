#!/usr/bin/env node
/**
 * Turn the Vite client build into a statically addressable blog.
 *
 * `vite build` produces the client shell; `vite build --ssr src/entry-server.tsx`
 * produces the renderer. This script renders every route to real HTML with its
 * own `<title>`, description, canonical URL, Open Graph tags and JSON-LD, then
 * emits `sitemap.xml`, `robots.txt`, an RSS feed and a noindex `404.html`.
 *
 * Route output:
 *   dist/index.html              -> prerendered home
 *   dist/post/<slug>/index.html  -> pristine article page (200 on GitHub Pages)
 *   dist/404.html                -> prerendered not-found, noindex
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const SSR_ENTRY = path.join(ROOT, 'dist-ssr', 'entry-server.js');

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('[prerender] dist/index.html is missing — run vite build first');
  process.exit(1);
}
if (!fs.existsSync(SSR_ENTRY)) {
  console.error('[prerender] dist-ssr/entry-server.js is missing — run the SSR build first');
  process.exit(1);
}

const { getStaticPages, getNotFoundPage, site } = await import(pathToFileURL(SSR_ENTRY).href);

const shell = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
const SEO_BLOCK = /<!-- seo:start -->[\s\S]*?<!-- seo:end -->/;
const ROOT_CONTAINER = /<div id="root"><\/div>/;

if (!SEO_BLOCK.test(shell) || !ROOT_CONTAINER.test(shell)) {
  console.error('[prerender] dist/index.html is missing the SEO or #root marker');
  process.exit(1);
}

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const escapeXml = escapeHtml;

/** Safely serialize JSON for an inline non-executable `<script>` data block. */
const serializeData = (value) =>
  JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');

const renderDocument = (base, page) => {
  // Callback replacements: the article markup and JSON can contain `$&`, `$$`
  // or `$'` (shell snippets, regexes, prices) which a replacement string would
  // otherwise interpret as substitution patterns.
  let html = base.replace(
    SEO_BLOCK,
    () => `<!-- seo:start -->\n    ${page.head}\n    <!-- seo:end -->`,
  );
  html = html.replace(ROOT_CONTAINER, () => `<div id="root">${page.html}</div>`);

  if (page.embeddedPost) {
    const data = serializeData(page.embeddedPost);
    html = html.replace(
      '</body>',
      () => `  <script type="application/json" id="__initial-post">${data}</script>\n  </body>`,
    );
  }
  return html;
};

const outputPathFor = (routePath) => {
  if (routePath === '/') return path.join(DIST, 'index.html');
  const segments = routePath
    .replace(/^\/+|\/+$/g, '')
    .split('/')
    .map((segment) => decodeURIComponent(segment));
  return path.join(DIST, ...segments, 'index.html');
};

const pages = getStaticPages();
let written = 0;

for (const page of pages) {
  const file = outputPathFor(page.path);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, renderDocument(shell, page));
  written += 1;
}

/* ------------------------------------------------------------------ 404 -- */

const notFound = getNotFoundPage();
// githubPagesPlugin copied the shell to 404.html during `vite build`; use it
// so the client bundle is still there to report a missing article in-app.
const notFoundShellPath = path.join(DIST, '404.html');
const notFoundBase = fs.existsSync(notFoundShellPath)
  ? fs.readFileSync(notFoundShellPath, 'utf8')
  : shell;
const notFoundHtml = renderDocument(notFoundBase, notFound);
fs.writeFileSync(notFoundShellPath, notFoundHtml);

/* -------------------------------------------------------------- sitemap -- */

const absolute = (p) => `${site.origin}${p}`;
const sitemapEntries = pages
  .map((page) => {
    const lastmod = page.lastmod ? `\n    <lastmod>${escapeXml(page.lastmod)}</lastmod>` : '';
    return `  <url>\n    <loc>${escapeXml(absolute(page.path))}</loc>${lastmod}\n  </url>`;
  })
  .join('\n');

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapEntries}
</urlset>
`;
fs.writeFileSync(path.join(DIST, 'sitemap.xml'), sitemap);

/* --------------------------------------------------------------- robots -- */

fs.writeFileSync(
  path.join(DIST, 'robots.txt'),
  `User-agent: *\nAllow: /\n\nSitemap: ${absolute('/sitemap.xml')}\n`,
);

/* ----------------------------------------------------------------- feed -- */

const postPages = pages.filter((page) => page.path.startsWith('/post/'));
const latestDate = pages.find((page) => page.lastmod)?.lastmod;
const lastBuildDate = latestDate
  ? new Date(`${latestDate}T00:00:00Z`).toUTCString()
  : new Date().toUTCString();

const feedItems = postPages
  .map((page) => {
    const pubDate = page.lastmod
      ? new Date(`${page.lastmod}T00:00:00Z`).toUTCString()
      : lastBuildDate;
    const link = absolute(page.path);
    return [
      '    <item>',
      `      <title>${escapeXml(page.title)}</title>`,
      `      <link>${escapeXml(link)}</link>`,
      `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
      `      <pubDate>${pubDate}</pubDate>`,
      `      <description>${escapeXml(page.description)}</description>`,
      '    </item>',
    ].join('\n');
  })
  .join('\n');

const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(site.title)}</title>
    <link>${escapeXml(absolute('/'))}</link>
    <description>${escapeXml(site.description)}</description>
    <language>en</language>
    <lastBuildDate>${escapeXml(lastBuildDate)}</lastBuildDate>
    <atom:link href="${escapeXml(absolute('/feed.xml'))}" rel="self" type="application/rss+xml" />
${feedItems}
  </channel>
</rss>
`;
fs.writeFileSync(path.join(DIST, 'feed.xml'), feed);

console.log(
  `[prerender] wrote ${written} page${written === 1 ? '' : 's'}, 404.html, sitemap.xml, robots.txt and feed.xml`,
);
