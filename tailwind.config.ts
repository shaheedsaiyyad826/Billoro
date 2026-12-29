import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx}", "./components/**/*.{js,ts,jsx,tsx}"],
  theme: { extend: { colors: { ink: "#172033", brand: "#5B5BD6", mist: "#F4F6FB" }, boxShadow: { soft: "0 12px 35px rgba(24,32,56,.07)" } } },
  plugins: []
};
export default config;
