// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest"
const fixture = vi.hoisted(() => ({
  access: vi.fn(),
  read: vi.fn(),
  playback: vi.fn(),
}))
vi.mock("@/lib/editorial-access", () => ({ editorialAccess: fixture.access }))
vi.mock("@/lib/editorial-memory", () => ({
  editorialMemory: async () => ({ read: fixture.read }),
}))
vi.mock("@/lib/presence-public-playback", () => ({
  publicInstagramPlayback: fixture.playback,
}))
const id = "00000000-0000-4000-8000-000000000001"
const request = (
  query = `channel=Instagram&referenceId=${id}`,
  headers?: Record<string, string>,
) =>
  new Request(
    `http://localhost:3000/api/presence-assistant/reference-preview?${query}`,
    { headers },
  )
beforeEach(() => {
  fixture.access.mockResolvedValue({ actor: "Jorge" })
  fixture.read.mockResolvedValue({
    references: [{ id, url: "https://www.instagram.com/reel/testcode/" }],
  })
  fixture.playback.mockReset().mockResolvedValue({
    kind: "video",
    src: "https://video.cdninstagram.com/clip.mp4",
  })
})
afterEach(() => vi.unstubAllGlobals())
it("requires read access before consulting memory or a provider", async () => {
  fixture.access.mockResolvedValueOnce(new Response(null, { status: 401 }))
  const { GET } =
    await import("@/app/api/presence-assistant/reference-preview/route")
  expect((await GET(request())).status).toBe(401)
  expect(fixture.playback).not.toHaveBeenCalled()
})
it("does not turn user-supplied URLs or missing references into a fetch proxy", async () => {
  const { GET } =
    await import("@/app/api/presence-assistant/reference-preview/route")
  expect(
    (
      await GET(
        request("channel=Instagram&referenceId=invalid&url=https://evil.test"),
      )
    ).status,
  ).toBe(400)
  fixture.read.mockResolvedValueOnce({ references: [] })
  expect((await GET(request())).status).toBe(404)
  expect(fixture.playback).not.toHaveBeenCalled()
})
it("keeps provider unavailability distinct from reference privacy", async () => {
  fixture.playback.mockResolvedValueOnce(null)
  const { GET } =
    await import("@/app/api/presence-assistant/reference-preview/route")
  const response = await GET(request())
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ playback: null })
})
it("streams a single byte range and rejects invalid or redirected responses", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(new Uint8Array([1, 2]), {
        status: 206,
        headers: {
          "content-type": "video/mp4",
          "content-range": "bytes 0-1/20",
          "content-length": "2",
        },
      }),
    )
    .mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { location: "https://evil.test" },
      }),
    )
  vi.stubGlobal("fetch", fetcher)
  const { GET } =
    await import("@/app/api/presence-assistant/reference-preview/media/route")
  expect(
    (await GET(request(undefined, { range: "bytes=0-1,5-7" }))).status,
  ).toBe(416)
  const response = await GET(request(undefined, { range: "bytes=0-1" }))
  expect(response.status).toBe(206)
  expect(response.headers.get("content-range")).toBe("bytes 0-1/20")
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(
    new Uint8Array([1, 2]),
  )
  expect(fetcher).toHaveBeenCalledWith(
    "https://video.cdninstagram.com/clip.mp4",
    expect.objectContaining({
      headers: { Range: "bytes=0-1" },
      redirect: "manual",
    }),
  )
  expect((await GET(request())).status).toBe(502)
})
