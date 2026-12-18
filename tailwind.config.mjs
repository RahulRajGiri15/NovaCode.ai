/** @type {import('tailwindcss').Config} */
// Colours, fonts and radii all come from the tokens in app/globals.css, so
// no screen can reach for a colour the design does not have.
export default {
  content: ['./components/**/*.{js,jsx,mjs}', './app/**/*.{js,jsx,mjs}'],
  theme: {
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      inherit: 'inherit',
      paper: { DEFAULT: 'var(--color-paper)', 2: 'var(--color-paper-2)', 3: 'var(--color-paper-3)' },
      ink: { DEFAULT: 'var(--color-ink)', 2: 'var(--color-ink-2)' },
      muted: 'var(--color-muted)',
      field: 'var(--color-field)',
      rule: { DEFAULT: 'var(--color-rule)', 2: 'var(--color-rule-2)' },
      accent: { DEFAULT: 'var(--color-accent)', ink: 'var(--color-accent-ink)' },
      verb: 'var(--color-accent-2)',
      live: 'var(--color-live)',
      error: 'var(--color-error)',
      scrim: 'var(--color-scrim)',
    },
    fontFamily: {
      sans: ['var(--font-body)'],
      serif: ['var(--font-display)'],
      mono: ['var(--font-outlier)'],
    },
    extend: {
      borderRadius: { card: 'var(--radius-card)', control: 'var(--radius-control)', pill: 'var(--radius-pill)' },
      boxShadow: { card: 'var(--shadow-card)' },
      zIndex: { dropdown: '100', sticky: '200', nav: '300', modal: '400', toast: '500' },
      screens: { xs: '22.5rem', wide: '60rem', short: { raw: '(max-height: 30rem)' } },
      transitionTimingFunction: { out: 'var(--ease-out)' },
    },
  },
  plugins: [],
};
