import { cp, mkdir, rm, symlink } from "node:fs/promises"
import { spawn } from "node:child_process"
import { join } from "node:path"
import { tmpdir } from "node:os"

const root = process.cwd()
const target =
  process.env.PRESENCE_QA_ROOT || join(tmpdir(), "brunova-presence-browser-qa")
await mkdir(target, { recursive: true })
for (const name of ["app", "components", "content", "lib", "public", "types"]) {
  await rm(join(target, name), { recursive: true, force: true })
  try {
    await cp(join(root, name), join(target, name), { recursive: true })
  } catch (error) {
    if (error.code !== "ENOENT") throw error
  }
}
for (const name of [
  "next.config.ts",
  "postcss.config.mjs",
  "tsconfig.json",
  "package.json",
  "tokens.css",
  "next-env.d.ts",
]) {
  try {
    await cp(join(root, name), join(target, name))
  } catch (error) {
    if (error.code !== "ENOENT") throw error
  }
}
await rm(join(target, "node_modules"), { force: true })
await symlink(join(root, "node_modules"), join(target, "node_modules"), "dir")
const child = spawn(
  process.execPath,
  [
    join(root, "node_modules/next/dist/bin/next"),
    "dev",
    "--webpack",
    "--hostname",
    "127.0.0.1",
    "--port",
    process.env.PRESENCE_QA_PORT || "3192",
  ],
  {
    cwd: target,
    stdio: "inherit",
    env: {
      ...process.env,
      SITE_URL: "https://brunova.mx",
      SEO_INDEXING_ENABLED: "false",
      PORTAL_BACKEND_INTERNAL_URL: `http://127.0.0.1:${process.env.PRESENCE_AUTH_PORT || "3193"}`,
    },
  },
)
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill(signal))
child.on("exit", (code) => process.exit(code || 0))
