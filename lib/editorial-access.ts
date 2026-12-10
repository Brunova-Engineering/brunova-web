import { readPortalSession } from "@/lib/portal-session"
export function localEditorialPreview() {
  return (
    process.env.NODE_ENV !== "production" &&
    process.env.PRESENCE_LOCAL_PREVIEW === "1"
  )
}
export async function editorialAccess(
  request: Request,
  write = false,
): Promise<{ actor: string; local: boolean; csrfToken: string } | Response> {
  const url = new URL(request.url)
  const local =
    localEditorialPreview() &&
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
  const origin = request.headers.get("origin")
  const canonical = process.env.SITE_URL
    ? new URL(process.env.SITE_URL).origin
    : url.origin
  if (write && origin !== (local ? url.origin : canonical))
    return Response.json({ code: "ORIGIN_REQUIRED" }, { status: 403 })
  if (local)
    return {
      actor: "jorgeaveraf@gmail.com",
      local: true,
      csrfToken: "local-preview",
    }
  if (process.env.NODE_ENV !== "production")
    return Response.json({ code: "NOT_FOUND" }, { status: 404 })
  const state = await readPortalSession()
  if (state.unavailable)
    return Response.json({ code: "SESSION_UNAVAILABLE" }, { status: 503 })
  if (!state.session)
    return Response.json({ code: "AUTHENTICATION_REQUIRED" }, { status: 401 })
  const capability = write ? "MANAGE_PRESENCE" : "VIEW_PRESENCE"
  if (!state.session.actor.capabilities.includes(capability))
    return Response.json({ code: "PRESENCE_ACCESS_REQUIRED" }, { status: 403 })
  if (write && request.headers.get("x-csrf-token") !== state.session.csrfToken)
    return Response.json({ code: "CSRF_REQUIRED" }, { status: 403 })
  return {
    actor: state.session.actor.email,
    local: false,
    csrfToken: state.session.csrfToken,
  }
}
