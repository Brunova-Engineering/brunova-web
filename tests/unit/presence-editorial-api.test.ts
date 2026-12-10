// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
vi.mock("@/lib/editorial-memory", () => ({
  editorialMemory: async () => ({
    read: async () => ({
      version: 0,
      fields: {},
      turns: [],
      decisions: [],
      commands: [],
      updatedAt: null,
    }),
    mutate: vi.fn(async () => ({})),
  }),
}))
const valid = {
  section: "Rumbo",
  channel: "Instagram",
  context: {},
  messages: [{ role: "user", content: "Una idea en bruto" }],
}
const result = {
  reply: "Una propuesta concreta.",
  suggestion: {
    field: "offer",
    text: "Menos trabajo repetido, más atención para tus clientes.",
    reason: "Explica un beneficio claro.",
  },
}
function req(body: unknown = valid, origin = "http://localhost:3000") {
  return new Request("http://localhost:3000/api/local-assistant", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(body),
  })
}
async function route() {
  return import("@/app/api/local-assistant/route")
}
beforeEach(() => {
  vi.resetModules()
  vi.stubEnv("PRESENCE_LOCAL_PREVIEW", "1")
  vi.stubEnv("OPENAI_API_KEY", "unit-test-only")
  vi.stubEnv("OPENAI_MODEL", "gpt-5-mini")
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})
describe("local editorial boundary", () => {
  it("never exposes the API key through readiness", async () => {
    const { GET } = await route()
    const text = await (
      await GET(new Request("http://localhost:3000/api/local-assistant"))
    ).text()
    expect(text).toContain("configured")
    expect(text).not.toContain("unit-test-only")
  })
  it("denies external origins and invalid history without calling OpenAI", async () => {
    const upstream = vi.fn()
    vi.stubGlobal("fetch", upstream)
    const { POST } = await route()
    expect((await POST(req(valid, "https://example.invalid"))).status).toBe(403)
    expect(
      (
        await POST(
          req({ ...valid, messages: [{ role: "system", content: "bad" }] }),
        )
      ).status,
    ).toBe(400)
    expect(upstream).not.toHaveBeenCalled()
  })
  it("requires target and rough text in improvement mode", async () => {
    const upstream = vi.fn()
    vi.stubGlobal("fetch", upstream)
    const { POST } = await route()
    expect((await POST(req({ ...valid, mode: "improve" }))).status).toBe(400)
    expect(upstream).not.toHaveBeenCalled()
  })
  it("fails closed outside local preview", async () => {
    vi.stubEnv("PRESENCE_LOCAL_PREVIEW", "0")
    const { POST } = await route()
    expect((await POST(req())).status).toBe(404)
  })
  it("requests structured output without storing provider conversation", async () => {
    const upstream = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        output: [
          { type: "reasoning" },
          {
            type: "message",
            content: [{ type: "output_text", text: JSON.stringify(result) }],
          },
        ],
      }),
    )
    vi.stubGlobal("fetch", upstream)
    const { POST } = await route()
    const response = await POST(
      req({
        ...valid,
        mode: "improve",
        field: "offer",
        draft: "quiero ayudar",
      }),
    )
    expect(response.status).toBe(200)
    expect((await response.json()).suggestion).toEqual(result.suggestion)
    const sent = JSON.parse(upstream.mock.calls[0]![1]!.body as string)
    expect(sent.store).toBe(false)
    expect(sent.text.format.type).toBe("json_schema")
    expect(sent.input[0].content).toContain("suggestion.field=offer")
  })
  it("rejects a structurally valid answer aimed at the wrong field", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        Response.json({
          output: [
            {
              type: "message",
              content: [
                {
                  type: "output_text",
                  text: JSON.stringify({
                    ...result,
                    suggestion: { ...result.suggestion, field: "audience" },
                  }),
                },
              ],
            },
          ],
        }),
      ),
    )
    const { POST } = await route()
    expect(
      (
        await POST(
          req({ ...valid, mode: "improve", field: "offer", draft: "idea" }),
        )
      ).status,
    ).toBe(502)
  })
  it.each([401, 429, 500])("sanitizes provider %i failures", async (status) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("private upstream body", { status })),
    )
    const { POST } = await route()
    const response = await POST(req())
    const text = await response.text()
    expect(response.status).toBe(status === 429 ? 429 : 502)
    expect(text).not.toContain("private upstream")
    expect(text).not.toContain("unit-test-only")
  })
  it("rejects malformed model output without mutating anything", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        Response.json({
          output: [
            {
              type: "message",
              content: [{ type: "output_text", text: "not json" }],
            },
          ],
        }),
      ),
    )
    const { POST } = await route()
    const r = await POST(req())
    expect(r.status).toBe(502)
    expect((await r.json()).code).toBe("INVALID_RESPONSE")
  })
  it("rejects oversized requests before the provider", async () => {
    const upstream = vi.fn()
    vi.stubGlobal("fetch", upstream)
    const { POST } = await route()
    expect(
      (await POST(req({ ...valid, context: { x: "x".repeat(61000) } }))).status,
    ).toBe(413)
    expect(upstream).not.toHaveBeenCalled()
  })
})
