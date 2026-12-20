import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    strictPort: true,
  },
  build: {
    outDir: "build",
  },
  test: {
    include: ["src/**/*.test.{js,jsx}"],
    globals: true,
    maxWorkers: 2,
    environment: "jsdom",
    setupFiles: "./src/setupTests.js",
    css: true,
  },
});
