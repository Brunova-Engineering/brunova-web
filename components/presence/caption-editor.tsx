"use client"

import { useEffect, useId, useRef, useState, type FormEvent } from "react"
import type { Locale } from "@/lib/i18n"
import { parsePostPresentation } from "./post-preview"
import { useDraftMemory } from "./manual-entry"
import "./caption-editor.css"

export type EditablePresenceDraft = {
  id: string
  platform: string
  body: string
  status: string
  updated_at?: string
}

const bodyLimit = 6000
const reason = "Edición manual del texto de publicación desde el portal."
type Attempt = { body: string; version: string; commandId: string }
type CaptionDraft = {
  open: boolean
  base: EditablePresenceDraft
  caption: string
  conflicted: boolean
  current: EditablePresenceDraft | null
  attempt: Attempt | null
}

/** Keep the parsed production notes verbatim, outside the editable caption. */
export function composePublicationRevision(
  original: Pick<EditablePresenceDraft, "body" | "platform">,
  caption: string,
) {
  const { productionNotes } = parsePostPresentation(
    original.body,
    original.platform,
  )
  return productionNotes
    ? `${productionNotes}\n\nTexto de publicación:\n${caption}`
    : `Texto de publicación:\n${caption}`
}

export function captionCharacterLimit(
  draft: Pick<EditablePresenceDraft, "body" | "platform">,
) {
  return Math.max(0, bodyLimit - composePublicationRevision(draft, "").length)
}

function hasVersion(draft: EditablePresenceDraft) {
  return Boolean(
    draft.updated_at && Number.isFinite(Date.parse(draft.updated_at)),
  )
}

