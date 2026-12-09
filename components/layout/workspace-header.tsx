"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { BrunovaLogo } from "@/components/brand/brunova-logo"
import { Container } from "@/components/layout/container"
import { SiteUtilities } from "@/components/preferences/site-utilities"
import { localizedPath, type Locale } from "@/lib/i18n"

type Schedule = { enabled: boolean; version: number }

function EngineScheduleControl({ engine, locale }: { engine: "presence" | "acquisition"; locale: Locale }) {
  const es = locale === "es"
  const [schedule, setSchedule] = useState<Schedule | null>(null)
  const [csrf, setCsrf] = useState("")
  const [canManage, setCanManage] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const url = engine === "presence" ? "/api/presence/v1/daily_schedule" : "/api/acquisition/v1/routine/schedule"

  useEffect(() => {
    let active = true
    Promise.all([
      fetch("/api/acquisition/v1/auth/session", { credentials: "include", cache: "no-store" }),
      fetch(url, { credentials: "include", cache: "no-store" }),
    ]).then(async ([authResponse, scheduleResponse]) => {
      if (!authResponse.ok || !scheduleResponse.ok) throw new Error("schedule_unavailable")
      const auth = await authResponse.json() as { csrfToken?: string; actor?: { capabilities?: string[] } }
      const next = await scheduleResponse.json() as Schedule
      if (typeof next.enabled !== "boolean" || !Number.isInteger(next.version)) throw new Error("schedule_invalid")
      if (!active) return
      setSchedule(next)
      setCsrf(auth.csrfToken ?? "")
      setCanManage(auth.actor?.capabilities?.includes(engine === "presence" ? "MANAGE_PRESENCE" : "MANAGE_CYCLE") ?? false)
    }).catch(() => { if (active) setError(es ? "Estado del horario no disponible" : "Schedule status unavailable") })
    return () => { active = false }
  }, [engine, es, url])

  async function toggle() {
    if (!schedule || !csrf || busy) return
    setBusy(true)
    setError("")
    try {
      const response = await fetch(url, {
        method: "POST", credentials: "include",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ enabled: !schedule.enabled, expectedVersion: schedule.version,
          ...(engine === "presence" ? { commandId: crypto.randomUUID() } : {}) }),
      })
      if (!response.ok) throw new Error("schedule_update_failed")
      const next = await response.json() as Schedule
      if (typeof next.enabled !== "boolean" || !Number.isInteger(next.version)) throw new Error("schedule_invalid")
      setSchedule(next)
    } catch {
      setError(es ? "No se pudo cambiar el horario. Actualiza la página." : "Could not change the schedule. Refresh the page.")
    } finally { setBusy(false) }
  }

  const status = schedule?.enabled ? es ? "Activada" : "On" : es ? "Pausada" : "Paused"
  const label = es ? "Ventana diaria" : "Daily window"
  return <div className="workspace-header__schedule">
    {schedule && (canManage ? <button type="button" aria-pressed={schedule.enabled} disabled={busy || !csrf}
      aria-label={`${label}: ${status}`}
      onClick={() => void toggle()}>
      <span className="workspace-header__schedule-label">{label}: </span>{status}
    </button> : <span role="status" aria-label={`${label}: ${status}`}><span className="workspace-header__schedule-label">{label}: </span>{status}</span>)}
    {error && <span role="alert" className="workspace-header__schedule-error">{error}</span>}
  </div>
}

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
          <span className="workspace-header__path"><Link
            href={localizedPath(locale, "/portal")}
            aria-current={context.label === "Portal" ? "page" : undefined}
          >
            Portal
          </Link>
          {context.label !== "Portal" && (
            <>
              <span className="workspace-header__separator" aria-hidden="true">
                /
              </span>
              <span className="workspace-header__product" aria-current="page">
                {context.label}
              </span>
            </>
          )}</span>
          <span className="workspace-header__detail">{context.detail}</span>
        </nav>
        <div className="workspace-header__actions">
          {(pathname.includes("/portal/presence") || pathname.includes("/portal/acquisition")) &&
            <EngineScheduleControl engine={pathname.includes("/portal/presence") ? "presence" : "acquisition"} locale={locale} />}
          <SiteUtilities locale={locale} placement="header" />
        </div>
      </Container>
    </header>
  )
}
