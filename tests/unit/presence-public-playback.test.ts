// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest"
import { parsePublicPlayback } from "@/lib/presence-public-playback"
const media = {
  shortcode: "testcode",
  is_video: true,
  video_url: "https://video.cdninstagram.com/clip.mp4",
  display_url: "https://image.fbcdn.net/poster.jpg",
  dimensions: { width: 640, height: 1136 },
  owner: { username: "creator" },
}
function html(overrides = {}) {
  return `<script>const data={"contextJSON":${JSON.stringify(JSON.stringify({ context: { shortcode: "testcode", copyright_blocked: false }, gql_data: { shortcode_media: { ...media, ...overrides } } }))}};</script>`
}
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})
it("extracts only public matching media with trusted CDN destinations", () => {
  expect(parsePublicPlayback(html(), "testcode")).toMatchObject({
    kind: "video",
    author: "creator",
    width: 640,
    height: 1136,
  })
  expect(parsePublicPlayback(html(), "different")).toBeNull()
  for (const video_url of [
    "http://video.cdninstagram.com/x",
    "https://fbcdn.net.evil.test/x",
    "https://localhost/x",
    "https://user:secret@video.cdninstagram.com/x",
  ])
    expect(parsePublicPlayback(html({ video_url }), "testcode")).toBeNull()
  expect(parsePublicPlayback(html({ is_video: false }), "testcode")).toBeNull()
  expect(
    parsePublicPlayback(
      html({ dimensions: { width: NaN, height: 1 } }),
      "testcode",
    ),
  ).toBeNull()
  expect(
    parsePublicPlayback(html().replace("false", "true"), "testcode"),
  ).toBeNull()
  expect(parsePublicPlayback("blocked", "testcode")).toBeNull()
})
it("provider failure preserves the original embed rather than reporting a private post", async () => {
  vi.resetModules()
  const upstream = vi
    .fn()
    .mockResolvedValue(new Response("throttled", { status: 429 }))
  vi.stubGlobal("fetch", upstream)
  const { publicInstagramPlayback } =
    await import("@/lib/presence-public-playback")
  expect(
    await publicInstagramPlayback("https://www.instagram.com/reel/testcode/"),
  ).toBeNull()
  expect(upstream).toHaveBeenCalledWith(
    "https://www.instagram.com/p/testcode/embed/",
    expect.objectContaining({ redirect: "manual" }),
  )
  expect(
    await publicInstagramPlayback("https://www.instagram.com/reel/testcode/"),
  ).toBeNull()
  expect(upstream).toHaveBeenCalledTimes(1)
})
it("redirects and oversized documents never become playable media", async () => {
  vi.resetModules()
  const upstream = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { location: "http://127.0.0.1/secret" },
      }),
    )
    .mockResolvedValueOnce(
      new Response(html(), {
        headers: { "content-type": "text/html", "content-length": "2000001" },
      }),
    )
  vi.stubGlobal("fetch", upstream)
  const { publicInstagramPlayback } =
    await import("@/lib/presence-public-playback")
  expect(
    await publicInstagramPlayback("https://www.instagram.com/reel/redirect/"),
  ).toBeNull()
  expect(
    await publicInstagramPlayback("https://www.instagram.com/reel/oversize/"),
  ).toBeNull()
  expect(upstream).toHaveBeenCalledTimes(2)
})
