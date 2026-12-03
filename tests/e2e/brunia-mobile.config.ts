import { defineConfig, devices } from "@playwright/test"
export default defineConfig({
  testDir: ".",
  testMatch: "brunia-mobile.spec.ts",
  metadata: { bruniaMobileFixture: true },
  fullyParallel: true,
  reporter: "list",
  timeout: 45000,
  use: {
    baseURL: "http://127.0.0.1:3196",
    ...devices["Desktop Chrome"],
    extraHTTPHeaders: {
      cookie: "__Host-brunova_portal_session=brunia-mobile-fixture",
    },
    trace: "retain-on-failure",
  },
  webServer: [
    {
      cwd: new URL("../..", import.meta.url).pathname,
      command: "node tests/e2e/fixtures/brunia-auth-server.mjs",
      env: { PRESENCE_AUTH_PORT: "3197" },
      url: "http://127.0.0.1:3197/health",
      reuseExistingServer: false,
    },
    {
      cwd: new URL("../..", import.meta.url).pathname,
      command: "node tests/e2e/fixtures/start-presence-next.mjs",
      env: {
        PRESENCE_QA_PORT: "3196",
        PRESENCE_AUTH_PORT: "3197",
        PRESENCE_QA_ROOT: "/tmp/brunova-brunia-mobile-qa",
      },
      url: "http://127.0.0.1:3196/api/health",
      reuseExistingServer: false,
      timeout: 120000,
    },
  ],
})
