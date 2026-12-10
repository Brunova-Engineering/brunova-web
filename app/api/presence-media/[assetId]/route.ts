import { readPortalSession } from "@/lib/portal-session"
import { localEditorialPreview } from "@/lib/editorial-access"
import { readPresenceMedia } from "@/lib/presence-media"
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
async function serve(
  request: Request,
  ctx: { params: Promise<{ assetId: string }> },
) {
  if (!localEditorialPreview()) {
    const state = await readPortalSession()
    if (state.unavailable) return new Response(null, { status: 503 })
    if (!state.session) return new Response(null, { status: 401 })
    if (!state.session.actor.capabilities.includes("VIEW_PRESENCE"))
      return new Response(null, { status: 403 })
  }
  return readPresenceMedia(request, (await ctx.params).assetId)
}
export const GET = serve
export const HEAD = serve
