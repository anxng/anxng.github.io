// Resolve the theme before first paint so there is never a flash of the wrong
// palette. Kept as a tiny blocking classic script so the production CSP can
// forbid inline scripts.
;(function () {
  try {
    var stored = localStorage.getItem('anxng-theme')
    var dark = stored ? stored === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches
    var root = document.documentElement
    root.classList.toggle('dark', dark)
    root.style.colorScheme = dark ? 'dark' : 'light'
  } catch (e) {
    /* private mode / storage disabled — fall back to the light palette */
  }
})()
