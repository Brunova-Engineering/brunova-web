vi.mock("@/lib/local-presence-composition", () => ({
  compositionStore: { list: async () => [] },
}))
import { beforeEach, describe, expect, it, vi } from "vitest"
const mocks = vi.hoisted(() => ({
  local: true,
  runtime: vi.fn().mockResolvedValue(undefined),
  diskRead: vi.fn().mockResolvedValue(JSON.stringify({ ideas: { items: [] } })),
  radar: vi
    .fn()
    .mockResolvedValue({ items: [{ id: "real-fact" }], batches: [] }),
  mutate: vi
    .fn()
    .mockResolvedValue({ status: 200, body: { item: { id: "one" } } }),
}))
vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>()
  return {
    ...actual,
    readFile: mocks.diskRead,
    default: { ...actual, readFile: mocks.diskRead },
  }
})
vi.mock("@/lib/local-presence-exploration", () => ({
  explorationPreview: { mutate: mocks.mutate },
  radarPreview: {
    mutate: mocks.mutate,
    list: async (items: unknown[]) => items,
    adaptations: async () => [],
    adaptedIdeas: async () => [],
    adaptedDrafts: async () => [],
    createDraft: mocks.mutate,
  },
}))
vi.mock("@/lib/editorial-access", () => ({
  localEditorialPreview: () => mocks.local,
  editorialAccess: async (request: Request) =>
    request.headers.get("origin") === new URL(request.url).origin
      ? { actor: "local", local: true }
      : Response.json({ code: "ORIGIN_REQUIRED" }, { status: 403 }),
}))
vi.mock("@/lib/local-presence-radar", () => ({
  readLocalRadar: mocks.radar,
  readLocalPresenceRuntime: mocks.runtime,
}))
import { GET, POST, PATCH } from "@/app/api/presence/v1/[...path]/route"
const ctx = { params: Promise.resolve({ path: ["ideas", "one", "priority"] }) }
const request = (
  url = "http://localhost:3000/api/presence/v1/ideas/one/priority",
  headers: Record<string, string> = {},
) =>
  new Request(url, {
    method: "POST",
    headers: {
      origin: "http://localhost:3000",
      "x-csrf-token": "local-preview",
      ...headers,
    },
    body: JSON.stringify({ commandId: "priority-command", priority: "HIGH" }),
  })
beforeEach(() => {
  mocks.local = true
  mocks.runtime.mockResolvedValue(undefined)
  mocks.diskRead.mockResolvedValue(JSON.stringify({ ideas: { items: [] } }))
  mocks.mutate.mockClear()
})
describe("local decision API isolation", () => {
  it("refuses production and non-loopback hosts without touching records", async () => {
    mocks.local = false
    expect((await POST(request(), ctx)).status).toBe(404)
    mocks.local = true
    expect(
      (
        await POST(
          request("https://brunova.mx/api/presence/v1/ideas/one/priority"),
          ctx,
        )
      ).status,
    ).toBe(404)
    expect(mocks.mutate).not.toHaveBeenCalled()
  })
  it("requires both same origin and the local CSRF token", async () => {
    expect(
      (await POST(request(undefined, { origin: "https://other.example" }), ctx))
        .status,
    ).toBe(403)
    expect(
      (await POST(request(undefined, { "x-csrf-token": "wrong" }), ctx)).status,
    ).toBe(403)
    expect(mocks.mutate).not.toHaveBeenCalled()
  })
  it("permits only local idea decisions; publishing and arbitrary writes remain blocked", async () => {
    expect((await POST(request(), ctx)).status).toBe(200)
    expect(mocks.mutate).toHaveBeenCalledOnce()
    expect(
      (
        await POST(request(), {
          params: Promise.resolve({
            path: ["drafts", "one", "approve-and-schedule"],
          }),
        })
      ).status,
    ).toBe(409)
    expect((await PATCH()).status).toBe(409)
    expect(mocks.mutate).toHaveBeenCalledOnce()
  })
})

it("Radar reads only verified worker inventory and fails closed instead of falling back to editorial ideas", async () => {
  const radarCtx = { params: Promise.resolve({ path: ["radar"] }) }
  const r = await GET(
    new Request("http://localhost:3000/api/presence/v1/radar"),
    radarCtx,
  )
  expect(await r.json()).toEqual({
    items: [{ id: "real-fact" }],
    batches: [],
    adaptations: [],
  })
  mocks.radar.mockRejectedValueOnce(Error("offline"))
  expect(
    (
      await GET(
        new Request("http://localhost:3000/api/presence/v1/radar"),
        radarCtx,
      )
    ).status,
  ).toBe(503)
  expect(
    (
      await GET(
        new Request("https://brunova.mx/api/presence/v1/radar"),
        radarCtx,
      )
    ).status,
  ).toBe(404)
})

describe("local header runtime", () => {
  it("replaces fixture activity with the live read-only worker state", async () => {
    mocks.diskRead.mockResolvedValue(
      JSON.stringify({
        dashboard: {
          latestRuns: [
            { id: "fixture", status: "RUNNING" },
            { id: "history", status: "COMPLETED" },
          ],
          ideas: 0,
          drafts: 0,
          awaitingReview: 0,
          activeAwaitingReview: 0,
          activePlatforms: [],
        },
      }),
    )
    mocks.runtime.mockResolvedValue({
      available: true,
      run: { id: "hp-run", status: "RUNNING", control_state: "PAUSED" },
    })
    const response = await GET(
      new Request("http://localhost:3000/api/presence/v1/dashboard"),
      { params: Promise.resolve({ path: ["dashboard"] }) },
    )
    const body = await response.json()
    expect(body.latestRuns.map((run: { id: string }) => run.id)).toEqual([
      "hp-run",
      "history",
    ])
    expect(body.localRuntime).toEqual({ available: true })
  })
  it("does not present a fixture run as active when the real worker is idle", async () => {
    mocks.diskRead.mockResolvedValue(
      JSON.stringify({
        dashboard: {
          latestRuns: [{ id: "fixture", status: "RUNNING" }],
          ideas: 0,
          drafts: 0,
          awaitingReview: 0,
          activeAwaitingReview: 0,
          activePlatforms: [],
        },
      }),
    )
    mocks.runtime.mockResolvedValue({ available: true, run: null })
    const response = await GET(
      new Request("http://localhost:3000/api/presence/v1/dashboard"),
      { params: Promise.resolve({ path: ["dashboard"] }) },
    )
    expect((await response.json()).latestRuns).toEqual([])
  })
  it("keeps unavailability distinct from idle and rejects nonlocal hosts", async () => {
    mocks.diskRead.mockResolvedValue(
      JSON.stringify({
        dashboard: {
          latestRuns: [],
          ideas: 0,
          drafts: 0,
          awaitingReview: 0,
          activeAwaitingReview: 0,
          activePlatforms: [],
        },
      }),
    )
    mocks.runtime.mockResolvedValue({ available: false, run: null })
    const response = await GET(
      new Request("http://localhost:3000/api/presence/v1/dashboard"),
      { params: Promise.resolve({ path: ["dashboard"] }) },
    )
    expect((await response.json()).localRuntime).toEqual({ available: false })
    const blocked = await GET(
      new Request("https://example.com/api/presence/v1/dashboard"),
      { params: Promise.resolve({ path: ["dashboard"] }) },
    )
    expect(blocked.status).toBe(404)
  })
})
