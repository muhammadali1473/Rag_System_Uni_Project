/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['"Inter Variable"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'] },
      colors: {
        ink: { 950: '#0a0a14', 900: '#0f1020', 850: '#14152a', 800: '#1a1b34', 700: '#24264a' },
        brand: { 50: '#eef2ff', 100: '#e0e7ff', 200: '#c7d2fe', 300: '#a5b4fc', 400: '#818cf8', 500: '#6366f1', 600: '#5b4fe0', 700: '#4f3fc7' },
      },
      boxShadow: { glow: '0 0 0 1px rgba(99,102,241,.35), 0 8px 30px -8px rgba(99,102,241,.45)' },
      keyframes: { shimmer: { '100%': { transform: 'translateX(100%)' } } },
    },
  },
  plugins: [],
}
