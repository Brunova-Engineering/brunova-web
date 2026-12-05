import { defineConfig, devices } from "@playwright/test"

export default defineConfig({
  testDir: ".",
  testMatch: "presence-review.spec.ts",
  metadata: { presenceFixture: true },
  workers: 2,
  timeout: 45000,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3198",
    ...devices["Desktop Chrome"],
    extraHTTPHeaders: {
      cookie: "__Host-brunova_portal_session=presence-browser-fixture",
    },
    trace: "retain-on-failure",
  },
  webServer: [
    {
      cwd: new URL("../..", import.meta.url).pathname,
      command: `"${process.execPath}" tests/e2e/fixtures/presence-auth-server.mjs`,
      env: { PRESENCE_AUTH_PORT: "3199" },
      url: "http://127.0.0.1:3199/health",
      reuseExistingServer: false,
    },
    {
      cwd: new URL("../..", import.meta.url).pathname,
      command: `"${process.execPath}" tests/e2e/fixtures/start-presence-next.mjs`,
      env: {
        PRESENCE_QA_ROOT: "/tmp/brunova-engine-header-browser",
        PRESENCE_QA_PORT: "3198",
        PRESENCE_AUTH_PORT: "3199",
      },
      url: "http://127.0.0.1:3198/api/health",
      timeout: 120000,
      reuseExistingServer: false,
    },
  ],
})
