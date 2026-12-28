"use client"

import Link from "next/link"
import { BrunovaLogo } from "@/components/brand/brunova-logo"
import { Container } from "@/components/layout/container"
import { SiteUtilities } from "@/components/preferences/site-utilities"
import { localizedPath, type Locale } from "@/lib/i18n"

export function workspaceContext(pathname: string, locale: Locale) {
  const path = pathname.replace(/^\/es(?=\/|$)/, "")
  const es = locale === "es"
  if (path === "/portal/presence" || path.startsWith("/portal/presence/"))
    return {
      label: "Presence",
      detail: es ? "Estudio creativo" : "Creative studio",
    }
  if (path === "/portal/acquisition" || path.startsWith("/portal/acquisition/"))
    return {
      label: es ? "Adquisición" : "Acquisition",
      detail: es ? "Conversaciones y ventas" : "Conversations and sales",
    }
  if (path === "/portal/chambascout" || path.startsWith("/portal/chambascout/"))
    return {
      label: "ChambaScout",
      detail: es ? "Operación del producto" : "Product operations",
    }
  if (path === "/portal/brunia" || path.startsWith("/portal/brunia/"))
    return {
      label: "Brunia",
      detail: es ? "Operación de la app" : "App operations",
    }
  return {
    label: "Portal",
    detail: es ? "Tu espacio de trabajo" : "Your workspace",
  }
}

export function WorkspaceHeader({
  locale,
  pathname,
}: {
  locale: Locale
  pathname: string
}) {
  const es = locale === "es"
  const context = workspaceContext(pathname, locale)
  return (
    <header className="site-header workspace-header">
      <a className="skip-link" href="#main-content">
        {es ? "Saltar al contenido" : "Skip to content"}
      </a>
      <Container className="site-header__bar workspace-header__bar">
        <div className="site-header__brand">
          <BrunovaLogo location="header" locale={locale} />
        </div>
        <nav
          className="workspace-header__context"
          aria-label={es ? "Navegación del portal" : "Portal navigation"}
        >
          <span className="workspace-header__path">
            <Link
              href={localizedPath(locale, "/portal")}
              aria-current={context.label === "Portal" ? "page" : undefined}
            >
              Portal
            </Link>
            {context.label !== "Portal" && (
              <>
                <span
                  className="workspace-header__separator"
                  aria-hidden="true"
                >
                  /
                </span>
                <span className="workspace-header__product" aria-current="page">
                  {context.label}
                </span>
              </>
            )}
          </span>
          <span className="workspace-header__detail">{context.detail}</span>
        </nav>
        <div
          id="workspace-engine-controls"
          className="workspace-header__engine"
        />
        <SiteUtilities locale={locale} placement="header" />
      </Container>
    </header>
  )
}
