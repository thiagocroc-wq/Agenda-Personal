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
        canvas: "#F1F5F3",
        surface: "#FFFFFF",
        forest: {
          DEFAULT: "#123B2D",
          deep: "#0D2C21",
        },
        emerald: {
          brand: "#1C6B51",
          hover: "#175943",
        },
        mint: {
          soft: "#E8F3EE",
          border: "#C7E2D6",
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
          primary: "#10241D",
          secondary: "#4B6158",
          muted: "#7A8F86",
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