export function CaptionEditor({
  draft,
  locale,
  csrfToken,
  canManage,
  disabled = false,
  onSaved,
  onOpenChange,
}: {
  draft: EditablePresenceDraft
  locale: Locale
  csrfToken: string
  canManage: boolean
  disabled?: boolean
  onSaved: (draft: EditablePresenceDraft) => void | Promise<void>
  onOpenChange?: (id: string, open: boolean) => void
}) {
  const es = locale === "es"
  const editorId = useId()
  const memory = useDraftMemory<CaptionDraft>(`caption:${draft.id}`)
  const [initial] = useState(() => memory.read())
  const [open, setOpen] = useState(initial?.open ?? false)
  const [base, setBase] = useState(initial?.base ?? draft)
  const [caption, setCaption] = useState(initial?.caption ?? "")
  const [saving, setSaving] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState("")
  const [saved, setSaved] = useState(false)
  const [conflicted, setConflicted] = useState(initial?.conflicted ?? false)
  const [current, setCurrent] = useState<EditablePresenceDraft | null>(
    initial?.current ?? null,
  )
  const attempt = useRef<Attempt | null>(initial?.attempt ?? null)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const limit = captionCharacterLimit(base)
  const composed = composePublicationRevision(base, caption)
  const originalCaption =
    parsePostPresentation(base.body, base.platform).caption ?? ""
  const changed = caption.trim() !== originalCaption.trim()
  const available = canManage && draft.status === "IN_REVIEW"
  const wasOpen = useRef(false)
  const mounted = useRef(false)

  useEffect(() => {
    if (open) {
      textarea.current?.focus({ preventScroll: true })
      onOpenChange?.(draft.id, true)
    } else if (wasOpen.current) trigger.current?.focus({ preventScroll: true })
    wasOpen.current = open
  }, [open, draft.id, onOpenChange])
  useEffect(() => {
    if (open)
      memory.write({
        open,
        base,
        caption,
        conflicted,
        current,
        attempt: attempt.current,
      })
  }, [open, base, caption, conflicted, current, memory, saving])
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      onOpenChange?.(draft.id, false)
    }
  }, [draft.id, onOpenChange])

  function close(confirmed = false) {
    const latest = memory.read()
    const ownsSnapshot =
      !latest ||
      (latest.caption === caption &&
        latest.base.updated_at === base.updated_at &&
        latest.attempt?.commandId === attempt.current?.commandId)
    if (confirmed) {
      if (ownsSnapshot) memory.clear()
    } else if (!changed) memory.clear()
    else
      memory.write({
        open: false,
        base,
        caption,
        conflicted,
        current,
        attempt: attempt.current,
      })
    if (!mounted.current) return
    setOpen(false)
    onOpenChange?.(draft.id, false)
    trigger.current?.focus({ preventScroll: true })
  }
  function start() {
    const retained = memory.read()
    setBase(retained?.base ?? draft)
    setCaption(
      retained?.caption ??
        parsePostPresentation(draft.body, draft.platform).caption ??
        "",
    )
    setError("")
    setSaved(false)
    setCurrent(retained?.current ?? null)
    setConflicted(retained?.conflicted ?? !hasVersion(draft))
    attempt.current = retained?.attempt ?? null
    setOpen(true)
    onOpenChange?.(draft.id, true)
  }
  async function refresh() {
    setRefreshing(true)
    setError("")
    try {
      const response = await fetch(
        `/api/presence/v1/drafts/${encodeURIComponent(base.id)}`,
        {
          cache: "no-store",
        },
      )
      if (!response.ok) throw Error()
      const data = await response.json()
      const latest = data.item as EditablePresenceDraft | undefined
      if (!latest || !hasVersion(latest)) throw Error()
      setCurrent(latest)
    } catch {
      setError(
        es
          ? "No pudimos cargar la versión actual. Tu texto sigue aquí."
          : "We could not load the current version. Your text is still here.",
      )
    } finally {
      setRefreshing(false)
    }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (
      saving ||
      disabled ||
      !available ||
      base.status !== "IN_REVIEW" ||
      conflicted ||
      !hasVersion(base) ||
      !caption.trim() ||
      caption.length > limit ||
      !changed
    )
      return
    setSaving(true)
    setError("")
    const version = base.updated_at!
    if (
      attempt.current?.body !== composed ||
      attempt.current?.version !== version
    )
      attempt.current = {
        body: composed,
        version,
        commandId: crypto.randomUUID(),
      }
    try {
      const response = await fetch(
        `/api/presence/v1/drafts/${encodeURIComponent(base.id)}/revision`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-csrf-token": csrfToken,
          },
          body: JSON.stringify({
            commandId: attempt.current.commandId,
            body: composed,
            expectedUpdatedAt: version,
            reason,
          }),
        },
      )
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        if (
          response.status === 409 &&
          ["DRAFT_REVISION_CONFLICT", "DRAFT_NOT_REVISABLE"].includes(data.code)
        ) {
          setConflicted(true)
          setError(
            es
              ? "Esta pieza cambió. Tu texto se conserva; revisa la versión actual antes de guardar."
              : "This piece changed. Your text is preserved; review the current version before saving.",
          )
        } else if (data.code === "CHANNEL_PAUSED") {
          setError(
            es
              ? "Este canal está pausado. Tu texto se conserva para retomarlo después."
              : "This channel is paused. Your text is preserved for later.",
          )
        } else if (response.status === 401 || response.status === 403) {
          setError(
            es
              ? "Tu sesión no permite guardar ahora. Tu texto se conserva aquí."
              : "Your session cannot save right now. Your text is preserved here.",
          )
        } else {
          setError(
            es
              ? "No pudimos confirmar el guardado. Tu texto sigue aquí; puedes volver a intentarlo."
              : "We could not confirm the save. Your text is still here; you can try again.",
          )
        }
        return
      }
      const confirmed = data.draft as EditablePresenceDraft | undefined
      if (
        !confirmed ||
        confirmed.id !== base.id ||
        typeof confirmed.body !== "string" ||
        confirmed.body !== composed.trim() ||
        confirmed.status !== "IN_REVIEW" ||
        !hasVersion(confirmed) ||
        Date.parse(confirmed.updated_at!) <= Date.parse(version) ||
        typeof data.revision?.id !== "string" ||
        !data.revision.id ||
        data.revision.draft_id !== base.id
      )
        throw Error()
      await onSaved(confirmed)
      setSaved(true)
      close(true)
    } catch {
      setError(
        es
          ? "No pudimos confirmar el guardado. Tu texto sigue aquí; puedes volver a intentarlo."
          : "We could not confirm the save. Your text is still here; you can try again.",
      )
    } finally {
      setSaving(false)
    }
  }

  if (!available && !open) return null
  return (
    <div className="presence-caption-editor">
      {!open ? (
        <>
          <button
            ref={trigger}
            className="presence-caption-editor__trigger"
            type="button"
            disabled={disabled}
            onClick={start}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <path d="m16 3 5 5M4 20l5-1L21 7l-5-5L4 14v6Z" />
            </svg>
            {es ? "Editar texto" : "Edit copy"}
          </button>
          {saved && (
            <p role="status" className="presence-caption-editor__success">
              {es
                ? "Texto guardado. Sigue por revisar."
                : "Copy saved. Still awaiting review."}
            </p>
          )}
        </>
      ) : (
        <form
          onKeyDown={(event) => {
            if (event.key === "Escape" && !saving) {
              event.preventDefault()
              event.stopPropagation()
              close()
            }
          }}
          onSubmit={(event) => void save(event)}
          aria-label={
            es ? "Editar texto de publicación" : "Edit publication copy"
          }
        >
          <div className="presence-caption-editor__heading">
            <label htmlFor={editorId}>
              {es ? "Texto de la publicación" : "Publication copy"}
            </label>
            <span
              id={`${editorId}-count`}
              className="presence-caption-editor__count"
              aria-live="off"
            >
              {caption.length.toLocaleString(locale)} /{" "}
              {limit.toLocaleString(locale)}
            </span>
          </div>
          <textarea
            ref={textarea}
            id={editorId}
            value={caption}
            maxLength={limit}
            rows={8}
            disabled={saving}
            onChange={(event) => setCaption(event.target.value)}
            aria-describedby={`${editorId}-hint ${editorId}-count`}
          />
          <p id={`${editorId}-hint`} className="presence-caption-editor__hint">
            {es
              ? "El guion y los archivos se conservan. Guardar no aprueba ni publica."
              : "The script and files are preserved. Saving does not approve or publish."}
          </p>
          {error && (
            <p role="alert" className="presence-caption-editor__error">
              {error}
            </p>
          )}
          {!available && (
            <p role="status" className="presence-caption-editor__hint">
              {es
                ? "La pieza ya no está por revisar. Tu texto sigue aquí para copiarlo."
                : "This piece is no longer awaiting review. Your text is still here to copy."}
            </p>
          )}
          {conflicted && (
            <div className="presence-caption-editor__conflict">
              {!current ? (
                <button
                  type="button"
                  disabled={refreshing}
                  onClick={() => void refresh()}
                >
                  {refreshing
                    ? es
                      ? "Cargando…"
                      : "Loading…"
                    : es
                      ? "Ver versión actual"
                      : "See current version"}
                </button>
              ) : (
                <>
                  <strong>
                    {es ? "Texto guardado actualmente" : "Currently saved copy"}
                  </strong>
                  <div className="presence-caption-editor__current">
                    {parsePostPresentation(current.body, current.platform)
                      .caption ||
                      (es
                        ? "Sin texto de publicación."
                        : "No publication copy.")}
                  </div>
                  {current.status === "IN_REVIEW" ? (
                    <button
                      type="button"
                      onClick={() => {
                        setBase(current)
                        setConflicted(false)
                        setCurrent(null)
                        setError("")
                        attempt.current = null
                      }}
                    >
                      {es
                        ? "Conservar mi texto y continuar"
                        : "Keep my text and continue"}
                    </button>
                  ) : (
                    <p>
                      {es
                        ? "La pieza ya no está por revisar. Puedes copiar tu texto antes de cerrar."
                        : "This piece is no longer awaiting review. You can copy your text before closing."}
                    </p>
                  )}
                </>
              )}
            </div>
          )}
          {caption.length > limit && (
            <p role="alert">
              {es
                ? "Acorta el texto para conservar el guion dentro del límite."
                : "Shorten the copy to preserve the script within the limit."}
            </p>
          )}
          {limit === 0 && (
            <p role="alert">
              {es
                ? "El guion ya ocupa el espacio disponible. Hay que acortarlo antes de agregar texto de publicación."
                : "The script already uses the available space. It needs to be shortened before adding publication copy."}
            </p>
          )}
          <div className="presence-caption-editor__actions">
            <button type="button" disabled={saving} onClick={() => close()}>
              {es ? "Cancelar" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={
                saving ||
                disabled ||
                conflicted ||
                !hasVersion(base) ||
                !available ||
                !caption.trim() ||
                caption.length > limit ||
                !changed
              }
            >
              {saving
                ? es
                  ? "Guardando…"
                  : "Saving…"
                : es
                  ? "Guardar texto"
                  : "Save copy"}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
