import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-noto-kr)", "system-ui", "sans-serif"]
      }
    }
  },
  plugins: []
};

export default config;
