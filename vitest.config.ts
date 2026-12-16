import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import blogMarkdown from "./scripts/vite-plugin-blog.mjs";

export default defineConfig({
  plugins: [blogMarkdown(), react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    // Build scripts in scripts/ are plain ESM, so their tests are .mjs. Tests of
    // the Vercel functions sit in api/_lib, since Vercel would deploy any other
    // file under api/ as a function.
    include: [
      "src/**/*.{test,spec}.{ts,tsx}",
      "scripts/**/*.{test,spec}.mjs",
      "api/_lib/**/*.test.ts",
    ],
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
