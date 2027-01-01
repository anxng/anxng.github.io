import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { loadPostContent, primePostContent } from './data/posts';
import { legacyPostId, postPath, routeFromLocation } from './utils/postUrl';
import './index.css';

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root not found');

/**
 * Old shared links used `#/post/<id>`. Rewrite them to the clean path before
 * the first render so the address bar and canonical URL agree immediately.
 */
const legacy = legacyPostId(window.location.pathname, window.location.hash);
if (legacy !== null) window.history.replaceState(null, '', postPath(legacy));

/**
 * Prerendered post pages embed the markdown they were rendered from. Priming
 * the cache synchronously lets `PostDetail` paint the full article in its
 * first render rather than flashing a skeleton over the static HTML.
 */
const embedded = document.getElementById('__initial-post');
if (embedded?.textContent) {
  try {
    const data = JSON.parse(embedded.textContent) as { id?: unknown; content?: unknown };
    if (typeof data.id === 'string' && typeof data.content === 'string') {
      primePostContent(data.id, data.content);
    }
  } catch {
    // Malformed inline data is not fatal: the post is fetched normally.
  }
}

const route = routeFromLocation(window.location.pathname, window.location.hash);

/**
 * On a post route, fetch the article chunk and (if it was not embedded) its
 * markdown before mounting. The prerendered HTML is already on screen, so this
 * only avoids the SPA replacing a full article with a skeleton for a frame.
 */
const boot = async () => {
  if (route.kind === 'post') {
    try {
      await Promise.all([
        import('./components/PostDetail'),
        loadPostContent(route.id),
      ]);
    } catch {
      // Let the app render its own error state if loading failed.
    }
  }

  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
};

void boot();
