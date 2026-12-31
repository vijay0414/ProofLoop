/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      colors: {
        // Explicit ProofLoop palette tokens
        primary: {
          DEFAULT: '#166534',
          hover: '#14532D',
          accent: '#22C55E',
          soft: 'rgb(var(--color-primary-soft) / <alpha-value>)',
        },
        // Semantic theme-aware surface & typography tokens
        canvas: 'rgb(var(--color-bg) / <alpha-value>)',
        sidebar: 'rgb(var(--color-sidebar) / <alpha-value>)',
        surface: 'rgb(var(--color-card) / <alpha-value>)',
        elevated: 'rgb(var(--color-elevated) / <alpha-value>)',
        ink: {
          DEFAULT: 'rgb(var(--color-text) / <alpha-value>)',
          secondary: 'rgb(var(--color-text-secondary) / <alpha-value>)',
          muted: 'rgb(var(--color-text-muted) / <alpha-value>)',
        },
        line: {
          DEFAULT: 'rgb(var(--color-border) / <alpha-value>)',
          strong: 'rgb(var(--color-border-strong) / <alpha-value>)',
        },
        // Direct hex aliases for design system documentation & utility use
        brand: {
          green: '#166534',
          accent: '#22C55E',
        },
      },
      boxShadow: {
        card: '0 1px 2px 0 rgb(16 23 19 / 0.04)',
        modal: '0 16px 40px -12px rgb(16 23 19 / 0.22)',
      },
      borderRadius: {
        card: '0.75rem',
        control: '0.5rem',
      },
    },
  },
  plugins: [],
};
