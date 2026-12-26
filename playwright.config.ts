import { defineConfig } from "@playwright/test";

// Always a throwaway database: the tests delete everything in it.
const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("Set TEST_DATABASE_URL to a throwaway database. See docs/TECHNICAL.md.");

const port = process.env.TEST_PORT ?? "43117";

export default defineConfig({
  testDir: "e2e",
  outputDir: `test-results/${port}`,
  workers: 1, // the tests share one queue
  timeout: 20_000,
  expect: { timeout: 7_000 },
  reporter: "line",
  use: { baseURL: `http://127.0.0.1:${port}`, browserName: "chromium", viewport: { width: 1280, height: 900 }, trace: "retain-on-failure" },
  webServer: {
    command: `npx next start -p ${port} -H 127.0.0.1`,
    url: `http://127.0.0.1:${port}/api/public`,
    env: { DATABASE_URL: url },
    reuseExistingServer: false,
  },
});
