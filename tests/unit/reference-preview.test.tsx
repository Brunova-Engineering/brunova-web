import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import {
  measuredEmbedHeight,
  ReferencePreview,
} from "@/components/presence/reference-preview"
beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
it("accepts measured height only from the displayed frame at the exact origin", () => {
  const source = {} as Window
  const event = {
    source,
    origin: "https://www.instagram.com",
    data: JSON.stringify({ type: "MEASURE", details: { height: 668.2 } }),
  }
  expect(measuredEmbedHeight(event, source, event.origin)).toBe(669)
  expect(
    measuredEmbedHeight(
      { ...event, source: {} as Window },
      source,
      event.origin,
    ),
  ).toBeNull()
  expect(
    measuredEmbedHeight(
      { ...event, origin: "https://www.instagram.com.evil.test" },
      source,
      event.origin,
    ),
  ).toBeNull()
  for (const height of [0, -1, 99999, "668", NaN])
    expect(
      measuredEmbedHeight(
        { ...event, data: { type: "MEASURE", details: { height } } },
        source,
        event.origin,
      ),
    ).toBeNull()
  expect(
    measuredEmbedHeight({ ...event, data: "invalid" }, source, event.origin),
  ).toBeNull()
})
it("keeps native playback and does not substitute a stop button for mute", () => {
  render(
    <ReferencePreview
      url="https://www.instagram.com/reel/Dgk_TxyuXDT/"
      channel="Instagram"
    />,
  )
  expect(
    screen.getByTitle("Vista previa de referencia de Instagram"),
  ).toHaveAttribute("scrolling", "no")
  expect(
    screen.queryByRole("button", { name: /Detener|Volver a cargar/ }),
  ).not.toBeInTheDocument()
})
it("uses only the native player controls without a duplicate audio button", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          playback: {
            kind: "video",
            src: "https://video.cdninstagram.com/clip.mp4",
            poster: null,
            width: 640,
            height: 1136,
            author: "creator",
          },
        }),
        { headers: { "content-type": "application/json" } },
      ),
    ),
  )
  render(
    <ReferencePreview
      referenceId="00000000-0000-4000-8000-000000000001"
      url="https://www.instagram.com/reel/testcode/"
      channel="Instagram"
    />,
  )
  await screen.findByText("Instagram · @creator")
  const video = document.querySelector("video")!
  expect(video.controls).toBe(true)
  expect(video.muted).toBe(true)
  expect(
    screen.queryByRole("button", { name: /Silenciar|Activar sonido/ }),
  ).not.toBeInTheDocument()
  expect(video.src).toContain(
    "/api/presence-assistant/reference-preview/media?referenceId=",
  )
})
