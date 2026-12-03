import { defineConfig } from "@playwright/test"
import base from "../../playwright.config"
export default defineConfig(base, {
  testDir: ".",
  testMatch: "mobile-public.spec.ts",
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
})
