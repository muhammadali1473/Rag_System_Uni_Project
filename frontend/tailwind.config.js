/** @type {import('tailwindcss').Config} */
// Black & Gold. `brand` reads CSS variables so the gold darkens automatically in light mode (contrast).
const gold = (v) => `rgb(var(${v}) / <alpha-value>)`

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Cormorant Garamond"', 'Georgia', '"Times New Roman"', 'serif'],
      },
      colors: {
        ink: { 950: '#080705', 900: '#0b0a08', 850: '#14120e', 800: '#1b1812', 700: '#26221a' },
        brand: {
          50: '#fbf6e6', 100: '#f5ebc9', 200: '#ecdba0',
          300: gold('--b300'), 400: gold('--b400'), 500: gold('--b500'), 600: gold('--b600'), 700: gold('--b700'),
        },
        // warm neutrals replace the default cool greys everywhere
        slate: {
          50: '#faf7f0', 100: '#f1ece0', 200: '#e9e1cc', 300: '#c9c0aa', 400: '#a39a86', 500: '#7a7261',
          600: '#5c5546', 700: '#3a3528', 800: '#2a2418', 900: '#1b1812', 950: '#0b0a08',
        },
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(200,162,76,.30), 0 12px 40px -14px rgba(200,162,76,.40)',
        soft: '0 1px 0 rgba(255,255,255,.03) inset, 0 20px 50px -30px rgba(0,0,0,.8)',
      },
      keyframes: {
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        drift: {
          '0%, 100%': { transform: 'translate3d(0,0,0) scale(1)' },
          '50%': { transform: 'translate3d(40px,-30px,0) scale(1.12)' },
        },
        drift2: {
          '0%, 100%': { transform: 'translate3d(0,0,0) scale(1.05)' },
          '50%': { transform: 'translate3d(-50px,35px,0) scale(.95)' },
        },
        sheen: { '0%': { transform: 'translateX(-130%) skewX(-20deg)' }, '100%': { transform: 'translateX(230%) skewX(-20deg)' } },
        goldflow: { '0%': { backgroundPosition: '0% 50%' }, '100%': { backgroundPosition: '200% 50%' } },
        dot: { '0%, 80%, 100%': { opacity: '.25', transform: 'scale(.8)' }, '40%': { opacity: '1', transform: 'scale(1.1)' } },
      },
      animation: {
        drift: 'drift 22s ease-in-out infinite',
        drift2: 'drift2 28s ease-in-out infinite',
        goldflow: 'goldflow 6s linear infinite',
        dot: 'dot 1.3s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
