// Tailwind for the admin app: the app's theme (the sapphire colours), with the
// admin pages as content.
const path = require("node:path");

/** @type {import('tailwindcss').Config} */
module.exports = {
  presets: [require("../tailwind.config.js")],
  content: [path.join(__dirname, "admin/**/*.{html,ts,tsx}")],
};
