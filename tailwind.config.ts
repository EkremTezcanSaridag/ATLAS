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
        carbon: {
          950: "#090b0f",
          900: "#0f1218",
          850: "#141922",
          800: "#1a202c",
          700: "#262f3f",
          600: "#344055",
        },
        brand: {
          300: "#67e8f9",
          400: "#22d3ee",
          500: "#06b6d4",
          600: "#2962ff",
          700: "#1d4ed8",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "ui-monospace", "monospace"],
      },
      boxShadow: {
        brand: "0 0 22px -6px rgba(34, 211, 238, 0.32)",
        card: "0 12px 30px -14px rgba(0, 0, 0, 0.72)",
      },
    },
  },
  plugins: [],
};

export default config;
