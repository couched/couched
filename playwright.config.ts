import { defineConfig, devices } from "@playwright/test";

/** Runs in compose.e2e.yaml, against the production image with canned replies. */
export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0, // A test that only passes the second time is a bug.
  reporter: [["list"]],
  timeout: 45_000,
  use: {
    baseURL: "http://localhost:4280",
    trace: "retain-on-failure",
    reducedMotion: "reduce",
  },
  projects: [
    { name: "computer", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
    // Safari's own engine, which every browser on an iPhone uses.
    { name: "iphone", use: { ...devices["iPhone 15"] } },
  ],
});
