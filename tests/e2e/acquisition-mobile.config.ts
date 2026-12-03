import { defineConfig, devices } from "@playwright/test"

export default defineConfig({
  testDir: ".",
  testMatch: "acquisition-mobile.spec.ts",
  metadata: { acquisitionMobileFixture: true },
  fullyParallel: true,
  reporter: "list",
  outputDir: "/tmp/brunova-acquisition-mobile-test-results",
  timeout: 45000,
  use: {
    baseURL: "http://127.0.0.1:3282",
    ...devices["Desktop Chrome"],
    extraHTTPHeaders: {
      cookie: "__Host-brunova_portal_session=acquisition-mobile-fixture",
    },
    trace: "retain-on-failure",
  },
  webServer: [
    {
      cwd: new URL("../..", import.meta.url).pathname,
      command: "node tests/e2e/fixtures/acquisition-mobile-auth-server.mjs",
      env: { PRESENCE_AUTH_PORT: "3283" },
      url: "http://127.0.0.1:3283/health",
      reuseExistingServer: true,
    },
    {
      cwd: new URL("../..", import.meta.url).pathname,
      command: "node tests/e2e/fixtures/start-presence-next.mjs",
      env: {
        PRESENCE_AUTH_PORT: "3283",
        PRESENCE_QA_PORT: "3282",
        PRESENCE_QA_ROOT: "/tmp/brunova-acquisition-mobile-qa",
      },
      url: "http://127.0.0.1:3282/api/health",
      reuseExistingServer: true,
      timeout: 120000,
    },
  ],
})
