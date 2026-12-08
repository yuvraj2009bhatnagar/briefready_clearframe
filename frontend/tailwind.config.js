/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          DEFAULT: "rgb(var(--ink) / <alpha-value>)",
          soft: "rgb(var(--ink-soft) / <alpha-value>)",
          faint: "rgb(var(--ink-faint) / <alpha-value>)",
        },
        muted: "rgb(var(--muted) / <alpha-value>)",
        cobalt: {
          DEFAULT: "rgb(var(--cobalt) / <alpha-value>)",
          50: "rgb(var(--cobalt-soft) / <alpha-value>)",
          100: "rgb(var(--cobalt-soft-2) / <alpha-value>)",
          200: "rgb(var(--cobalt-soft-2) / <alpha-value>)",
          400: "rgb(var(--cobalt) / <alpha-value>)",
          500: "rgb(var(--cobalt) / <alpha-value>)",
          600: "rgb(var(--cobalt) / <alpha-value>)",
          700: "rgb(var(--cobalt-strong) / <alpha-value>)",
          800: "rgb(var(--cobalt-deep) / <alpha-value>)",
        },
        tangerine: {
          DEFAULT: "rgb(var(--tangerine) / <alpha-value>)",
          50: "rgb(var(--tangerine-soft) / <alpha-value>)",
          100: "rgb(var(--tangerine-soft-2) / <alpha-value>)",
          400: "rgb(var(--tangerine) / <alpha-value>)",
          500: "rgb(var(--tangerine) / <alpha-value>)",
          600: "rgb(var(--tangerine-strong) / <alpha-value>)",
          700: "rgb(var(--tangerine-deep) / <alpha-value>)",
        },
        mint: {
          DEFAULT: "rgb(var(--mint) / <alpha-value>)",
          50: "rgb(var(--mint-soft) / <alpha-value>)",
          100: "rgb(var(--mint-soft-2) / <alpha-value>)",
          400: "rgb(var(--mint) / <alpha-value>)",
          500: "rgb(var(--mint) / <alpha-value>)",
          600: "rgb(var(--mint) / <alpha-value>)",
          700: "rgb(var(--mint-strong) / <alpha-value>)",
          800: "rgb(var(--mint-deep) / <alpha-value>)",
          900: "rgb(var(--mint-deep) / <alpha-value>)",
        },
        amber: {
          DEFAULT: "rgb(var(--amber) / <alpha-value>)",
          50: "rgb(var(--amber-soft) / <alpha-value>)",
          100: "rgb(var(--amber-soft-2) / <alpha-value>)",
          400: "rgb(var(--amber) / <alpha-value>)",
          500: "rgb(var(--amber) / <alpha-value>)",
          600: "rgb(var(--amber) / <alpha-value>)",
          700: "rgb(var(--amber-strong) / <alpha-value>)",
          800: "rgb(var(--amber-deep) / <alpha-value>)",
          900: "rgb(var(--amber-deep) / <alpha-value>)",
        },
        crimson: {
          DEFAULT: "rgb(var(--crimson) / <alpha-value>)",
          50: "rgb(var(--crimson-soft) / <alpha-value>)",
          100: "rgb(var(--crimson-soft-2) / <alpha-value>)",
          400: "rgb(var(--crimson) / <alpha-value>)",
          500: "rgb(var(--crimson) / <alpha-value>)",
          600: "rgb(var(--crimson) / <alpha-value>)",
          700: "rgb(var(--crimson-strong) / <alpha-value>)",
          800: "rgb(var(--crimson-deep) / <alpha-value>)",
        },
        cream: "rgb(var(--cream) / <alpha-value>)",
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans Variable"', "Plus Jakarta Sans", "system-ui", "sans-serif"],
        headline: ['"Plus Jakarta Sans Variable"', "Plus Jakarta Sans", "system-ui", "sans-serif"],
        sans: ["Inter Variable", "Inter", "system-ui", "sans-serif"],
        body: ["Inter Variable", "Inter", "system-ui", "sans-serif"],
      },
      boxShadow: {
        glass: "var(--glass-shadow)",
        soft: "0 10px 26px -18px rgba(23, 21, 34, 0.4)",
        well: "var(--well-shadow)",
        clay: "0 10px 22px rgba(217, 56, 20, 0.28), inset 0 3px 6px rgba(255, 255, 255, 0.35), inset 0 -3px 6px rgba(120, 22, 4, 0.35)",
        cobalt: "0 8px 18px rgba(43, 78, 255, 0.26), inset 0 2px 5px rgba(255, 255, 255, 0.4), inset 0 -2px 5px rgba(12, 31, 143, 0.3)",
      },
      keyframes: {
        gentleFloat: {
          "0%, 100%": { transform: "translate3d(0, 0, 0) scale(1)" },
          "50%": { transform: "translate3d(36px, -24px, 0) scale(1.05)" },
        },
        voicePulse: {
          "0%, 100%": { transform: "scaleY(0.45)", opacity: "0.65" },
          "50%": { transform: "scaleY(1)", opacity: "1" },
        },
        haloPulse: {
          "0%, 100%": { transform: "scale(1)", opacity: "0.45" },
          "50%": { transform: "scale(1.18)", opacity: "0.16" },
        },
        orbBreathe: {
          "0%, 100%": { transform: "scale(1)" },
          "50%": { transform: "scale(1.045)" },
        },
        spinSlow: {
          "0%": { transform: "rotate(0deg)" },
          "100%": { transform: "rotate(360deg)" },
        },
        shimmer: {
          "100%": { transform: "translateX(100%)" },
        },
        rise: {
          "0%": { opacity: "0", transform: "translateY(10px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        flash: {
          "0%": { boxShadow: "0 0 0 0 rgba(43, 78, 255, 0.45)" },
          "100%": { boxShadow: "0 0 0 14px rgba(43, 78, 255, 0)" },
        },
      },
      animation: {
        float: "gentleFloat 14s ease-in-out infinite",
        "float-slow": "gentleFloat 18s ease-in-out infinite",
        rise: "rise 0.35s ease-out both",
        shimmer: "shimmer 1.6s infinite",
        flash: "flash 1.2s ease-out 1",
      },
    },
  },
  plugins: [],
};
