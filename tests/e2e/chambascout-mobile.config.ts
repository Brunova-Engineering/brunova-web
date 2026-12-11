import { defineConfig, devices } from "@playwright/test"
export default defineConfig({
  testDir: ".",
  testMatch: "chambascout-mobile.spec.ts",
  metadata: { chambaMobileFixture: true },
  fullyParallel: true,
  reporter: "list",
  timeout: 45000,
  use: {
    baseURL: "http://127.0.0.1:3296",
    ...devices["Desktop Chrome"],
    extraHTTPHeaders: {
      cookie: "__Host-brunova_portal_session=brunia-mobile-fixture",
    },
    trace: "retain-on-failure",
  },
  webServer: [
    {
      cwd: new URL("../..", import.meta.url).pathname,
      command: "node tests/e2e/fixtures/chambascout-auth-server.mjs",
      env: { PRESENCE_AUTH_PORT: "3297" },
      url: "http://127.0.0.1:3297/health",
      reuseExistingServer: false,
    },
    {
      cwd: new URL("../..", import.meta.url).pathname,
      command: "node tests/e2e/fixtures/start-presence-next.mjs",
      env: {
        PRESENCE_QA_PORT: "3296",
        PRESENCE_AUTH_PORT: "3297",
        PRESENCE_QA_ROOT: "/tmp/brunova-chambascout-mobile-qa",
      },
      url: "http://127.0.0.1:3296/api/health",
      reuseExistingServer: false,
      timeout: 120000,
    },
  ],
})
