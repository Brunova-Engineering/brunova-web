"use client"

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import type { Locale } from "@/lib/i18n"
import "./creative-workflow.css"

type EntryDraft = {
  values: Record<string, string | boolean>
  open: boolean
  revision: number
}
const DraftContext = createContext<{
  drafts: Map<string, unknown>
  locale: Locale
} | null>(null)

/** Memory belongs to this signed-in page instance; logout/unmount clears it. */
export function ManualEntriesProvider({
  children,
  locale = "es",
}: {
  children: ReactNode
  locale?: Locale
}) {
  const [drafts] = useState(() => new Map<string, unknown>())
  const value = useMemo(() => ({ drafts, locale }), [drafts, locale])
  return <DraftContext.Provider value={value}>{children}</DraftContext.Provider>
}

export function useDraftMemory<T>(key: string) {
  const fallback = useRef(new Map<string, unknown>())
  const context = useContext(DraftContext)
  const drafts = context?.drafts ?? fallback.current
  return useMemo(
    () => ({
      read: () => drafts.get(key) as T | undefined,
      write: (value: T) => {
        drafts.set(key, value)
      },
      clear: () => {
        drafts.delete(key)
      },
    }),
    [drafts, key],
  )
}

export function ManualEntry({
  title,
  description,
  children,
  id,
  savedLabel = "Guardado",
}: {
  title: string
  description: string
  children: ReactNode
  id: string
  savedLabel?: string
}) {
  const root = useRef<HTMLDetailsElement>(null)
  const memory = useDraftMemory<EntryDraft>(`manual:${id}`)
  const context = useContext(DraftContext)
  const es = context?.locale !== "en"
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [savedWithDraft, setSavedWithDraft] = useState(false)
  const submitting = useRef(false)
  const submittedRevision = useRef<number | null>(null)

  function remember() {
    const entry = root.current
    if (!entry) return
    const prior = memory.read()
    const values = { ...prior?.values }
    for (const control of entry.querySelectorAll<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >("input[name],select[name],textarea[name]")) {
      if (
        control instanceof HTMLInputElement &&
        ["hidden", "file", "submit"].includes(control.type)
      )
        continue
      if (
        control instanceof HTMLInputElement &&
        control.type === "radio" &&
        !control.checked
      )
        continue
      values[control.name] =
        control instanceof HTMLInputElement && control.type === "checkbox"
          ? control.checked
          : control.value
    }
    const changed = JSON.stringify(values) !== JSON.stringify(prior?.values)
    memory.write({
      values,
      open: entry.open,
      revision: (prior?.revision ?? 0) + Number(changed),
    })
    setDirty(true)
  }
  useLayoutEffect(() => {
    const entry = root.current
    const draft = memory.read()
    if (!entry || !draft) return
    if (draft.open && !entry.open) entry.open = true
    let missing = false
    for (const control of entry.querySelectorAll<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >("input[name],select[name],textarea[name]")) {
      const value = draft.values[control.name]
      if (value === undefined) continue
      if (control instanceof HTMLInputElement && control.type === "checkbox")
        control.checked = Boolean(value)
      else if (control instanceof HTMLInputElement && control.type === "radio")
        control.checked = control.value === value
      else if (
        control instanceof HTMLSelectElement &&
        ![...control.options].some((option) => option.value === value)
      ) {
        control.value = ""
        control.setCustomValidity(
          es
            ? "Vuelve a elegir una opción disponible."
            : "Choose an available option again.",
        )
        missing = true
      } else if (control.value !== value) control.value = String(value)
    }
    if (missing)
      setError(
        es
          ? "Una opción cambió mientras estabas fuera. Vuelve a seleccionarla; tu texto se conserva."
          : "An option changed while you were away. Select it again; your text is preserved.",
      )
    setDirty(true)
  }, [memory, children, es])
  useEffect(() => {
    const entry = root.current
    if (!entry) return
    let mounted = true
    function result(event: Event) {
      const detail = (
        event as CustomEvent<{ saved: boolean; message?: string }>
      ).detail
      submitting.current = false
      if (detail.saved) {
        const latest = memory.read()
        const ownsSnapshot =
          !latest || latest.revision === submittedRevision.current
        if (ownsSnapshot) {
          memory.clear()
          if (event.target instanceof HTMLFormElement) event.target.reset()
          entry!.open = false
        }
        if (mounted) {
          setSaved(true)
          setError("")
          setDirty(!ownsSnapshot)
          setSavedWithDraft(!ownsSnapshot)
        }
      } else if (mounted) setError(detail.message || "")
      if (mounted) setPending(false)
      else entry!.removeEventListener("presence-entry-result", result)
    }
    entry.addEventListener("presence-entry-result", result)
    return () => {
      mounted = false
      // Keep the receipt listener for an in-flight request even if its tab leaves.
      if (!submitting.current)
        entry.removeEventListener("presence-entry-result", result)
    }
  }, [memory])

  function close() {
    if (pending || !root.current) return
    if (dirty) remember()
    const cached = memory.read()
    if (cached) memory.write({ ...cached, open: false })
    root.current.open = false
    root.current
      .querySelector<HTMLElement>("summary")
      ?.focus({ preventScroll: true })
  }
  return (
    <details
      ref={root}
      id={id}
      className="presence__panel presence-manual-entry"
      onToggle={(event) => {
        const cached = memory.read()
        if (cached) memory.write({ ...cached, open: event.currentTarget.open })
      }}
      onInputCapture={(event) => {
        if (event.target instanceof HTMLSelectElement)
          event.target.setCustomValidity("")
        setError("")
        setSaved(false)
        remember()
      }}
      onChangeCapture={remember}
      onKeyDown={(event) => {
        if (
          event.key === "Escape" &&
          !event.defaultPrevented &&
          root.current?.open &&
          !pending
        ) {
          event.preventDefault()
          event.stopPropagation()
          close()
        }
      }}
      onSubmitCapture={() => {
        remember()
        submitting.current = true
        submittedRevision.current = memory.read()?.revision ?? null
        setPending(true)
        setSaved(false)
        setError("")
      }}
    >
      <summary>
        <span className="presence-manual-entry__icon" aria-hidden="true">
          +
        </span>
        <span>
          <strong>{title}</strong>
          <span>{description}</span>
          {saved && (
            <span role="status" className="presence-manual-entry__saved">
              {savedLabel}
              {savedWithDraft &&
                (es
                  ? " · Tienes cambios nuevos sin guardar"
                  : " · You have newer unsaved changes")}
            </span>
          )}
        </span>
        <svg
          aria-hidden="true"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        >
          <path d="m9 5 7 7-7 7" />
        </svg>
      </summary>
      <div className="presence-manual-entry__body" aria-busy={pending}>
        {error && <p role="alert">{error}</p>}
        {children}
        <div className="presence-manual-entry__cancel">
          <button type="button" disabled={pending} onClick={close}>
            {es ? "Cancelar" : "Cancel"}
          </button>
          {dirty && (
            <span>
              {es
                ? "Tu texto se conserva mientras estés en este espacio."
                : "Your text stays here while you remain in this workspace."}
            </span>
          )}
        </div>
      </div>
    </details>
  )
}
