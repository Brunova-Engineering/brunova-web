import { readPortalSession } from "@/lib/portal-session"
import { mediaFailure, readPresenceMedia } from "@/lib/presence-media"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type MediaContext = { params: Promise<{ assetId: string }> }

async function serve(
  request: Request,
  context: MediaContext,
): Promise<Response> {
  const { session, unavailable } = await readPortalSession()
  if (unavailable) return mediaFailure(503, "session_unavailable")
  if (!session) return mediaFailure(401, "authentication_required")
  if (!session.actor.capabilities.includes("VIEW_PRESENCE"))
    return mediaFailure(403, "presence_access_required")
  const { assetId } = await context.params
  return readPresenceMedia(request, assetId)
}

export const GET = serve
export const HEAD = serve
