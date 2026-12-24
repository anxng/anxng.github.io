/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  future: {
    // Touch devices keep the `hover:` state after a tap, which leaves cards
    // lifted and repainted until something else is tapped. Only emit hover
    // rules for devices that can actually hover.
    hoverOnlyWhenSupported: true,
  },
  theme: {
    container: {
      center: true,
      padding: { DEFAULT: '1rem', sm: '1.5rem', lg: '2rem' },
      screens: { '2xl': '1360px' },
    },
    extend: {
      colors: {
        // Semantic tokens backed by CSS custom properties (see src/index.css),
        // which is what makes the dark/light switch instant with no re-render.
        canvas: 'rgb(var(--c-canvas) / <alpha-value>)',
        surface: 'rgb(var(--c-surface) / <alpha-value>)',
        elevated: 'rgb(var(--c-elevated) / <alpha-value>)',
        border: {
          DEFAULT: 'rgb(var(--c-border) / <alpha-value>)',
          strong: 'rgb(var(--c-border-strong) / <alpha-value>)',
        },
        fg: {
          DEFAULT: 'rgb(var(--c-fg) / <alpha-value>)',
          muted: 'rgb(var(--c-fg-muted) / <alpha-value>)',
          subtle: 'rgb(var(--c-fg-subtle) / <alpha-value>)',
        },
        accent: {
          DEFAULT: 'rgb(var(--c-accent) / <alpha-value>)',
          strong: 'rgb(var(--c-accent-strong) / <alpha-value>)',
          soft: 'rgb(var(--c-accent-soft) / <alpha-value>)',
        },
        'on-accent': 'rgb(var(--c-on-accent) / <alpha-value>)',
        overlay: 'rgb(var(--c-overlay) / <alpha-value>)',
      },
      fontFamily: {
        mono: [
          'JetBrains Mono',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Consolas',
          'monospace',
        ],
        display: ['VT323', 'ui-monospace', 'monospace'],
      },
      // Type scale — the only font sizes in the app. Standard steps keep
      // Tailwind's values (xs 12, sm 14, base 16, lg 18, xl 20, 2xl 24,
      // 3xl 30, 4xl 36, 5xl 48); these add the steps the dense mono UI
      // actually uses, so nothing needs an arbitrary `text-[...]`:
      //   micro    10px  uppercase badges/labels (was 0.55–0.62rem ad hoc)
      //   caption  11px  muted metadata/status text (was 0.65–0.7rem ad hoc)
      //   display-*      VT323 only. VT323's glyphs sit small on the em, so
      //                  at a mono size a heading reads ~25% smaller than
      //                  intended; these steps carry that compensation.
      //                  Same role = same token everywhere (section
      //                  headings: display-sm → sm:display-md, card titles:
      //                  display-xs → sm:display-sm, article title:
      //                  display-lg → sm:display-xl).
      fontSize: {
        micro: ['0.625rem', { lineHeight: '1.2' }],
        caption: ['0.6875rem', { lineHeight: '1.35' }],
        'display-xs': ['1.375rem', { lineHeight: '1.15' }],
        'display-sm': ['1.75rem', { lineHeight: '1.1' }],
        'display-md': ['2.25rem', { lineHeight: '1.1' }],
        'display-lg': ['3rem', { lineHeight: '1.05' }],
        'display-xl': ['3.75rem', { lineHeight: '1.05' }],
      },
      boxShadow: {
        panel: 'var(--shadow-panel)',
        pop: 'var(--shadow-pop)',
      },
      transitionTimingFunction: {
        out: 'var(--ease-out)',
      },
      keyframes: {
        enter: {
          from: { opacity: '0', transform: 'translate3d(0,8px,0)' },
          to: { opacity: '1', transform: 'none' },
        },
        pop: {
          from: { opacity: '0', transform: 'translate3d(0,6px,0) scale(0.985)' },
          to: { opacity: '1', transform: 'none' },
        },
        'pop-right': {
          from: { opacity: '0', transform: 'translate3d(12px,0,0)' },
          to: { opacity: '1', transform: 'none' },
        },
        'caret-blink': {
          '0%,50%': { opacity: '1' },
          '50.01%,100%': { opacity: '0' },
        },
        // About wordmark: glyphs resolve one character at a time, each dropping
        // into place instead of the whole line fading in as one slab.
        'glyph-in': {
          from: { opacity: '0', transform: 'translate3d(0,-0.35em,0)' },
          to: { opacity: '1', transform: 'none' },
        },
        // A single accent scan crossing the wordmark while it resolves.
        'glyph-scan': {
          from: { transform: 'translateX(-120%)' },
          to: { transform: 'translateX(420%)' },
        },
      },
      animation: {
        enter: 'enter 260ms var(--ease-out) both',
        pop: 'pop 200ms var(--ease-out) both',
        'pop-right': 'pop-right 180ms var(--ease-out) both',
        'caret-blink': 'caret-blink 1.1s steps(1,end) infinite',
        'glyph-in': 'glyph-in 320ms var(--ease-out) both',
        'glyph-scan': 'glyph-scan 1150ms var(--ease-out) 1 both',
      },
    },
  },
  plugins: [],
};
