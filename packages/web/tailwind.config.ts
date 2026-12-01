import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        void: '#07090c',
        crypt: '#0d1117',
        bone: '#e7e2d6',
        ecto: '#b6f36b',
        spirit: '#67e8c8',
        haunt: '#8b5cf6',
        ember: '#ff8066',
      },
      fontFamily: {
        display: ['Cinzel', 'Georgia', 'serif'],
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['IBM Plex Mono', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        ecto: '0 0 0 1px rgba(182,243,107,.16), 0 0 36px rgba(182,243,107,.09)',
      },
    },
  },
  plugins: [],
} satisfies Config;
