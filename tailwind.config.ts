import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx}", "./components/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#f1f0ff",
          100: "#e3e0ff",
          500: "#6C5CE7",
          600: "#5849c9",
          900: "#191540"
        }
      }
    }
  },
  plugins: []
};
export default config;
