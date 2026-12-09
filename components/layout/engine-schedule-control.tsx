"use client"

import { useEffect, useState } from "react"
import type { Locale } from "@/lib/i18n"

type Schedule = { enabled: boolean; version: number }

export function EngineScheduleControl({ engine, locale }: { engine: "presence" | "acquisition"; locale: Locale }) {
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
    {schedule && <div className="workspace-header__schedule-row">
      <span className="workspace-header__schedule-copy">
        <strong>{label}</strong>
        <small>{schedule.enabled
          ? es ? "Se ejecutará en su horario" : "Runs at its scheduled time"
          : es ? "No se ejecutará automáticamente" : "Will not run automatically"}</small>
      </span>
      {canManage ? <button type="button" role="switch" aria-checked={schedule.enabled} disabled={busy || !csrf}
        aria-label={label} aria-describedby={`${engine}-schedule-status`}
        onClick={() => void toggle()}>
        <span className="workspace-header__schedule-thumb" aria-hidden="true" />
      </button> : <span className="workspace-header__schedule-readonly" data-enabled={schedule.enabled} aria-hidden="true">
        <span className="workspace-header__schedule-thumb" />
      </span>}
      <span id={`${engine}-schedule-status`} className="workspace-header__schedule-status" role="status">{status}</span>
    </div>}
    {error && <span role="alert" className="workspace-header__schedule-error">{error}</span>}
  </div>
}
