module.exports = {
  content: [
    './app/**/*.{js,ts,jsx,tsx}',
    './components/**/*.{js,ts,jsx,tsx}',
    '../../packages/ui/src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        bg: '#F8F5EF',
        surface: '#FFFFFF',
        'surface-2': '#F2ECE3',
        border: '#E4D8CB',
        primary: '#865746',
        'primary-hover': '#704435',
        accent: '#C8A77F',
        heading: '#302B28',
        body: '#625B55',
        muted: '#81786F',
        success: '#46765B',
        warning: '#AD772F',
        danger: '#B95149',
      },
    },
  },
  plugins: [],
};
