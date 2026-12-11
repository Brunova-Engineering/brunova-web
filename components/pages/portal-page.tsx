import "@/app/core-routes.css"
import Link from "next/link"
import { Container } from "@/components/layout/container"
import { RouteContext } from "@/components/layout/route-context"
import { Heading } from "@/components/layout/section-heading"
import { localizedPath, type Locale } from "@/lib/i18n"
import type { PortalSession } from "@/lib/acquisition-api"
import { PortalLogout } from "@/components/pages/portal-logout"
export function PortalPageView({
  locale,
  session,
  unavailable = false,
}: {
  locale: Locale
  session: PortalSession | null
  unavailable?: boolean
}) {
  const es = locale === "es"
  const acquisition = session?.actor.capabilities.includes("VIEW_ACQUISITION")
  const chamba = session?.actor.capabilities.includes("VIEW_CHAMBASCOUT")
  const brunia = session?.actor.capabilities.includes("VIEW_BRUNIA")
  const presence = session?.actor.capabilities.includes("VIEW_PRESENCE")
  return (
    <main
      className="route-page portal-page"
      data-authenticated={session ? "true" : undefined}
      id="main-content"
      tabIndex={-1}
      lang={locale}
    >
      {!session && (
        <RouteContext
          ariaLabel={es ? "Contexto de página" : "Page context"}
          items={[
            { href: localizedPath(locale, "/"), label: "Brunova" },
            { label: "Portal" },
          ]}
        />
      )}
      <Container className="portal-threshold">
        <div className="portal-threshold__identity">
          <p>{es ? "Espacio de trabajo seguro" : "Secure workspace"}</p>
          <Heading level={1}>
            {es ? "Portal Brunova" : "Brunova Portal"}
          </Heading>
          <p>
            {es
              ? "Un espacio seguro para los sistemas y operaciones disponibles para ti."
              : "A secure workspace for the systems and operations available to you."}
          </p>
        </div>
        <div className="portal-threshold__access">
          {unavailable ? (
            <p role="alert">
              {es
                ? "No se pudo verificar el acceso. Intenta de nuevo en unos momentos."
                : "Access could not be verified. Try again shortly."}
            </p>
          ) : !session ? (
            <>
              <p>
                {es
                  ? "Inicia sesión para ver los sistemas autorizados para tu identidad."
                  : "Sign in to see the systems authorized for your identity."}
              </p>
              <a
                className="action-link action-link--primary"
                href={`/portal/login?locale=${locale}`}
              >
                {es ? "Continuar con Google" : "Continue with Google"}
              </a>
            </>
          ) : acquisition || presence || brunia || chamba ? (
            <div
              className="portal-app-links"
              aria-label={
                es ? "Elegir espacio de trabajo" : "Choose a workspace"
              }
            >
              {acquisition && (
                <Link
                  className="portal-app-card"
                  aria-label={es ? "Adquisición" : "Acquisition"}
                  href={localizedPath(locale, "/portal/acquisition")}
                >
                  <span className="portal-app-card__icon" aria-hidden="true">
                    ↗
                  </span>
                  <strong>{es ? "Adquisición" : "Acquisition"}</strong>
                  <span>
                    {es
                      ? "Descubre empresas, sigue oportunidades y revisa el trabajo comercial."
                      : "Discover companies, follow opportunities and review commercial work."}
                  </span>
                  <span className="portal-app-card__action">
                    {es ? "Abrir Adquisición" : "Open Acquisition"} →
                  </span>
                </Link>
              )}
              {presence && (
                <Link
                  className="portal-app-card"
                  aria-label={es ? "Presencia" : "Presence"}
                  href={localizedPath(locale, "/portal/presence")}
                >
                  <span className="portal-app-card__icon" aria-hidden="true">
                    ✦
                  </span>
                  <strong>Presence Engine</strong>
                  <span>
                    {es
                      ? "Organiza ideas, revisa contenido y acompaña las conversaciones en redes."
                      : "Organize ideas, review content and follow social conversations."}
                  </span>
                  <span className="portal-app-card__action">
                    {es ? "Abrir Presence Engine" : "Open Presence Engine"} →
                  </span>
                </Link>
              )}
              {chamba && (
                <Link
                  className="portal-app-card"
                  aria-label="ChambaScout"
                  href={localizedPath(locale, "/portal/chambascout")}
                >
                  <span className="portal-app-card__icon" aria-hidden="true">
                    ↗
                  </span>
                  <strong>ChambaScout</strong>
                  <span>
                    {es
                      ? "Supervisa vacantes, candidaturas y corridas del producto."
                      : "Monitor jobs, applications and product runs."}
                  </span>
                  <span className="portal-app-card__action">
                    {es ? "Abrir ChambaScout" : "Open ChambaScout"} →
                  </span>
                </Link>
              )}
              {brunia && (
                <Link
                  className="portal-app-card"
                  aria-label="Brunia"
                  href={localizedPath(locale, "/portal/brunia")}
                >
                  <span className="portal-app-card__icon" aria-hidden="true">
                    <span className="portal-brunia-mark" />
                  </span>
                  <strong>Brunia</strong>
                  <span>
                    {es
                      ? "Supervisa usuarios, consumo de IA y protecciones de la aplicación."
                      : "Monitor users, AI usage and application safeguards."}
                  </span>
                  <span className="portal-app-card__action">
                    {es ? "Abrir Brunia" : "Open Brunia"} →
                  </span>
                </Link>
              )}
            </div>
          ) : (
            <p>
              {es
                ? "No hay aplicaciones disponibles para tu identidad en este momento."
                : "No applications are available for your identity at this time."}
            </p>
          )}
          {session && (
            <PortalLogout locale={locale} csrfToken={session.csrfToken} />
          )}
        </div>
      </Container>
    </main>
  )
}
