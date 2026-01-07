module.exports = {
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        "primary-brand": "rgb(var(--color-brand-primary) / <alpha-value>)",
        "primary-brand-dark":
          "rgb(var(--color-brand-primary-dark) / <alpha-value>)",
        "secondary-brand": "rgb(var(--color-brand-secondary) / <alpha-value>)",
        "secondary-brand-dark":
          "rgb(var(--color-brand-secondary-dark) / <alpha-value>)",
      },
      // Touch-friendly sizing utilities
      minHeight: {
        touch: "44px", // Minimum touch target (Apple HIG)
        "touch-lg": "48px", // Comfortable touch target
        "touch-xl": "56px", // Large touch target
      },
      minWidth: {
        touch: "44px",
        "touch-lg": "48px",
        "touch-xl": "56px",
      },
      height: {
        touch: "44px",
        "touch-lg": "48px",
        "touch-xl": "56px",
        "mobile-header": "48px",
        "tab-bar": "64px",
        "safe-top": "var(--safe-area-inset-top, 0px)",
        "safe-bottom": "var(--safe-area-inset-bottom, 0px)",
      },
      // Safe area spacing
      spacing: {
        "safe-top": "var(--safe-area-inset-top, 0px)",
        "safe-bottom": "var(--safe-area-inset-bottom, 0px)",
        "safe-left": "var(--safe-area-inset-left, 0px)",
        "safe-right": "var(--safe-area-inset-right, 0px)",
      },
      // Mobile-optimized padding
      padding: {
        "safe-top": "var(--safe-area-inset-top, 0px)",
        "safe-bottom": "var(--safe-area-inset-bottom, 0px)",
        "safe-left": "var(--safe-area-inset-left, 0px)",
        "safe-right": "var(--safe-area-inset-right, 0px)",
      },
    },
  },
  plugins: [],
};
