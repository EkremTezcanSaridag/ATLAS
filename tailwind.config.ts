import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#050914",
          900: "#091021",
          850: "#0d162c",
          800: "#111c36",
          700: "#1a2849",
          600: "#243761",
        },
        gold: {
          300: "#f8e094",
          400: "#f1c85b",
          500: "#dfb040",
          600: "#b88924",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "ui-monospace", "monospace"],
      },
      boxShadow: {
        gold: "0 0 24px -6px rgba(241, 200, 91, 0.25)",
        card: "0 10px 30px -12px rgba(0, 0, 0, 0.55)",
      },
    },
  },
  plugins: [],
};

export default config;
