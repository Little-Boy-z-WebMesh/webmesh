import { defineConfig } from "@playwright/test";
const remote = !!process.env.LIVE;
export default defineConfig({
  testDir: "tests",
  timeout: 45000,
  expect: { timeout: 15000 },
  workers: 2,
  use: {
    baseURL: remote
      ? "https://waymesh-hub.vercel.app"
      : "http://localhost:4310",
    channel: process.env.CHANNEL || "chrome",
    viewport: { width: 1366, height: 768 },
  },
  webServer: remote
    ? undefined
    : {
        command: "npm run dev",
        url: "http://localhost:4310",
        reuseExistingServer: true,
      },
});
