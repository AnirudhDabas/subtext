import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 60000,
  expect: { timeout: 10000 },
  use: {
    baseURL: "http://127.0.0.1:3000",
    viewport: { width: 1440, height: 900 },
    launchOptions: { executablePath: process.env.CHROME },
  },
  webServer: [
    {
      command: "pnpm start -p 3101",
      url: "http://127.0.0.1:3101",
      env: {
        COHERE_API_KEY: "offline-test-only",
        SUBTEXT_LIVE_MODE: "local",
        SUBTEXT_ORIGIN: "http://127.0.0.1:3101",
        SUBTEXT_SIGNING_SECRET: "playwright-test-only".repeat(2),
      },
    },
    {
      command: "pnpm dev",
      url: "http://127.0.0.1:3000",
      reuseExistingServer: true,
      timeout: 120000,
    },
  ],
});
