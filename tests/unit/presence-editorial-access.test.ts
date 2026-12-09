// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
const session = vi.hoisted(() => ({ read: vi.fn() }))
vi.mock("@/lib/portal-session", () => ({ readPortalSession: session.read }))
import { editorialAccess } from "@/lib/editorial-access"
const request = (csrf?: string, origin = "https://brunova.mx") =>
  new Request("https://brunova.mx/api/presence-assistant/memory", {
    headers: { origin, ...(csrf ? { "x-csrf-token": csrf } : {}) },
  })
beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production")
  vi.stubEnv("PRESENCE_LOCAL_PREVIEW", "1")
  vi.stubEnv("SITE_URL", "https://brunova.mx")
  session.read.mockResolvedValue({
    unavailable: false,
    session: {
      csrfToken: "verified-token",
      actor: {
        email: "verified@brunova.mx",
        capabilities: ["VIEW_PRESENCE", "MANAGE_PRESENCE"],
      },
    },
  })
})
afterEach(() => vi.unstubAllEnvs())
describe("production editorial authorization", () => {
  it("uses verified identity even when the local preview flag is present", async () => {
    expect(await editorialAccess(request("verified-token"), true)).toEqual({
      actor: "verified@brunova.mx",
      local: false,
      csrfToken: "verified-token",
    })
  })
  it("requires login", async () => {
    session.read.mockResolvedValue({ unavailable: false, session: null })
    expect(((await editorialAccess(request())) as Response).status).toBe(401)
  })
  it("allows read-only users to read but not edit or chat", async () => {
    session.read.mockResolvedValue({
      session: {
        csrfToken: "verified-token",
        actor: { email: "viewer@brunova.mx", capabilities: ["VIEW_PRESENCE"] },
      },
    })
    expect(await editorialAccess(request())).not.toBeInstanceOf(Response)
    expect(
      ((await editorialAccess(request("verified-token"), true)) as Response)
        .status,
    ).toBe(403)
  })
  it("requires both the canonical origin and session CSRF token", async () => {
    expect(((await editorialAccess(request(), true)) as Response).status).toBe(
      403,
    )
    expect(
      ((await editorialAccess(request("wrong"), true)) as Response).status,
    ).toBe(403)
    expect(
      (
        (await editorialAccess(
          request("verified-token", "https://other.invalid"),
          true,
        )) as Response
      ).status,
    ).toBe(403)
  })
})
