"use client"

import { useEffect, useId, useRef, useState } from "react"
import type { Locale } from "@/lib/i18n"
import "./recovery-actions.css"

type RecoveryActionProps = {
  locale: Locale
  entityLabel: string
  itemTitle: string
  description?: string
  busy?: boolean
  discarded?: boolean
  onDiscard?: () => Promise<boolean>
  onRestore?: () => Promise<boolean>
}

/** Confirmation is separate from feedback cancellation and never removes data. */
export function RecoveryActions({
  locale,
  entityLabel,
  itemTitle,
  description,
  busy = false,
  discarded = false,
  onDiscard,
  onRestore,
}: RecoveryActionProps) {
  const es = locale === "es"
  const confirmationId = useId()
  const [confirming, setConfirming] = useState(false)
  const [selection, setSelection] = useState<{
    title: string
    label: string
    discard: () => Promise<boolean>
  } | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const lock = useRef(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const disabled = busy || pending
  useEffect(() => {
    if (confirming) cancel.current?.focus({ preventScroll: true })
  }, [confirming])

  function close() {
    if (disabled) return
    setConfirming(false)
    setError("")
    trigger.current?.focus({ preventScroll: true })
  }
  async function act(restore: boolean) {
    if (disabled || lock.current) return
    const action = restore ? onRestore : selection?.discard
    if (!action) return
    lock.current = true
    setPending(true)
    setError("")
    try {
      if (await action()) setConfirming(false)
      else
        setError(
          es
            ? "No pudimos confirmar el cambio. Conservamos esta vista para que puedas volver a intentarlo."
            : "We could not confirm the change. This view is preserved so you can try again.",
        )
    } catch {
      setError(
        es
          ? "No pudimos confirmar el cambio. Conservamos esta vista para que puedas volver a intentarlo."
          : "We could not confirm the change. This view is preserved so you can try again.",
      )
    } finally {
      lock.current = false
      setPending(false)
    }
  }

  if (discarded)
    return (
      <div className="presence-recovery">
        <button
          disabled={disabled || !onRestore}
          onClick={() => void act(true)}
        >
          {pending
            ? es
              ? "Recuperando…"
              : "Restoring…"
            : `${es ? "Recuperar" : "Restore"} ${entityLabel}`}
        </button>
        {error && <p role="alert">{error}</p>}
      </div>
    )

  if (!onDiscard) return null
  return (
    <div
      className="presence-recovery"
      onKeyDown={(event) => {
        if (event.key === "Escape" && confirming && !disabled) {
          event.preventDefault()
          event.stopPropagation()
          close()
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="presence-recovery__trigger"
        disabled={disabled}
        aria-expanded={confirming}
        aria-controls={confirmationId}
        onClick={() => {
          if (confirming) close()
          else {
            setSelection({
              title: itemTitle,
              label: entityLabel,
              discard: onDiscard,
            })
            setConfirming(true)
          }
        }}
      >
        {`${es ? "Descartar" : "Discard"} ${entityLabel}`}
      </button>
      {confirming && (
        <section
          id={confirmationId}
          role="group"
          aria-label={es ? "Confirmar descarte" : "Confirm discard"}
          className="presence-recovery__confirmation"
        >
          <strong>
            {es ? "¿Descartar este contenido?" : "Discard this content?"}
          </strong>
          <p className="presence-recovery__title">{selection?.title}</p>
          <p>
            {description ||
              (es
                ? "Se moverá a Descartadas. Podrás recuperarlo cuando quieras."
                : "It will move to Discarded. You can restore it later.")}
          </p>
          {error && <p role="alert">{error}</p>}
          <div className="presence-recovery__buttons">
            <button
              ref={cancel}
              type="button"
              disabled={disabled}
              onClick={close}
            >
              {es ? "Cancelar" : "Cancel"}
            </button>
            <button
              type="button"
              className="presence-recovery__confirm"
              disabled={disabled}
              onClick={() => void act(false)}
            >
              {pending
                ? es
                  ? "Descartando…"
                  : "Discarding…"
                : `${es ? "Sí, descartar" : "Yes, discard"} ${selection?.label}`}
            </button>
          </div>
        </section>
      )}
    </div>
  )
}

/** Parent owns this notice, so the discarded card can safely leave its list. */
export function UndoNotice({
  locale,
  itemTitle,
  busy = false,
  onRestore,
  onDismiss,
}: {
  locale: Locale
  itemTitle: string
  busy?: boolean
  onRestore: () => Promise<boolean>
  onDismiss: () => void
}) {
  const es = locale === "es"
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const lock = useRef(false)
  async function undo() {
    if (busy || lock.current) return
    lock.current = true
    setPending(true)
    setError("")
    try {
      if (await onRestore()) onDismiss()
      else throw Error()
    } catch {
      setError(
        es
          ? "No pudimos recuperarlo todavía. El aviso sigue aquí; también puedes buscarlo en Descartadas."
          : "We could not restore it yet. This notice stays here; you can also find it in Discarded.",
      )
    } finally {
      lock.current = false
      setPending(false)
    }
  }
  return (
    <aside
      className="presence-undo"
      aria-label={es ? "Deshacer descarte" : "Undo discard"}
    >
      <div role="status">
        <strong>{es ? "Contenido descartado" : "Content discarded"}</strong>
        <p>{itemTitle}</p>
      </div>
      <div className="presence-recovery__buttons">
        <button disabled={busy || pending} onClick={() => void undo()}>
          {pending
            ? es
              ? "Recuperando…"
              : "Restoring…"
            : es
              ? "Deshacer descarte"
              : "Undo discard"}
        </button>
        <button disabled={busy || pending} onClick={onDismiss}>
          {es ? "Ocultar aviso" : "Dismiss notice"}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </aside>
  )
}
