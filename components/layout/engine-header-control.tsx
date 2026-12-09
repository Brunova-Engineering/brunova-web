"use client"

import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { EngineScheduleControl } from "./engine-schedule-control"
import type { Locale } from "@/lib/i18n"

const slotId = "workspace-engine-controls"
function subscribe(notify: () => void) {
  const observer = new MutationObserver(notify)
  observer.observe(document.body, { childList: true, subtree: true })
  return () => observer.disconnect()
}
function snapshot() {
  return document.getElementById(slotId)
}
function serverSnapshot() {
  return null
}

/** Keeps engine-owned state/actions inside the persistent branded header. */
export function EngineHeaderControl({
  label,
  status,
  active = false,
  engine,
  locale,
  children,
}: {
  label: string
  status: string
  active?: boolean
  engine?: "presence" | "acquisition"
  locale?: Locale
  children: ReactNode
}) {
  const target = useSyncExternalStore(subscribe, snapshot, serverSnapshot)
  const details = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (!target) return
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !details.current?.contains(event.target) &&
        details.current
      )
        details.current.open = false
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && details.current?.open) {
        details.current.open = false
        details.current.querySelector("summary")?.focus()
      }
    }
    document.addEventListener("pointerdown", outside)
    document.addEventListener("keydown", escape)
    return () => {
      document.removeEventListener("pointerdown", outside)
      document.removeEventListener("keydown", escape)
    }
  }, [target])
  if (!target) return null
  return createPortal(
    <details ref={details} className="engine-header-control">
      <summary aria-label={`${label}: ${status}`}>
        <span
          className={`engine-header-control__dot${active ? " is-active" : ""}`}
          aria-hidden="true"
        />
        <span>{status}</span>
        <svg className="engine-header-control__chevron" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path d="m2.5 4.5 3.5 3.5 3.5-3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </summary>
      <div className="engine-header-control__panel">
        <h2>{label}</h2>
        {engine && locale && <EngineScheduleControl engine={engine} locale={locale} />}
        {children}
      </div>
    </details>,
    target,
  )
}
