import { readPortalSession } from "@/lib/portal-session"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const actions = new Set([
  "pause", "release", "policy", "suspend", "restore", "reset_usage",
  "grant_complimentary", "pause_complimentary", "archive_account", "show_account", "auto_visibility",
])

function reply(code: string, status: number) {
  return Response.json({ error: code }, { status, headers: { "cache-control": "no-store" } })
}

async function access(request: Request, write: boolean) {
  const state = await readPortalSession()
  if (state.unavailable) return reply("session_unavailable", 503)
  if (!state.session) return reply("authentication_required", 401)
  if (!state.session.actor.capabilities.includes(write ? "MANAGE_BRUNIA" : "VIEW_BRUNIA"))
    return reply("access_denied", 403)
  if (write) {
    const canonical = process.env.SITE_URL && new URL(process.env.SITE_URL).origin
    if (!canonical || request.headers.get("origin") !== canonical)
      return reply("origin_required", 403)
    if (request.headers.get("x-csrf-token") !== state.session.csrfToken)
      return reply("csrf_required", 403)
  }
  return state.session
}

async function forward(path: string, method: "GET" | "POST", body?: object) {
  const origin = process.env.BRUNIA_STORE_URL?.replace(/\/+$/, "")
  const storeKey = process.env.BRUNIA_STORE_KEY
  const adminKey = process.env.BRUNIA_AI_ADMIN_KEY
  if (!origin || !storeKey || !adminKey) return reply("store_unavailable", 503)
  try {
    const response = await fetch(`${origin}/internal/ai/admin${path}`, {
      method,
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
      headers: {
        "x-store-key": storeKey,
        "x-brunia-admin-key": adminKey,
        ...(body ? { "content-type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
    const result = await response.json().catch(() => null)
    if (!result || typeof result !== "object") return reply("store_unavailable", 502)
    let notification: "accepted" | "no_devices" | "unavailable" | undefined
    if (method === "POST" && body && "action" in body && body.action === "grant_complimentary" && response.ok) {
      const push = (result as { _plusPush?: { devices?: [string, string][] } })._plusPush
      if (push?.devices) {
        if (push.devices.length === 0) {
          notification = "no_devices"
        } else {
          const cloud = process.env.BRUNIA_CLOUD_URL?.replace(/\/+$/, "")
          if (cloud?.startsWith("https://")) {
            try {
              const pushed = await fetch(`${cloud}/internal/plus-grant-notify`, {
                method: "POST", cache: "no-store", signal: AbortSignal.timeout(12000),
                headers: { "x-store-key": storeKey, "content-type": "application/json" },
                body: JSON.stringify({ devices: push.devices }),
              })
              const delivery = await pushed.json().catch(() => null) as { accepted?: number } | null
              notification = pushed.ok && (delivery?.accepted ?? 0) > 0 ? "accepted" : "unavailable"
            } catch {
              notification = "unavailable"
            }
          } else {
            notification = "unavailable"
          }
        }
      }
    }
    const safeResult = Object.fromEntries(Object.entries(result).filter(([key]) => key !== "_plusPush"))
    return Response.json({ ...safeResult, ...(notification ? { notification } : {}) }, {
      status: response.status,
      headers: { "cache-control": "no-store" },
    })
  } catch {
    return reply("store_unavailable", 503)
  }
}

export async function GET(request: Request) {
  const session = await access(request, false)
  if (session instanceof Response) return session
  const query = new URL(request.url).search
  return forward(query, "GET")
}

export async function POST(request: Request) {
  const session = await access(request, true)
  if (session instanceof Response) return session
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return reply("invalid_request", 400)
  let raw: string
  try {
    raw = await request.text()
  } catch {
    return reply("invalid_request", 400)
  }
  if (raw.length > 30000) return reply("request_too_large", 413)
  let input: Record<string, unknown>
  try {
    input = JSON.parse(raw)
  } catch {
    return reply("invalid_request", 400)
  }
  if (!input || typeof input !== "object" || Array.isArray(input) ||
    typeof input.action !== "string" || !actions.has(input.action) ||
    typeof input.reason !== "string" || input.reason.trim().length < 3 || input.reason.length > 300)
    return reply("invalid_request", 400)
  // The actor is always the verified Portal session, never the browser's claim.
  return forward("", "POST", { ...input, actor: session.actor.email })
}
