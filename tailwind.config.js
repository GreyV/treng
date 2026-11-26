/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx}",
    "./pages/**/*.{js,ts,jsx,tsx}",
    "./components/**/*.{js,ts,jsx,tsx}",
 
    // Or if using `src` directory:
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // The app's accent; 600 is sapphire itself (#0f52ba).
        sapphire: {
          50: "#eff4fe",
          100: "#dde8fd",
          200: "#bfd5fb",
          300: "#8cb5f5",
          400: "#5590ec",
          500: "#2a6fd9",
          600: "#0f52ba",
          700: "#0c4499",
          800: "#0e3a7d",
          900: "#102f63",
          950: "#0a1d3f",
        },
      },
    },
  },
  plugins: [],
}