import { PresencePageView } from "@/components/presence/page-view"
import { readPortalSession } from "@/lib/portal-session"
import { PortalPageView } from "@/components/pages/portal-page"
import { localEditorialPreview } from "@/lib/editorial-access"
export const dynamic = "force-dynamic"
export default async function Page() {
  if (!localEditorialPreview()) {
    const state = await readPortalSession()
    if (!state.session?.actor.capabilities.includes("VIEW_PRESENCE"))
      return <PortalPageView locale="es" {...state} />
    return <PresencePageView locale="es" session={state.session} />
  }
  return (
    <>
      <PresencePageView
        localPreview
        locale="es"
        session={{
          authenticated: true,
          actor: {
            email: "jorgeaveraf@gmail.com",
            capabilities: ["VIEW_PRESENCE", "MANAGE_PRESENCE"],
          },
          csrfToken: "local-preview",
          expiresAt: "2099-01-01T00:00:00Z",
        }}
      />
    </>
  )
}
