import { beforeEach, afterEach, expect, it, vi } from "vitest"
const mocks = vi.hoisted(() => ({ read: vi.fn(), fetch: vi.fn() }))
vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>()
  return {
    ...actual,
    readFile: mocks.read,
    default: { ...actual, readFile: mocks.read },
  }
})
import { readLocalPresenceRuntime } from "@/lib/local-presence-radar"
const token = "test-only-private-worker-token"
beforeEach(() => {
  mocks.read.mockImplementation(async (path: string) =>
    path.endsWith("presence-radar-connection.json")
      ? JSON.stringify({
          baseUrl: "http://127.0.0.1:19025",
          tokenFile: "/private/test-token",
        })
      : token,
  )
  mocks.fetch.mockReset()
  vi.stubGlobal("fetch", mocks.fetch)
})
afterEach(() => vi.unstubAllGlobals())
it("returns live activity without exposing private worker fields or credentials", async () => {
  mocks.fetch.mockResolvedValue(
    Response.json({
      run: {
        id: "11111111-1111-4111-8111-111111111111",
        started_at: "2026-12-12T23:47:00Z",
        status: "RUNNING",
        control_version: 3,
        control_intent: "PAUSED",
        control_state: "PAUSED",
        actor: "private-actor",
        summary: "private research context",
        secret: token,
      },
    }),
  )
  const result = await readLocalPresenceRuntime()
  expect(result?.available).toBe(true)
  expect(result?.run?.control_state).toBe("PAUSED")
  expect(JSON.stringify(result)).not.toContain(token)
  expect(JSON.stringify(result)).not.toContain("private research context")
  expect(JSON.stringify(result)).not.toContain("private-actor")
  expect(String(mocks.fetch.mock.calls.at(0)?.[0])).toBe(
    "http://127.0.0.1:19025/worker/runs/active",
  )
})
it("distinguishes an idle worker from an unavailable connection", async () => {
  mocks.fetch
    .mockResolvedValueOnce(Response.json({ run: null }))
    .mockRejectedValueOnce(Error("offline"))
  expect(await readLocalPresenceRuntime()).toEqual({
    available: true,
    run: null,
  })
  expect(await readLocalPresenceRuntime()).toEqual({
    available: false,
    run: null,
  })
})
it("only treats a missing bridge configuration as unconfigured", async () => {
  mocks.read.mockRejectedValueOnce(
    Object.assign(Error("absent"), { code: "ENOENT" }),
  )
  expect(await readLocalPresenceRuntime()).toBeUndefined()
  mocks.read.mockImplementation(async (path: string) => {
    if (path.endsWith("presence-radar-connection.json"))
      return JSON.stringify({
        baseUrl: "http://127.0.0.1:19025",
        tokenFile: "/private/missing",
      })
    throw Object.assign(Error("missing credential"), { code: "ENOENT" })
  })
  expect(await readLocalPresenceRuntime()).toEqual({
    available: false,
    run: null,
  })
})
it("rejects remote endpoints and malformed live status", async () => {
  mocks.read.mockResolvedValueOnce(
    JSON.stringify({
      baseUrl: "https://example.com",
      tokenFile: "/private/test-token",
    }),
  )
  expect(await readLocalPresenceRuntime()).toEqual({
    available: false,
    run: null,
  })
  expect(mocks.fetch).not.toHaveBeenCalled()
  mocks.fetch.mockResolvedValue(Response.json({ run: { status: "RUNNING" } }))
  expect(await readLocalPresenceRuntime()).toEqual({
    available: false,
    run: null,
  })
})
