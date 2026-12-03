// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest"
const readSession = vi.hoisted(() => vi.fn())
const readMedia = vi.hoisted(() => vi.fn())
vi.mock("@/lib/portal-session", () => ({ readPortalSession: readSession }))
vi.mock("@/lib/presence-media", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/presence-media")>()),
  readPresenceMedia: readMedia,
}))
import { GET, HEAD } from "@/app/api/presence-media/[assetId]/route"
const context = {
  params: Promise.resolve({ assetId: "33144b82-415a-45de-8a22-2d1e16bb955b" }),
}
const request = new Request(
  "https://brunova.mx/api/presence-media/33144b82-415a-45de-8a22-2d1e16bb955b",
)
afterEach(() => vi.clearAllMocks())
it("requires a backend-verified session and capability before accessing disk", async () => {
  readSession.mockResolvedValue({ session: null, unavailable: false })
  expect((await GET(request, context)).status).toBe(401)
  readSession.mockResolvedValue({ session: null, unavailable: true })
  expect((await GET(request, context)).status).toBe(503)
  readSession.mockResolvedValue({
    session: { actor: { capabilities: ["VIEW_ACQUISITION"] } },
    unavailable: false,
  })
  expect((await GET(request, context)).status).toBe(403)
  expect(readMedia).not.toHaveBeenCalled()
})
it("passes only the registered UUID to the fixed-root media reader", async () => {
  readSession.mockResolvedValue({
    session: { actor: { capabilities: ["VIEW_PRESENCE"] } },
    unavailable: false,
  })
  readMedia.mockResolvedValue(new Response(null, { status: 200 }))
  expect((await GET(request, context)).status).toBe(200)
  expect(readMedia).toHaveBeenCalledWith(
    request,
    "33144b82-415a-45de-8a22-2d1e16bb955b",
  )
  expect((await HEAD(request, context)).status).toBe(200)
})
