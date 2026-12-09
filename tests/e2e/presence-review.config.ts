import { defineConfig, devices } from "@playwright/test"

export default defineConfig({
  testDir: ".",
  metadata: { presenceFixture: true },
  testMatch: "presence-review.spec.ts",
  fullyParallel: true,
  reporter: "list",
  timeout: 45000,
  use: {
    baseURL: "http://127.0.0.1:3192",
    ...devices["Desktop Chrome"],
    extraHTTPHeaders: {
      cookie: "__Host-brunova_portal_session=presence-browser-fixture",
    },
    trace: "retain-on-failure",
  },
  webServer: [
    {
      cwd: new URL("../..", import.meta.url).pathname,
      command: "node tests/e2e/fixtures/presence-auth-server.mjs",
      url: "http://127.0.0.1:3193/health",
      reuseExistingServer: true,
    },
    {
      cwd: new URL("../..", import.meta.url).pathname,
      command: "node tests/e2e/fixtures/start-presence-next.mjs",
      url: "http://127.0.0.1:3192/api/health",
      reuseExistingServer: true,
      timeout: 120000,
    },
  ],
})
