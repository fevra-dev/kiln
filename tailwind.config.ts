import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        ground: '#000000',
        ink: '#ffffff',
        quiet: '#c4c4c4',
        field: '#767676',
        line: '#3c3c3c',
        link: '#ff4a38',
        fire: '#ff2a1a',
      },
      fontFamily: {
        mono: ['var(--font-jetbrains-mono)', 'Menlo', 'monospace'],
      },
      fontSize: {
        sm: ['15px', '24px'],
        base: ['16px', '24px'],
        lg: ['24px', '32px'],
        xl: ['32px', '40px'],
      },
    },
  },
};

export default config;
