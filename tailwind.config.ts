import type { Config } from 'tailwindcss';
export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: { night: '#0A0D18', panel: '#111629', line: '#232B45', cyan: '#22D3EE', glitch: '#A855F7', gold: '#FBBF24', win: '#34D399', danger: '#F43F5E', dim: '#8B95B5' },
      fontFamily: { display: ['"Chakra Petch"', 'system-ui', 'sans-serif'], body: ['"Manrope Variable"', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [],
} satisfies Config;
