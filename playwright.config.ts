import { defineConfig, devices } from "@playwright/test";

const PORT = 5199;
const isCI = Boolean(process.env.CI);
/** Set to test a deployed site. Only journey.spec.ts works there, as the rest need dev files. */
const siteUrl = process.env.SITE_URL;

const PERFORMANCE_TESTS = "**/performance.spec.ts";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  use: { baseURL: siteUrl ?? `http://localhost:${PORT}/` },
  projects: [
    {
      name: "chromium",
      testIgnore: PERFORMANCE_TESTS,
      use: { ...devices["Desktop Chrome"], deviceScaleFactor: 2, hasTouch: true },
    },
    {
      name: "webkit",
      testIgnore: PERFORMANCE_TESTS,
      use: { ...devices["Desktop Safari"], deviceScaleFactor: 2 },
    },
    // Runs after the others, so that they don't slow it down. CI machines have no graphics
    // card, so timing them would say nothing about real devices.
    ...(isCI || siteUrl
      ? []
      : [
          {
            name: "performance",
            testMatch: PERFORMANCE_TESTS,
            dependencies: ["chromium", "webkit"],
            use: { ...devices["Desktop Chrome"], deviceScaleFactor: 2 },
          },
        ]),
  ],
  webServer: siteUrl
    ? undefined
    : {
        command: `npm run dev -- --port ${PORT} --strictPort`,
        url: `http://localhost:${PORT}`,
        reuseExistingServer: !isCI,
      },
});
