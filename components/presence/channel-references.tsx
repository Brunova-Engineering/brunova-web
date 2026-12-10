"use client"
import { useEffect, useRef, useState } from "react"
import {
  creativeAspects,
  normalizeReferenceUrl,
  type CreativeReference,
} from "@/lib/presence-references"
import type { EditorialMemory } from "@/lib/editorial-memory"
import { ReferencePreview } from "./reference-preview"
import "./channel-references.css"

type Draft = { url: string; note: string; aspects: string[] }
const blank = (): Draft => ({ url: "", note: "", aspects: [] })
export function ChannelReferences({
  channel,
  memory,
  status,
  save,
  viewer,
}: {
  channel: string
  viewer?: string
  memory: EditorialMemory | null
  status: string
  save: (command: Record<string, unknown>) => Promise<EditorialMemory>
}) {
  const items = memory?.references || []
  const [index, setIndex] = useState(0)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>(blank)
  const [editing, setEditing] = useState<CreativeReference | null>(null)
  const [removed, setRemoved] = useState<CreativeReference | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const urlInput = useRef<HTMLInputElement>(null)
  const noteInput = useRef<HTMLTextAreaElement>(null)
  const stickyHeading = useRef<HTMLDivElement>(null)
  const scrollingBody = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let frame = 0
    function measure() {
      frame = 0
      const header = stickyHeading.current,
        body = scrollingBody.current
      if (!header || !body) return
      const overlap = Math.max(
        0,
        header.getBoundingClientRect().bottom -
          body.getBoundingClientRect().top,
      )
      body.style.setProperty(
        "--reference-covered-top",
        `${Math.ceil(overlap)}px`,
      )
      header.dataset.covering = String(overlap > 0)
      body.style.maskImage =
        overlap > 0
          ? `linear-gradient(to bottom, transparent ${Math.ceil(overlap)}px, black ${Math.ceil(overlap) + 28}px)`
          : "none"
    }
    function schedule() {
      if (!frame) frame = window.requestAnimationFrame(measure)
    }
    const resize =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(schedule)
    if (stickyHeading.current) resize?.observe(stickyHeading.current)
    if (scrollingBody.current) resize?.observe(scrollingBody.current)
    window.addEventListener("scroll", schedule, { passive: true })
    window.addEventListener("resize", schedule)
    schedule()
    return () => {
      window.cancelAnimationFrame(frame)
      resize?.disconnect()
      window.removeEventListener("scroll", schedule)
      window.removeEventListener("resize", schedule)
    }
  }, [channel, items.length, open])
  useEffect(() => {
    if (!open) return
    const input = editing ? noteInput.current : urlInput.current
    input?.focus({ preventScroll: true })
    const form = input?.closest("form"),
      heading = stickyHeading.current
    if (form && heading && heading.offsetHeight > 0) {
      const top =
        parseFloat(getComputedStyle(heading).top) + heading.offsetHeight + 16
      window.scrollBy({
        top: form.getBoundingClientRect().top - top,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      })
    }
  }, [open, editing])
  const storageKey = `presence:reference-draft:${channel}`
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey) || "null")
      if (
        stored &&
        typeof stored.url === "string" &&
        typeof stored.note === "string" &&
        Array.isArray(stored.aspects)
      ) {
        // Restore only an unsent private draft; saved references always come from shared memory.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setDraft({
          url: stored.url.slice(0, 2000),
          note: stored.note.slice(0, 600),
          aspects: stored.aspects.filter((x: string) =>
            (creativeAspects as readonly string[]).includes(x),
          ),
        })
        setOpen(true)
      }
    } catch {}
  }, [storageKey])
  function change(next: Draft) {
    setDraft(next)
    setError("")
    if (!editing)
      try {
        localStorage.setItem(storageKey, JSON.stringify(next))
      } catch {}
  }
  function reset() {
    setDraft(blank())
    setEditing(null)
    setOpen(false)
    try {
      localStorage.removeItem(storageKey)
    } catch {}
  }
  const current = items[Math.min(index, Math.max(0, items.length - 1))]
  async function submit() {
    if (busy || status !== "shared") return
    let url: string
    try {
      url = normalizeReferenceUrl(draft.url, channel)
    } catch {
      setError(
        `Pega un enlace https de ${channel}. Si es de otra red, guárdalo en su canal.`,
      )
      return
    }
    if (items.some((item) => item.id !== editing?.id && item.url === url)) {
      setError("Este enlace ya está en el carrusel.")
      return
    }
    setBusy(true)
    setError("")
    setNotice("")
    try {
      const id = editing?.id || crypto.randomUUID()
      const result = await save({
        operation: "reference-upsert",
        reference: { id, url, note: draft.note, aspects: draft.aspects },
        expectedUpdatedAt: editing?.updatedAt ?? null,
      })
      setIndex(
        Math.max(
          0,
          (result.references || []).findIndex((item) => item.id === id),
        ),
      )
      reset()
      setNotice("Referencia guardada para este canal.")
      setRemoved(null)
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "No pudimos guardar. Tu enlace sigue aquí.",
      )
    } finally {
      setBusy(false)
    }
  }
  async function remove() {
    if (!current || busy) return
    setBusy(true)
    setError("")
    try {
      await save({
        operation: "reference-remove",
        referenceId: current.id,
        expectedUpdatedAt: current.updatedAt,
      })
      setRemoved(current)
      setNotice("Referencia quitada.")
      setIndex(Math.max(0, index - 1))
      reset()
    } catch {
      setError("No pudimos quitarla. Actualiza el canal e inténtalo de nuevo.")
    } finally {
      setBusy(false)
    }
  }
  async function undo() {
    if (!removed || busy) return
    setBusy(true)
    setError("")
    try {
      const { id, url, note, aspects } = removed
      await save({
        operation: "reference-upsert",
        reference: { id, url, note, aspects },
        expectedUpdatedAt: null,
      })
      setRemoved(null)
      setNotice("Referencia recuperada.")
    } catch {
      setError("El canal cambió. Conservamos sus referencias actuales.")
    } finally {
      setBusy(false)
    }
  }
  return (
    <aside
      className={`channel-references${items.length ? "" : " channel-references--empty"}`}
      aria-label={`Referencias de ${channel}`}
    >
      <div className="channel-references__sticky-heading" ref={stickyHeading}>
        <div className="channel-references__heading-card">
          <div className="channel-references__heading">
            <div>
              <span className="presence__eyebrow">INSPIRACIÓN DEL CANAL</span>
              <h3>Lo que nos inspira</h3>
            </div>
          </div>
          <p className="channel-references__intro">
            Referencias para el estilo y las ideas de {channel}.
          </p>
          <div className="channel-references__new">
            <button
              type="button"
              className="channel-references__add"
              aria-label={`Añadir referencia de ${channel}`}
              onClick={() => {
                if (editing) setDraft(blank())
                setEditing(null)
                setOpen(true)
                setError("")
                urlInput.current?.focus()
              }}
              disabled={busy || status !== "shared"}
            >
              {items.length
                ? "Agregar otra referencia"
                : "Agregar primera referencia"}
            </button>
          </div>
        </div>
      </div>
      <div className="channel-references__body" ref={scrollingBody}>
        {open && (
          <form
            className="channel-references__form"
            onSubmit={(event) => {
              event.preventDefault()
              void submit()
            }}
          >
            <h4>
              {editing
                ? "Editar esta referencia"
                : "Nueva referencia de " + channel}
            </h4>
            <label htmlFor={`reference-url-${channel}`}>
              Enlace de {channel}
            </label>
            <input
              ref={urlInput}
              id={`reference-url-${channel}`}
              type="url"
              inputMode="url"
              autoComplete="off"
              placeholder={`https://www.${channel.toLowerCase()}.com/…`}
              required
              maxLength={2000}
              value={draft.url}
              onChange={(e) => change({ ...draft, url: e.target.value })}
              disabled={busy}
            />
            <details open={!!editing || undefined}>
              <summary>Qué te gusta · opcional</summary>
              <div
                className="channel-references__choices"
                role="group"
                aria-label="Aspectos que nos inspiran"
              >
                {creativeAspects.map((tag) => (
                  <button
                    type="button"
                    key={tag}
                    aria-pressed={draft.aspects.includes(tag)}
                    disabled={busy}
                    onClick={() =>
                      change({
                        ...draft,
                        aspects: draft.aspects.includes(tag)
                          ? draft.aspects.filter((t) => t !== tag)
                          : [...draft.aspects, tag],
                      })
                    }
                  >
                    {tag}
                  </button>
                ))}
              </div>
              <label htmlFor={`reference-note-${channel}`}>Tu comentario</label>
              <textarea
                ref={noteInput}
                id={`reference-note-${channel}`}
                placeholder="Por ejemplo: explica algo complejo con un ejemplo sencillo."
                value={draft.note}
                rows={3}
                maxLength={600}
                onChange={(e) => change({ ...draft, note: e.target.value })}
                disabled={busy}
              />
            </details>
            <div className="channel-references__actions">
              <button type="button" onClick={reset} disabled={busy}>
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy || !draft.url.trim() || status !== "shared"}
              >
                {busy
                  ? "Guardando…"
                  : editing
                    ? "Guardar cambios"
                    : "Guardar enlace"}
              </button>
            </div>
          </form>
        )}
        {status === "connecting" ? (
          <p role="status">Cargando referencias…</p>
        ) : !items.length && !open ? (
          <p className="channel-references__empty-copy">
            Guarda publicaciones que te gusten. Las tendrás aquí para orientar
            el contenido de {channel}.
          </p>
        ) : null}
        {current && (
          <div
            className="channel-references__carousel"
            role="region"
            aria-roledescription="carrusel"
            aria-label={`Publicaciones de referencia de ${channel}`}
          >
            {items.length > 1 && (
              <div className="channel-references__navigation">
                <span aria-live="polite">
                  {Math.min(index + 1, items.length)} de {items.length}
                </span>
                <div>
                  <button
                    type="button"
                    aria-label="Referencia anterior"
                    disabled={busy || !!editing || index <= 0}
                    onClick={() => setIndex((i) => i - 1)}
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    aria-label="Referencia siguiente"
                    disabled={busy || !!editing || index >= items.length - 1}
                    onClick={() => setIndex((i) => i + 1)}
                  >
                    →
                  </button>
                </div>
              </div>
            )}
            <ReferencePreview
              key={current.id + current.url}
              referenceId={current.id}
              url={current.url}
              channel={channel}
            />
            <a
              className="channel-references__original"
              href={current.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              Abrir en {channel} <span aria-hidden="true">↗</span>
            </a>
            {(current.aspects.length > 0 || current.note) && (
              <section
                className="channel-references__annotations"
                aria-label="Selecciones y comentario de esta referencia"
              >
                <p className="channel-references__attribution">
                  {current.actor === viewer
                    ? "Guardado por ti"
                    : "Guardado por " +
                      (current.actor === "jorgeaveraf@gmail.com"
                        ? "Jorge"
                        : current.actor.split("@")[0])}
                </p>
                {!!current.aspects.length && (
                  <div className="channel-references__annotation">
                    <h4>
                      {current.actor === viewer
                        ? "Elegiste destacar"
                        : "Aspectos elegidos"}
                    </h4>
                    <div className="channel-references__tags">
                      {current.aspects.map((tag) => (
                        <span key={tag}>{tag}</span>
                      ))}
                    </div>
                  </div>
                )}
                {current.note && (
                  <div className="channel-references__annotation">
                    <h4>
                      {current.actor === viewer
                        ? "Tu comentario"
                        : "Comentario guardado"}
                    </h4>
                    <blockquote className="channel-references__note">
                      {current.note}
                    </blockquote>
                  </div>
                )}
              </section>
            )}
            <div className="channel-references__manage">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setEditing(current)
                  setDraft({
                    url: current.url,
                    note: current.note,
                    aspects: current.aspects,
                  })
                  setOpen(true)
                  setError("")
                }}
              >
                Editar comentario
              </button>
              <button
                type="button"
                disabled={busy || open || status !== "shared"}
                className="channel-references__delete"
                onClick={() => void remove()}
                aria-label={`Eliminar referencia ${current.url}`}
              >
                Eliminar referencia
              </button>
            </div>
          </div>
        )}
        {error && (
          <p className="channel-references__error" role="alert">
            {error}
          </p>
        )}
        {status === "offline" && (
          <p role="status">
            No hay conexión para guardar. Tu borrador se conserva aquí.
          </p>
        )}
        {notice && (
          <div className="channel-references__notice" role="status">
            <span>{notice}</span>
            {removed && (
              <button type="button" disabled={busy} onClick={() => void undo()}>
                Deshacer
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  )
}
