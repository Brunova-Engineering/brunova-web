import { defineConfig } from "@playwright/test"
import caption from "./presence-caption-editor.config"

export default defineConfig({
  ...caption,
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
  testMatch: ["presence-caption-editor.spec.ts", "presence-review.spec.ts"],
  outputDir: "/tmp/presence-prior-flow-regression",
})
