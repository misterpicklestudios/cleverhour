import preact from "@preact/preset-vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "./",
  plugins: [preact()],
  define: { __VERSION__: JSON.stringify(process.env.APP_VERSION ?? "dev") },
  build: { target: ["chrome87", "safari15.4"] },
  test: { include: ["test/**/*.test.ts"], environment: "node", env: { TZ: "Europe/Brussels" } },
});
