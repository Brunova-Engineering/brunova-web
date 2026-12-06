"use client"

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react"
import type { Locale } from "@/lib/i18n"
import "./creative-workflow.css"

const ReviewNotesContext = createContext<Map<
  string,
  { note: string; editing: boolean }
> | null>(null)
export function ReviewNotesProvider({ children }: { children: ReactNode }) {
  const [notes] = useState(
    () => new Map<string, { note: string; editing: boolean }>(),
  )
  return (
    <ReviewNotesContext.Provider value={notes}>
      {children}
    </ReviewNotesContext.Provider>
  )
}

export function ReviewActions({
  locale,
  busy,
  onReview,
  approveLabel,
  storageKey,
  onEditingChange,
  showApprove = true,
}: {
  locale: Locale
  busy: boolean
  approveLabel?: string
  storageKey?: string
  onEditingChange?: (key: string, editing: boolean) => void
  showApprove?: boolean
  onReview: (
    decision: "APPROVED" | "CHANGES_REQUESTED",
    note: string,
  ) => unknown | Promise<unknown>
}) {
  const es = locale === "es"
  const pendingNotes = useContext(ReviewNotesContext)
  const formId = useId()
  const [editing, setEditing] = useState(() =>
    storageKey ? (pendingNotes?.get(storageKey)?.editing ?? false) : false,
  )
  const [note, setNote] = useState(() =>
    storageKey ? (pendingNotes?.get(storageKey)?.note ?? "") : "",
  )
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")
  const disabled = busy || submitting
  const trigger = useRef<HTMLButtonElement>(null)
  const lock = useRef(false)
  useEffect(() => {
    if (storageKey) pendingNotes?.set(storageKey, { note, editing })
  }, [storageKey, note, editing, pendingNotes])
  useEffect(() => {
    if (storageKey) onEditingChange?.(storageKey, editing)
    return () => {
      if (storageKey) onEditingChange?.(storageKey, false)
    }
  }, [storageKey, editing, onEditingChange])
  function cancel() {
    setEditing(false)
    setNote("")
    setError("")
    if (storageKey) pendingNotes?.delete(storageKey)
    trigger.current?.focus({ preventScroll: true })
  }
  async function decide(decision: "APPROVED" | "CHANGES_REQUESTED") {
    if (disabled || lock.current) return
    lock.current = true
    setSubmitting(true)
    setError("")
    try {
      const ok = await onReview(
        decision,
        decision === "APPROVED"
          ? es
            ? "Aprobado desde la vista previa."
            : "Approved from the preview."
          : note.trim(),
      )
      if (!ok) throw Error()
      cancel()
    } catch {
      setError(
        es
          ? "No se guardó la decisión. Revisa el aviso y vuelve a intentarlo."
          : "The decision was not saved. Check the message and try again.",
      )
    } finally {
      lock.current = false
      setSubmitting(false)
    }
  }
  function feedback(event: FormEvent) {
    event.preventDefault()
    if (note.trim().length >= 8) void decide("CHANGES_REQUESTED")
  }
  return (
    <div
      className={`presence__review presence-review-actions${showApprove ? "" : " presence-review-actions--feedback-only"}`}
      onKeyDown={(event) => {
        if (event.key === "Escape" && editing && !disabled) {
          event.preventDefault()
          cancel()
        }
      }}
    >
      <div className="presence__actions presence-review-actions__buttons">
        {showApprove && !editing && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => void decide("APPROVED")}
          >
            {approveLabel || (es ? "Aprobar" : "Approve")}
          </button>
        )}
        <button
          ref={trigger}
          type="button"
          disabled={disabled}
          aria-expanded={editing}
          aria-controls={formId}
          onClick={(event) => {
            const card = event.currentTarget.closest(
              ".presence__review-desk, .presence__row",
            )
            card
              ?.querySelector<HTMLButtonElement>(
                '.social-preview__read-more[aria-expanded="false"]',
              )
              ?.click()
            setError("")
            setEditing(!editing)
          }}
        >
          {es ? "Pedir cambios" : "Request changes"}
        </button>
      </div>
      {editing && (
        <form
          id={formId}
          onSubmit={feedback}
          className="presence-review-actions__feedback"
        >
          <label>
            {es
              ? "¿Qué te gustaría cambiar?"
              : "What would you like to change?"}
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              minLength={8}
              maxLength={1000}
              required
              disabled={disabled}
              placeholder={
                es
                  ? "Por ejemplo: un inicio más cercano o cambiar la imagen…"
                  : "For example: a warmer opening or a different image…"
              }
            />
          </label>
          <span className="presence-review-actions__count">
            {note.length} / 1000
          </span>
          <div className="presence-review-actions__feedback-buttons">
            <button type="button" disabled={disabled} onClick={cancel}>
              {es ? "Cancelar" : "Cancel"}
            </button>
            <button type="submit" disabled={disabled || note.trim().length < 8}>
              {submitting
                ? es
                  ? "Enviando…"
                  : "Sending…"
                : es
                  ? "Enviar cambios"
                  : "Send feedback"}
            </button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="presence-review-actions__error">
          {error}
        </p>
      )}
    </div>
  )
}
