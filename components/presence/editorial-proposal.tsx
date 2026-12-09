"use client"
import { fieldNames, type EditorialSuggestion } from "@/lib/presence-editorial"

export function EditorialProposal({
  suggestion,
  stale = false,
  onAccept,
  onDismiss,
  acceptLabel = "Usar propuesta",
}: {
  suggestion: EditorialSuggestion
  stale?: boolean
  onAccept: () => void
  onDismiss: () => void
  acceptLabel?: string
}) {
  if (suggestion.field === "none") return null
  return (
    <section
      className="editorial-proposal"
      aria-label={`Propuesta para ${fieldNames[suggestion.field]}`}
    >
      <div className="editorial-proposal__label">
        <span aria-hidden="true">✦</span> Una versión más clara{" "}
        <small>{fieldNames[suggestion.field]}</small>
      </div>
      <p className="editorial-proposal__text">{suggestion.text}</p>
      {suggestion.reason && (
        <p className="editorial-proposal__reason">{suggestion.reason}</p>
      )}
      {stale && (
        <p role="status" className="editorial-proposal__stale">
          Tu texto cambió desde esta propuesta. Pide otra para trabajar sobre la
          última versión.
        </p>
      )}
      <div className="editorial-proposal__actions">
        <button type="button" disabled={stale} onClick={onAccept}>
          {acceptLabel}
        </button>
        <button type="button" onClick={onDismiss}>
          Seguir con mi texto
        </button>
      </div>
    </section>
  )
}
