import { defineConfig, devices } from "@playwright/test";

// End-to-end tests run against the production build (`npm run build`, then `vite preview`).
// PW_CHROMIUM_PATH lets a machine without Playwright's own browsers use another Chromium build.
const executablePath = process.env.PW_CHROMIUM_PATH;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 180_000,
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: "http://localhost:4173", viewport: { width: 1280, height: 900 }, acceptDownloads: true },
  webServer: {
    command: "npm run preview",
    url: "http://localhost:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 900 },
        launchOptions: executablePath ? { executablePath, args: ["--no-sandbox"] } : {},
      },
    },
    ...(executablePath
      ? []
      : [{ name: "firefox", use: { ...devices["Desktop Firefox"], viewport: { width: 1280, height: 900 } } }]),
  ],
});
