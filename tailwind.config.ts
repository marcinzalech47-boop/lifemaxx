import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "#070A0F",
        surface: "#10151F",
        muted: "#1A2230",
        accent: "#39E58C",
        "accent-soft": "#123822",
      },
      boxShadow: {
        glow: "0 0 40px rgba(57, 229, 140, 0.12)",
      },
    },
  },
  plugins: [],
};

export default config;
