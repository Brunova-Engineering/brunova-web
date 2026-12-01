import { BruniaPanel } from "@/components/brunia/panel"
import { readPortalSession } from "@/lib/portal-session"
import { PortalPageView } from "@/components/pages/portal-page"
export const dynamic = "force-dynamic"
export const metadata = {
  title: "Brunia · Portal Brunova",
  robots: { index: false, follow: false },
}
export default async function Page() {
  const state = await readPortalSession()
  if (!state.session?.actor.capabilities.includes("VIEW_BRUNIA"))
    return <PortalPageView locale="es" {...state} />
  return <BruniaPanel session={state.session} />
}
