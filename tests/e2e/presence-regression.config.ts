import { defineConfig } from "@playwright/test"
import caption from "./presence-caption-editor.config"

export default defineConfig({
  ...caption,
  testMatch: ["presence-caption-editor.spec.ts", "presence-review.spec.ts"],
  outputDir: "/tmp/presence-prior-flow-regression",
})
