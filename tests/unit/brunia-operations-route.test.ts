// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest"

const readSession = vi.hoisted(() => vi.fn())
vi.mock("@/lib/portal-session", () => ({ readPortalSession: readSession }))
import { GET, POST } from "@/app/api/brunia/v1/operations/route"

const url = "https://brunova.mx/api/brunia/v1/operations"
const session = {
  actor: { email: "operator@brunova.mx", capabilities: ["VIEW_BRUNIA", "MANAGE_BRUNIA"] },
  csrfToken: "verified-csrf",
}
function post(body: object, origin = "https://brunova.mx", csrf = "verified-csrf") {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json", origin, "x-csrf-token": csrf },
    body: JSON.stringify(body),
  })
}
afterEach(() => {
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})
it("requires a verified Portal session and Brunia capability", async () => {
  readSession.mockResolvedValue({ session: null, unavailable: false })
  expect((await GET(new Request(url))).status).toBe(401)
  readSession.mockResolvedValue({ session: null, unavailable: true })
  expect((await GET(new Request(url))).status).toBe(503)
  readSession.mockResolvedValue({ session: { ...session, actor: { ...session.actor, capabilities: [] } }, unavailable: false })
  expect((await GET(new Request(url))).status).toBe(403)
  expect((await POST(post({ action: "archive_account", reason: "Archivo solicitado" }))).status).toBe(403)
})
it("rejects foreign origins and missing CSRF before forwarding a write", async () => {
  readSession.mockResolvedValue({ session, unavailable: false })
  vi.stubEnv("SITE_URL", "https://brunova.mx")
  const fetch = vi.fn()
  vi.stubGlobal("fetch", fetch)
  const body = { action: "archive_account", accountID: "11111111-1111-4111-8111-111111111111", reason: "Archivo solicitado" }
  expect((await POST(post(body, "https://other.test"))).status).toBe(403)
  expect((await POST(post(body, "https://brunova.mx", "wrong"))).status).toBe(403)
  expect(fetch).not.toHaveBeenCalled()
})
it("passes the browser's query and the verified actor to the private Store", async () => {
  readSession.mockResolvedValue({ session, unavailable: false })
  vi.stubEnv("SITE_URL", "https://brunova.mx")
  vi.stubEnv("BRUNIA_STORE_URL", "https://brunova.mx/_brunia_store")
  vi.stubEnv("BRUNIA_STORE_KEY", "store-test-key")
  vi.stubEnv("BRUNIA_AI_ADMIN_KEY", "admin-test-key")
  const fetch = vi.fn(async (...call: [string, RequestInit?]) => {
    expect(call[0]).toContain("/_brunia_store/internal/ai/admin")
    return Response.json({ ok: true })
  })
  vi.stubGlobal("fetch", fetch)
  expect((await GET(new Request(`${url}?view=events&days=7`))).status).toBe(200)
  expect(fetch.mock.calls[0]?.[0]).toBe("https://brunova.mx/_brunia_store/internal/ai/admin?view=events&days=7")
  const body = { action: "archive_account", accountID: "11111111-1111-4111-8111-111111111111", reason: "Archivo solicitado", actor: "forged@invalid.test" }
  expect((await POST(post(body))).status).toBe(200)
  const forwarded = JSON.parse(String(fetch.mock.calls[1]?.[1]?.body))
  expect(forwarded).toEqual({ ...body, actor: session.actor.email })
  expect(fetch.mock.calls[1]?.[1]?.headers).toMatchObject({ "x-store-key": "store-test-key", "x-brunia-admin-key": "admin-test-key" })
})
it("fails closed when the private Store configuration is absent", async () => {
  readSession.mockResolvedValue({ session, unavailable: false })
  expect((await GET(new Request(url))).status).toBe(503)
})

it("sends a courtesy grant push without exposing device tokens to the browser", async () => {
  readSession.mockResolvedValue({ session, unavailable: false })
  vi.stubEnv("SITE_URL", "https://brunova.mx")
  vi.stubEnv("BRUNIA_STORE_URL", "https://store.test")
  vi.stubEnv("BRUNIA_CLOUD_URL", "https://cloud.test")
  vi.stubEnv("BRUNIA_STORE_KEY", "store-test-key")
  vi.stubEnv("BRUNIA_AI_ADMIN_KEY", "admin-test-key")
  const token = "a".repeat(64)
  const fetch = vi.fn(async (destination: string, options?: RequestInit) => {
    if (destination.startsWith("https://store.test"))
      return Response.json({ ok: true, _plusPush: { devices: [[token, "development"]] } })
    expect(destination).toBe("https://cloud.test/internal/plus-grant-notify")
    expect(options?.headers).toMatchObject({ "x-store-key": "store-test-key" })
    expect(JSON.parse(String(options?.body))).toEqual({ devices: [[token, "development"]] })
    return Response.json({ available: true, attempted: 1, accepted: 1 })
  })
  vi.stubGlobal("fetch", fetch)
  const response = await POST(post({ action: "grant_complimentary", accountID: "11111111-1111-4111-8111-111111111111", reason: "Cortesía aprobada", expiresAt: null }))
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ ok: true, notification: "accepted" })
  expect(fetch).toHaveBeenCalledTimes(2)
})

it("forwards a courtesy termination as its own operation without sending a grant push", async () => {
  readSession.mockResolvedValue({ session, unavailable: false })
  vi.stubEnv("SITE_URL", "https://brunova.mx")
  vi.stubEnv("BRUNIA_STORE_URL", "https://store.test")
  vi.stubEnv("BRUNIA_STORE_KEY", "store-test-key")
  vi.stubEnv("BRUNIA_AI_ADMIN_KEY", "admin-test-key")
  const fetch = vi.fn(async (destination: string, options?: RequestInit) => {
    expect(destination).toBe("https://store.test/internal/ai/admin")
    expect(options?.method).toBe("POST")
    return Response.json({ ok: true })
  })
  vi.stubGlobal("fetch", fetch)
  const response = await POST(post({ action: "end_complimentary", accountID: "11111111-1111-4111-8111-111111111111", reason: "Cortesía terminada" }))
  expect(response.status).toBe(200)
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body))).toMatchObject({ action: "end_complimentary", actor: session.actor.email })
})
