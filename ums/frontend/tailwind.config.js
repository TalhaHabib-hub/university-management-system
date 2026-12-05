/** Design tokens: Navy / White / Gold / Warm Gray (see docs/DESIGN.md) */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: "#102A43",
          deep: "#0B1F33",
          50: "#F0F4F8",
          100: "#D9E2EC",
          200: "#BCCCDC",
          300: "#9FB3C8",
          400: "#829AB1",
          500: "#627D98",
          600: "#486581",
          700: "#334E68",
          800: "#243B53",
          900: "#102A43",
        },
        gold: { DEFAULT: "#D4AF37", light: "#E8CC6E", dark: "#A8871F" },
        warm: "#F4F1EA",
        ink: "#52606D",
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "Segoe UI", "sans-serif"],
        display: ['"Playfair Display"', "Georgia", "serif"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(16,42,67,.06), 0 4px 16px rgba(16,42,67,.06)",
      },
    },
  },
  plugins: [],
};
