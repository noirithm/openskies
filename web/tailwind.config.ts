import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}", "../shared/src/**/*.ts"],
  theme: { extend: {} },
  plugins: [],
};
export default config;
