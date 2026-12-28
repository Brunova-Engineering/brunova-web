import { ChambaScoutPanel } from "@/components/chambascout/panel"
import { readPortalSession } from "@/lib/portal-session"
import { PortalPageView } from "@/components/pages/portal-page"
export const dynamic = "force-dynamic"
export const metadata = {
  title: "ChambaScout · Portal Brunova",
  robots: { index: false, follow: false },
}
export default async function Page() {
  const state = await readPortalSession()
  if (!state.session?.actor.capabilities.includes("VIEW_CHAMBASCOUT"))
    return <PortalPageView locale="es" {...state} />
  return <ChambaScoutPanel session={state.session} />
}
