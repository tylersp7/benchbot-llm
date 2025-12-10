module.exports = {
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        'primary-brand': 'rgb(var(--color-brand-primary) / <alpha-value>)',
        'primary-brand-dark': 'rgb(var(--color-brand-primary-dark) / <alpha-value>)',
      },
    },
  },
  plugins: [],
};
