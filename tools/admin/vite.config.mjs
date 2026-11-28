// The admin app: npm run admin (in tools/), then http://localhost:3001.
// Local only: it writes the data files in this repository (see api.mjs).
import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

import { adminApi } from "./api.mjs";

export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  plugins: [react(), adminApi()],
  // Tailwind (with the app's theme) and autoprefixer: see postcss.config.cjs.
  css: { postcss: fileURLToPath(new URL("..", import.meta.url)) },
  server: { port: 3001, strictPort: true, open: true },
});
