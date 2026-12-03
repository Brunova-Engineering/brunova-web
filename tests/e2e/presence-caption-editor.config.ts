import { defineConfig } from "@playwright/test"
import original from "./presence-review.config"

export default defineConfig({
  ...original,
  testMatch: "presence-caption-editor.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 90000,
  use: { ...original.use, isMobile: true, hasTouch: true },
  webServer: [
    {
      cwd: new URL("../..", import.meta.url).pathname,
      command: "node tests/e2e/fixtures/presence-auth-server.mjs",
      url: "http://127.0.0.1:3193/health",
      reuseExistingServer: true,
    },
    {
      cwd: new URL("../..", import.meta.url).pathname,
      command:
        "PRESENCE_QA_ROOT=/tmp/brunova-presence-caption-qa node tests/e2e/fixtures/start-presence-next.mjs",
      url: "http://127.0.0.1:3192/api/health",
      reuseExistingServer: false,
      timeout: 120000,
    },
  ],
})
