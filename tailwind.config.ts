import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-inter)", "Inter", "system-ui", "sans-serif"],
      },
      colors: {
        shell: "rgb(var(--color-shell) / <alpha-value>)",
        canvas: "rgb(var(--color-canvas) / <alpha-value>)",
        surface: "rgb(var(--color-surface) / <alpha-value>)",
        forest: {
          DEFAULT: "rgb(var(--color-forest) / <alpha-value>)",
          deep: "rgb(var(--color-forest-deep) / <alpha-value>)",
        },
        emerald: {
          brand: "rgb(var(--color-emerald) / <alpha-value>)",
          hover: "rgb(var(--color-emerald-hover) / <alpha-value>)",
        },
        mint: {
          soft: "rgb(var(--color-mint) / <alpha-value>)",
          border: "rgb(var(--color-mint-border) / <alpha-value>)",
        },
        sand: {
          warm: "#FDF3E3",
          border: "#F5DFB8",
        },
        amber: {
          brand: "#D98A2B",
          dark: "#B46E1B",
        },
        ink: {
          primary: "rgb(var(--color-ink-primary) / <alpha-value>)",
          secondary: "rgb(var(--color-ink-secondary) / <alpha-value>)",
          muted: "rgb(var(--color-ink-muted) / <alpha-value>)",
        },
      },
      boxShadow: {
        card: "0 4px 20px -2px rgba(18, 59, 45, 0.06), 0 2px 6px -1px rgba(18, 59, 45, 0.03)",
        "card-hover":
          "0 8px 28px -4px rgba(18, 59, 45, 0.10), 0 3px 10px -2px rgba(18, 59, 45, 0.04)",
        nav: "0 -4px 20px -2px rgba(18, 59, 45, 0.06)",
        hero: "0 12px 30px -8px rgba(18, 59, 45, 0.28)",
      },
      borderRadius: {
        "2xl": "1rem",
        "3xl": "1.5rem",
      },
    },
  },
  plugins: [],
};

export default config;
