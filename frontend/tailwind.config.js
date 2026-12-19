export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        lagoon: { DEFAULT: '#12858F', deep: '#0B4F57', soft: '#E6F4F5' },
        cream: '#F3EFE7',
        sand: '#D8CCBC',
        paper: '#FBF9F5',
        espresso: '#241E1A',
        palm: '#4E6B3A',
        terra: '#C25934',
      },
      fontFamily: {
        display: ['Fraunces', 'serif'],
        sans: ['"DM Sans"', 'system-ui', 'sans-serif'],
      },
    },
  },
}
