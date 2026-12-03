import { defineConfig } from "@playwright/test"
import original from "./presence-ux.config"

export default defineConfig({
  ...original,
  testMatch: "presence-active-targets.spec.ts",
})
