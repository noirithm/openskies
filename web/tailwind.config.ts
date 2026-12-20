import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}", "../shared/src/**/*.ts"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-body)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-body)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: {
        ink: "var(--ink)",
        soft: "var(--ink-soft)",
        mute: "var(--ink-mute)",
        line: "var(--line)",
        glass: "var(--glass)",
        "glass-strong": "var(--glass-strong)",
        accent: "var(--accent)",
        go: "var(--go)",
        caution: "var(--caution)",
        nogo: "var(--nogo)",
      },
      transitionTimingFunction: {
        expo: "cubic-bezier(0.16, 1, 0.3, 1)",
      },
      keyframes: {
        rise: { from: { opacity: "0", transform: "translateY(14px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        fadeIn: { from: { opacity: "0" }, to: { opacity: "1" } },
        drift: { from: { transform: "translate3d(-8%,0,0)" }, to: { transform: "translate3d(8%,0,0)" } },
      },
      animation: {
        rise: "rise .8s cubic-bezier(0.16,1,0.3,1) both",
        fadeIn: "fadeIn .6s ease both",
      },
    },
  },
  plugins: [],
};
export default config;
