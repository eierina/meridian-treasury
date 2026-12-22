import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  build: { target: "es2022", reportCompressedSize: false },
  worker: { format: "es" },
  test: { include: ["tests/**/*.test.ts"] },
  server: {
    fs: {
      deny: [
        ".env",
        ".env.*",
        "**/.git/**",
        "**/local-recordings/**",
        "**/meridian-0x*.json",
        "**/*.{crt,pem,key}",
      ],
    },
  },
});
