/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['DM Sans', 'Arial', 'sans-serif'], mono: ['IBM Plex Mono', 'monospace'] },
      borderRadius: { lg: '6px', xl: '9px', '2xl': '12px', '3xl': '16px' },
      colors: {
        carbon: '#191b19',
        cobalt: '#233ea3',
        paper: '#faf8ef',
        muted: '#535551',
        line: '#dcdcd3',
        navy: {
          900: '#0F172A',
          800: '#1E293B',
          700: '#334155',
          600: '#475569',
        },
        teal: {
          50: '#eef1ff',
          100: '#e3eaff',
          200: '#bdccff',
          300: '#c0ceff',
          400: '#8eaeff',
          500: '#435dd3',
          600: '#2c48b0',
          700: '#233ea3',
          800: '#162b80',
          900: '#142158',
        },
        crimson: {
          800: '#991B1B',
          700: '#B91C1C',
          600: '#DC2626',
          100: '#FEE2E2',
          50: '#FEF2F2',
        },
        emergency: {
          bg: '#F8FAFC',
          card: '#FFFFFF',
          border: '#CBD5E1',
        },
      },
      fontSize: {
        base: ['1rem', { lineHeight: '1.6' }],
        lg: ['1.125rem', { lineHeight: '1.65' }],
        xl: ['1.25rem', { lineHeight: '1.7' }],
        '2xl': ['1.5rem', { lineHeight: '1.75' }],
        '3xl': ['1.875rem', { lineHeight: '1.8' }],
      },
      minHeight: {
        touch: '48px',
      },
    },
  },
  plugins: [],
};
