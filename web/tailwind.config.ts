import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Memphis palette
        ink: "#0d0d0d",
        paper: "#fdf6e3",
        pink: "#ff4f9a",
        cyan: "#22d3ee",
        yellow: "#ffd23f",
        coral: "#ff6b3d",
        violet: "#8b5cf6",
        mint: "#3ddc97",
      },
      fontFamily: {
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        body: ["var(--font-body)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        memphis: "6px 6px 0 0 #0d0d0d",
        "memphis-sm": "3px 3px 0 0 #0d0d0d",
        "memphis-lg": "10px 10px 0 0 #0d0d0d",
      },
      borderWidth: {
        3: "3px",
      },
    },
  },
  plugins: [],
};
export default config;
