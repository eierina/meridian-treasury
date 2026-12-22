import { defineConfig } from "@playwright/test";
const remote = process.env.PLAYWRIGHT_BASE_URL;
export default defineConfig({
  testDir: "tests",
  testMatch: "*.spec.ts",
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: remote || "http://127.0.0.1:4287",
    channel: "chrome",
    screenshot: "only-on-failure",
  },
  webServer: remote
    ? undefined
    : {
        command:
          "vite preview --host 127.0.0.1 --port 4287 --strictPort --bypass-lock",
        url: "http://127.0.0.1:4287",
        reuseExistingServer: false,
      },
});
