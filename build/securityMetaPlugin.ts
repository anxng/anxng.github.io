import type { Plugin } from 'vite'

/**
 * GitHub Pages cannot set response headers, so the only way to ship a
 * Content-Security-Policy is a `<meta>` tag. Inject it at build time only:
 * the dev server needs inline scripts and a WebSocket for HMR, which the
 * production policy deliberately forbids.
 *
 * `frame-ancestors` is not supported in meta tags and is left out; GitHub
 * Pages does not offer a header slot for it either.
 */
const CSP = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "script-src 'self' https://giscus.app https://www.google.com https://www.gstatic.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self'",
  "connect-src 'self' https://formspree.io https://giscus.app https://www.google.com https://www.gstatic.com",
  "frame-src 'self' https://giscus.app https://www.google.com https://recaptcha.google.com",
  "form-action 'self' https://formspree.io",
  "manifest-src 'self'",
].join('; ')

export function securityMetaPlugin(): Plugin {
  return {
    name: 'anxng:security-meta',
    apply: 'build',
    transformIndexHtml(html) {
      const meta = [
        '<meta name="referrer" content="strict-origin-when-cross-origin" />',
        `<meta http-equiv="Content-Security-Policy" content="${CSP}" />`,
      ].join('\n    ')

      return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    ${meta}`)
    },
  }
}
