import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: { extend: {
    fontFamily: { sans: ["Arial", "Helvetica", "sans-serif"] },
    colors: { brand: { 50: "#f5f3ff", 100: "#ede9fe", 500: "#8065e8", 600: "#704de1", 700: "#5c3bc5" } },
    boxShadow: { soft: "0 12px 35px rgba(28, 25, 55, .06)" }
  }},
  plugins: []
};
export default config;
