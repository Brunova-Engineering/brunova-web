import { readFile } from "node:fs/promises"
import { join, isAbsolute } from "node:path"

// Private local bridge: credentials stay on the server, never in browser payloads.
async function readWorker(path: "/worker/radar" | "/worker/runs/active") {
  let rawConfig: string
  try {
    rawConfig = await readFile(
      join(process.cwd(), ".qa-artifacts/presence-radar-connection.json"),
      "utf8",
    )
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT")
      throw Object.assign(Error("LOCAL_BRIDGE_NOT_CONFIGURED"), {
        code: "LOCAL_BRIDGE_NOT_CONFIGURED",
      })
    throw error
  }
  const config = JSON.parse(rawConfig)
  const base = new URL(config.baseUrl)
  if (
    base.protocol !== "http:" ||
    base.hostname !== "127.0.0.1" ||
    base.username ||
    base.password ||
    !isAbsolute(config.tokenFile)
  )
    throw Error("INVALID_LOCAL_RADAR_BRIDGE")
  const token = (await readFile(config.tokenFile, "utf8")).trim()
  const response = await fetch(new URL(path, base), {
    headers: { authorization: `Bearer ${token}` },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) throw Error("RADAR_UNAVAILABLE")
  return response.json()
}

export async function readLocalRadar() {
  const data = await readWorker("/worker/radar")
  if (!Array.isArray(data.items) || !Array.isArray(data.batches))
    throw Error("INVALID_RADAR_RESPONSE")
  return data
}

export async function readLocalPresenceRuntime() {
  try {
    const data = await readWorker("/worker/runs/active")
    if (data.run === null) return { available: true as const, run: null }
    const run = data.run
    if (
      !run ||
      !/^[a-f0-9-]{36}$/.test(run.id) ||
      run.status !== "RUNNING" ||
      !Number.isFinite(Date.parse(run.started_at))
    )
      throw Error("INVALID_WORKER_RUN")
    return {
      available: true as const,
      run: {
        id: run.id,
        status: "RUNNING",
        started_at: run.started_at,
        ended_at: null,
        summary: null,
        control_version: Number.isInteger(run.control_version)
          ? run.control_version
          : 0,
        control_intent: ["RUNNING", "PAUSED", "CANCELLED"].includes(
          run.control_intent,
        )
          ? run.control_intent
          : "RUNNING",
        control_state: ["RUNNING", "PAUSED", "CANCELLED"].includes(
          run.control_state,
        )
          ? run.control_state
          : "RUNNING",
      },
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "LOCAL_BRIDGE_NOT_CONFIGURED")
      return undefined
    return { available: false as const, run: null }
  }
}
