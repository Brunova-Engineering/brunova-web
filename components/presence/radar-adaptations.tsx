"use client"
import { useEffect, useRef, useState } from "react"
export type RadarPiece = {
  id: string
  ideaId: string
  findingId?: string
  title: string
  platform: string
  status: string
  drafts?: { id: string; status: string }[]
}
export function RadarAdaptations({
  pieces,
  selectedIdeaId,
  onSelect,
  onSubmit,
  busy,
  es,
}: {
  pieces: RadarPiece[]
  selectedIdeaId: string | null
  onSelect: (id: string) => void
  onSubmit: (values: Record<string, unknown>) => Promise<boolean>
  busy: boolean
  es: boolean
}) {
  const selected = pieces.find((p) => p.ideaId === selectedIdeaId) || pieces[0]
  if (!selected) return null
  return (
    <section
      className="presence__panel presence__panel--full radar-adaptations"
      aria-label={es ? "Piezas vinculadas a Radar" : "Pieces linked to Radar"}
    >
      <p className="presence__eyebrow">{es ? "DESDE RADAR" : "FROM RADAR"}</p>
      <h2>{es ? "Lo que estamos preparando" : "Work in progress"}</h2>
      <p>
        {es
          ? "Cada pieza conserva su fuente. El hallazgo sigue disponible para crear otras piezas."
          : "Each piece keeps its source. Findings remain available for more pieces."}
      </p>
      <div className="radar__piece-list">
        {pieces.map((p) => (
          <button
            type="button"
            key={p.id}
            aria-pressed={selected.ideaId === p.ideaId}
            onClick={() => onSelect(p.ideaId)}
          >
            {p.title}
            <small>
              {p.platform} ·{" "}
              {p.drafts?.length
                ? es
                  ? `${p.drafts.length} ${p.drafts.length === 1 ? "borrador vinculado" : "borradores vinculados"}`
                  : `${p.drafts.length} drafts`
                : es
                  ? "En Composición"
                  : "In composition"}
            </small>
          </button>
        ))}
      </div>
      <RadarPieceEditor
        key={selected.ideaId}
        piece={selected}
        busy={busy}
        es={es}
        onSubmit={onSubmit}
      />
    </section>
  )
}
function RadarPieceEditor({
  piece,
  busy,
  es,
  onSubmit,
}: {
  piece: RadarPiece
  busy: boolean
  es: boolean
  onSubmit: (v: Record<string, unknown>) => Promise<boolean>
}) {
  const [body, setBody] = useState("")
  const [platform, setPlatform] = useState(piece.platform)
  const [saved, setSaved] = useState(false)
  const submitting = useRef(false)
  const storageKey = "presence:adaptation-draft:" + piece.ideaId
  useEffect(() => {
    try {
      const prior = JSON.parse(localStorage.getItem(storageKey) || "null")
      if (prior?.body) {
        // Restore the user's unsent piece only after hydration.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setBody(prior.body)
        if (prior.platform) setPlatform(prior.platform)
      }
    } catch {}
  }, [storageKey])
  function remember(text: string, network: string) {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ body: text, platform: network }),
      )
    } catch {}
  }
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault()
        if (busy || submitting.current) return
        submitting.current = true
        try {
          const ok = await onSubmit({
            ideaId: piece.ideaId,
            platform,
            body,
            risk: "LOW",
          })
          if (ok) {
            setSaved(true)
            setBody("")
            try {
              localStorage.removeItem(storageKey)
            } catch {}
          }
        } finally {
          submitting.current = false
        }
      }}
    >
      <h3>{piece.title}</h3>
      <div
        role="group"
        aria-label={es ? "Red de esta pieza" : "This piece's channel"}
        className="exploration__channels"
      >
        {[
          ["LINKEDIN", "LinkedIn"],
          ["INSTAGRAM", "Instagram"],
          ["TIKTOK", "TikTok"],
          ["FACEBOOK", "Facebook"],
        ].map(([id, name]) => (
          <button
            type="button"
            key={id}
            disabled={busy}
            aria-pressed={platform === id}
            onClick={() => {
              setPlatform(id!)
              remember(body, id!)
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <label>
        {es ? "Texto para revisar" : "Draft for review"}
        <textarea
          value={body}
          minLength={20}
          maxLength={6000}
          rows={7}
          required
          disabled={busy}
          onChange={(e) => {
            setBody(e.target.value)
            setSaved(false)
            remember(e.target.value, platform)
          }}
          placeholder={
            es
              ? "Desarrolla el enfoque de esta pieza…"
              : "Develop this piece's angle…"
          }
        />
      </label>
      <small>
        {es
          ? "Tu texto sin enviar se conserva en este navegador."
          : "Unsent text is kept in this browser."}
      </small>
      <button disabled={busy || body.trim().length < 20}>
        {es ? "Enviar borrador a revisión" : "Send draft for review"}
      </button>
      {saved && (
        <p role="status">
          {es
            ? "Borrador guardado para revisión. Puedes preparar otra variante desde esta misma fuente."
            : "Draft saved for review. You can prepare another variant from the same source."}
        </p>
      )}
    </form>
  )
}
