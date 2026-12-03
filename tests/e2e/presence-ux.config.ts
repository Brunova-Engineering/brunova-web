import { defineConfig, devices } from "@playwright/test"

export default defineConfig({
  testDir: ".",
  testMatch: "presence-ux.spec.ts",
  metadata: { presenceFixture: true },
  fullyParallel: false,
  workers: 1,
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
  reporter: "list",
  timeout: 60000,
  use: {
    baseURL: "http://127.0.0.1:3292",
    ...devices["Desktop Chrome"],
    extraHTTPHeaders: {
      cookie: "__Host-brunova_portal_session=presence-browser-fixture",
    },
    trace: "retain-on-failure",
  },
  webServer: [
    {
      cwd: new URL("../..", import.meta.url).pathname,
      command: "node tests/e2e/fixtures/presence-ux-auth.mjs",
      url: "http://127.0.0.1:3293/health",
      reuseExistingServer: false,
    },
    {
      cwd: new URL("../..", import.meta.url).pathname,
      command:
        "PRESENCE_QA_ROOT=/tmp/brunova-presence-full-ux-qa PRESENCE_QA_PORT=3292 PRESENCE_AUTH_PORT=3293 node tests/e2e/fixtures/start-presence-next.mjs",
      url: "http://127.0.0.1:3292/api/health",
      reuseExistingServer: false,
      timeout: 120000,
    },
  ],
})
