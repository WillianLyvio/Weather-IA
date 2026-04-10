import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}"
  ],
  theme: {
    extend: {
      colors: {
        nro: {
          navy: "#283272",
          blue: "#2F509F",
          sky: "#3869B1",
          deep: "#295BA7",
          teal: "#13B2AC",
          lime: "#DBDD3B",
          soft: "#F6F9FC"
        }
      },
      boxShadow: {
        card: "0 20px 45px rgba(40, 50, 114, 0.12)"
      },
      backgroundImage: {
        "hero-pattern":
          "radial-gradient(circle at 0% 0%, rgba(19,178,172,0.25) 0%, rgba(19,178,172,0) 50%), radial-gradient(circle at 100% 20%, rgba(219,221,59,0.28) 0%, rgba(219,221,59,0) 45%), linear-gradient(135deg, #F6F9FC 0%, #FFFFFF 100%)"
      }
    }
  },
  plugins: []
};

export default config;
