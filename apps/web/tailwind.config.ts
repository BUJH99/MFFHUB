import type { Config } from 'tailwindcss';

const config: Config = {
  content: {
    relative: true,
    files: [
      './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
      './src/components/**/*.{js,ts,jsx,tsx,mdx}',
      './src/app/**/*.{js,ts,jsx,tsx,mdx}'
    ]
  },
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--mff-font-sans)']
      },
      // Legacy pages use heavy utility names for ordinary labels. Match the card
      // screen's restrained scale without changing layouts or explicit module weights.
      fontWeight: {
        bold: '600',
        extrabold: '700',
        black: '700'
      },
      boxShadow: {
        soft: '0 20px 70px rgba(15, 23, 42, 0.08)'
      },
      colors: {
        hub: {
          purple: '#6d36ff',
          blue: '#1677ff',
          red: '#ff3b55',
          ink: '#0f172a'
        }
      }
    }
  },
  plugins: []
};

export default config;
