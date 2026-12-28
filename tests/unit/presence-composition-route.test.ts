// @vitest-environment node
import { beforeEach, describe, it, expect, vi } from "vitest"
const mocks = vi.hoisted(() => ({
  local: true,
  mutate: vi.fn(),
  proposal: vi.fn(),
  read: vi.fn(),
  radar: vi.fn(),
  preview: vi.fn(),
}))
vi.mock("@/lib/editorial-access", () => ({
  localEditorialPreview: () => mocks.local,
  editorialAccess: async (req: Request, write: boolean) =>
    write && req.headers.get("origin") !== new URL(req.url).origin
      ? new Response(null, { status: 403 })
      : { actor: "local", local: true },
}))
vi.mock("@/lib/local-presence-composition", () => ({
  compositionStore: {
    list: async () => [],
    mutate: mocks.mutate,
    proposal: mocks.proposal,
  },
}))
vi.mock("@/lib/local-presence-exploration", () => ({
  radarPreview: { list: mocks.preview },
}))
vi.mock("@/lib/editorial-memory", () => ({
  editorialMemory: async () => ({ read: mocks.read }),
}))
vi.mock("@/lib/local-presence-radar", () => ({ readLocalRadar: mocks.radar }))
import { GET, POST } from "@/app/api/presence-composition/route"
const projectId = "11111111-1111-4111-8111-111111111111",
  topicId = "22222222-2222-4222-8222-222222222222"
const generate = {
  action: "generate",
  commandId: "test-generation",
  platform: "LINKEDIN",
  projectId,
  topicId: null,
  formatId: null,
  idea: "",
}
function req(
  body: unknown,
  host = "http://localhost:3000",
  headers: Record<string, string> = {},
) {
  return new Request(host + "/api/presence-composition", {
    method: "POST",
    headers: {
      origin: host,
      "content-type": "application/json",
      "x-csrf-token": "local-preview",
      ...headers,
    },
    body: JSON.stringify(body),
  })
}
beforeEach(() => {
  vi.clearAllMocks()
  mocks.local = true
  mocks.preview.mockImplementation(async (items) => items)
  mocks.radar.mockResolvedValue({
    items: [
      {
        id: projectId,
        title: "Real project",
        research_track: "PROJECT",
        status: "IDENTIFIED",
        evidence: "Observed source",
      },
      {
        id: topicId,
        title: "Other channel topic",
        research_track: "SERVICE_TREND",
        platform: "INSTAGRAM",
        status: "IDENTIFIED",
      },
    ],
  })
  mocks.read.mockResolvedValue({
    version: 9,
    fields: { objective: "Approved objective" },
    references: [],
  })
  mocks.mutate.mockResolvedValue({ id: projectId })
})
describe("Composition HTTP boundary", () => {
  it("is unavailable on production/non-loopback and refuses foreign-origin or missing CSRF writes", async () => {
    mocks.local = false
    expect(
      (await GET(new Request("http://localhost:3000/api/presence-composition")))
        .status,
    ).toBe(404)
    mocks.local = true
    expect((await POST(req(generate, "https://brunova.mx"))).status).toBe(404)
    expect(
      (
        await POST(
          req(generate, undefined, { origin: "https://elsewhere.example" }),
        )
      ).status,
    ).toBe(403)
    expect(
      (await POST(req(generate, undefined, { "x-csrf-token": "" }))).status,
    ).toBe(403)
    expect(mocks.proposal).not.toHaveBeenCalled()
    expect(mocks.mutate).not.toHaveBeenCalled()
  })
  it("rejects a mismatched channel, unavailable project and overlarge requests before model invocation", async () => {
    expect((await POST(req({ ...generate, topicId }))).status).toBe(400)
    expect(
      (
        await POST(
          req({
            ...generate,
            projectId: "33333333-3333-4333-8333-333333333333",
          }),
        )
      ).status,
    ).toBe(400)
    expect(
      (await POST(req({ ...generate, idea: "x".repeat(66000) }))).status,
    ).toBe(413)
    expect(mocks.proposal).not.toHaveBeenCalled()
  })
  it("gets Rumbo and evidence on the server rather than accepting forged client context", async () => {
    vi.stubEnv("OPENAI_API_KEY", "synthetic-test-key")
    mocks.proposal.mockResolvedValue({ id: projectId, status: "PROPOSAL" })
    const response = await POST(
      req({
        ...generate,
        direction: { objective: "Forged" },
        sources: [{ evidence: "Invented" }],
      }),
    )
    expect(response.status).toBe(200)
    const brief = mocks.proposal.mock.calls[0]![1]
    expect(brief.direction.objective).toBe("Approved objective")
    expect(brief.directionVersion).toBe(9)
    expect(brief.sources[0].evidence).toBe("Observed source")
    vi.unstubAllEnvs()
  })
  it("returns a recoverable revision conflict without reporting a successful write", async () => {
    mocks.mutate.mockRejectedValueOnce(Error("REVISION_CONFLICT"))
    const response = await POST(
      req({
        action: "accept",
        id: projectId,
        version: 1,
        commandId: "accept-fixture",
      }),
    )
    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ code: "REVISION_CONFLICT" })
  })
})

it("respects locally discarded or exhausted Radar sources before generating", async () => {
  mocks.preview.mockImplementation(async (items) =>
    items.map((i: { id: string }) => ({ ...i, status: "ARCHIVED" })),
  )
  const response = await POST(req(generate))
  expect(response.status).toBe(400)
  expect((await response.json()).code).toBe("SOURCE_UNAVAILABLE")
  expect(mocks.proposal).not.toHaveBeenCalled()
})
