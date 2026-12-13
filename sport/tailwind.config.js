/** @type {import('tailwindcss').Config} */
export default {
  content: { relative: true, files: ['./index.html', './src/**/*.{js,jsx}'] },
  theme: {
    extend: {
      colors: {
        ink: '#0B0F14', bar: '#0E141B', card: '#121922', card2: '#141C26', line: '#1E2935', edge: '#243040',
        lime: '#C8F031', limebg: '#1B2A12', cyan: '#4CC9F0', cyanbg: '#10202A', mute: '#9AA6B2', soft: '#C4CDD6',
        warn: '#FFB27A', warnbg: '#2A1A12', danger: '#FF8A8A', dangerbg: '#2A1214',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', 'Inter', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
