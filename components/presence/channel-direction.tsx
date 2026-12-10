"use client"
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import type { WorkPlan } from "./work-plan"
import { FloatingEditorial } from "./floating-editorial"
import { EditorialProposal } from "./editorial-proposal"
import {
  fieldKeys,
  fieldNames,
  readDirections,
  requestEditorial,
  suggestionIsCurrent,
  type DirectionField,
  type DirectionFields,
  type EditorialSuggestion,
} from "@/lib/presence-editorial"
import "./channel-direction.css"
import { ChannelReferences } from "./channel-references"
import { useEditorialMemory } from "./use-editorial-memory"
import { DirectionFieldInput } from "./direction-field-input"
import {
  isGuidedField,
  splitChoices,
  sameDirectionValue,
} from "@/lib/presence-direction-controls"
import {
  directionPreset,
  populatedFields,
} from "@/lib/presence-direction-presets"
const channels = [
  {
    id: "LINKEDIN",
    name: "LinkedIn",
    symbol: "in",
    purpose: "Oportunidades comerciales",
    description:
      "Convertir problemas de operación en conversaciones de negocio, mostrando cómo Brunova los resuelve.",
  },
  {
    id: "INSTAGRAM",
    name: "Instagram",
    symbol: "◎",
    purpose: "Visibilidad de marca",
    description:
      "Mostrar lo que Brunova resuelve con comparativas, demostraciones y resultados fáciles de entender.",
  },
  {
    id: "TIKTOK",
    name: "TikTok",
    symbol: "♪",
    purpose: "Descubrimiento de marca",
    description:
      "Despertar interés con demostraciones breves: un problema reconocible y una solución concreta.",
  },
  {
    id: "FACEBOOK",
    name: "Facebook",
    symbol: "f",
    purpose: "Confianza y conversación",
    description:
      "Generar confianza con ejemplos cercanos y abrir conversaciones con negocios que necesitan mejorar su operación.",
  },
]
const questions: Record<DirectionField, string> = {
  pain: "Qué le cuesta tiempo, dinero o tranquilidad",
  differentiator: "Qué podemos demostrar que nos hace distintos",
  priority: "Cuánta atención merece este canal",
  role: "Qué aporta esta red a la estrategia",
  topics: "Tres a cinco temas que podemos aportar",
  voice: "Cercano, directo, didáctico… con un ejemplo",
  formats: "Qué tipos de piezas tienen sentido aquí",
  language: "Dónde está y cómo habla nuestra gente",
  cadence: "Cuántas piezas podemos sostener con calidad",
  cta: "Qué siguiente acción le pedimos a la persona",
  success: "Qué resultado observable nos dirá que funciona",
  boundaries: "Temas, promesas y datos que no debemos usar",
  audience: "A quién queremos llegar",
  offer: "El valor que aportamos",
  objective: "Lo que queremos conseguir",
}
type Piece = { id: string; platform: string; status: string }
type Change = {
  channel: string
  field: DirectionField
  before: string
  after: string
  source: "human" | "ai"
}
type Proposal = {
  suggestion: EditorialSuggestion
  baseline: string
  field: DirectionField
}
const valuesKey = "presence:local-channel-direction",
  draftsKey = "presence:direction-drafts",
  decisionsKey = "presence:direction-decisions"
export function ChannelDirection({
  drafts,
  onReview,
  onResearch,
  actor,
}: {
  plan: WorkPlan
  actor?: string
  drafts: Piece[]
  onReview: (
    channel: string,
    status: "IN_REVIEW" | "CHANGES_REQUESTED" | "PUBLISHED",
  ) => void
  onResearch?: () => void
  channelSnapshots?: {
    platform: string
    followers: number
    observed_at: string
  }[]
}) {
  const [channel, setChannel] = useState("LINKEDIN")
  const [saving, setSaving] = useState(false)
  const currentChannel = useRef(channel)
  useLayoutEffect(() => {
    currentChannel.current = channel
  }, [channel])
  const shared = useEditorialMemory(
    "Rumbo",
    channels.find((item) => item.id === channel)!.name,
  )
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [overrides, setOverrides] = useState<Record<string, DirectionFields>>(
    {},
  )
  const [localDrafts, setLocalDrafts] = useState<
    Record<string, Partial<DirectionFields>>
  >({})
  const [decisions, setDecisions] = useState<Change[]>([])
  const [editing, setEditing] = useState<DirectionField | null>(null)
  const [editText, setEditText] = useState("")
  const editBase = useRef<{
    channel: string
    field: DirectionField
    value: string
  } | null>(null)
  const [notice, setNotice] = useState("")
  const [lastChange, setLastChange] = useState<Change | null>(null)
  const [proposal, setProposal] = useState<Proposal | null>(null)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiError, setAiError] = useState("")
  const generation = useRef(0),
    request = useRef<AbortController | null>(null)
  useEffect(() => {
    const epoch = generation
    try {
      // Browser draft hydration intentionally follows SSR; never read private storage during server rendering.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOverrides(readDirections(localStorage.getItem(valuesKey)))
      const raw = JSON.parse(localStorage.getItem(draftsKey) || "{}")
      if (raw && typeof raw === "object" && !Array.isArray(raw)) {
        const safe: Record<string, Partial<DirectionFields>> = {}
        for (const item of channels) {
          const value = raw[item.id]
          if (value && typeof value === "object") {
            safe[item.id] = {}
            for (const field of fieldKeys)
              if (typeof value[field] === "string")
                safe[item.id]![field] = value[field].slice(0, 1200)
          }
        }
        setLocalDrafts(safe)
      }
      const saved = localStorage.getItem("presence:last-direction-channel")
      if (channels.some((item) => item.id === saved)) setChannel(saved!)
      const history = JSON.parse(localStorage.getItem(decisionsKey) || "[]")
      if (Array.isArray(history))
        setDecisions(
          history
            .filter(
              (c) =>
                channels.some((item) => item.id === c?.channel) &&
                fieldKeys.includes(c?.field) &&
                typeof c.before === "string" &&
                typeof c.after === "string",
            )
            .slice(-10),
        )
    } catch {}
    return () => {
      epoch.current++
      request.current?.abort()
    }
  }, [])
  const selected = channels.find((item) => item.id === channel)!
  const fields: DirectionFields = useMemo(() => {
    const base = directionPreset(channel)
    return shared.memory && shared.memory.version > 0
      ? { ...base, ...populatedFields(shared.memory.fields) }
      : { ...base, ...populatedFields(overrides[channel]) }
  }, [shared.memory, overrides, channel])
  const currentFields = useRef(fields)
  useLayoutEffect(() => {
    currentFields.current = fields
  }, [fields])
  const pending = drafts.filter(
    (item) => item.platform === channel && item.status === "IN_REVIEW",
  ).length
  const corrections = drafts.filter(
    (item) => item.platform === channel && item.status === "CHANGES_REQUESTED",
  ).length
  const published = drafts.filter(
    (item) => item.platform === channel && item.status === "PUBLISHED",
  ).length
  const context = {
    ...fields,
    ...localDrafts[channel],
    ...(editing ? { [editing]: editText } : {}),
    ...(editing ? { unsavedEdit: { field: editing, text: editText } } : {}),
    pendingReview: pending,
    changesRequested: corrections,
    published,
    acceptedChanges: decisions
      .filter((item) => item.channel === channel)
      .slice(-5)
      .map(({ field, before, after }) => ({
        field,
        before: before.slice(0, 300),
        after: after.slice(0, 300),
      })),
  }
  function clearAI() {
    generation.current++
    request.current?.abort()
    setAiBusy(false)
    setProposal(null)
    setAiError("")
  }
  function storeDrafts(next: typeof localDrafts) {
    setLocalDrafts(next)
    try {
      localStorage.setItem(draftsKey, JSON.stringify(next))
    } catch {
      setNotice(
        "El borrador sigue aquí, pero el navegador no pudo conservarlo para después.",
      )
    }
  }
  function changeText(value: string) {
    setEditText(value)
    storeDrafts({
      ...localDrafts,
      [channel]: { ...localDrafts[channel], [editing!]: value },
    })
  }
  function openField(field: DirectionField) {
    clearAI()
    editBase.current = { channel, field, value: fields[field] }
    setEditing(field)
    setEditText(localDrafts[channel]?.[field] ?? fields[field])
    setNotice("")
  }
  function removeDraft(field: DirectionField) {
    const next = { ...localDrafts, [channel]: { ...localDrafts[channel] } }
    delete next[channel]![field]
    storeDrafts(next)
  }
  function cancelEdit() {
    if (editing) removeDraft(editing)
    clearAI()
    setEditing(null)
    setEditText("")
  }
  const hasEdits =
    editing !== null && !sameDirectionValue(editing, editText, fields[editing])
  async function persistField(
    field: DirectionField,
    value: string,
    source: "human" | "ai",
    expected?: string,
  ) {
    value = value.trim()
    if (!value || value.length > 1200) return false
    if (
      expected !== undefined &&
      !suggestionIsCurrent(
        expected,
        editing === field
          ? editText
          : (localDrafts[channel]?.[field] ?? currentFields.current[field]),
      )
    ) {
      setNotice(
        "La definición cambió. Revisemos una propuesta sobre la versión actual.",
      )
      return false
    }
    if (
      editing === field &&
      editBase.current?.channel === channel &&
      editBase.current.field === field &&
      editBase.current.value !== currentFields.current[field]
    ) {
      setNotice(
        "Otra persona actualizó esta definición. Tu borrador sigue aquí; cierra y vuelve a abrir el campo para compararlo con la versión actual.",
      )
      return false
    }
    if (saving) return false
    if (field === "priority" && !["Alta", "Normal", "Baja"].includes(value)) {
      setNotice("Elige prioridad alta, normal o baja.")
      return false
    }
    const before = currentFields.current[field],
      saveBase = { ...currentFields.current },
      savingChannel = channel
    setSaving(true)
    let saved
    try {
      saved = await shared.save({
        operation: "field",
        field,
        value,
        expectedValue: before,
        seedFields: saveBase,
      })
    } catch (error) {
      setSaving(false)
      setNotice(
        error instanceof Error
          ? error.message
          : "No se pudo guardar. Tu texto sigue aquí.",
      )
      return false
    }
    const next = {
      ...overrides,
      [savingChannel]: { ...saveBase, ...saved.fields },
    }
    try {
      localStorage.setItem(valuesKey, JSON.stringify(next))
    } catch {}
    setOverrides((previous) => ({
      ...previous,
      [savingChannel]: next[savingChannel]!,
    }))
    setSaving(false)
    if (currentChannel.current !== savingChannel) return true
    currentFields.current = next[savingChannel]!
    const change: Change = { channel, field, before, after: value, source }
    const history = [...decisions, change].slice(-10)
    setDecisions(history)
    try {
      localStorage.setItem(decisionsKey, JSON.stringify(history))
    } catch {}
    setLastChange(change)
    setNotice(`Cambios guardados en ${selected.name}.`)
    removeDraft(field)
    clearAI()
    setEditing(null)
    return true
  }
  async function undo() {
    if (!lastChange || lastChange.channel !== channel || saving) return
    if (currentFields.current[lastChange.field] !== lastChange.after) {
      setNotice("Ya existe una versión más reciente; la conservamos.")
      return
    }
    setSaving(true)
    try {
      const saved = await shared.save({
        operation: "field",
        field: lastChange.field,
        value: lastChange.before,
        expectedValue: lastChange.after,
        seedFields: currentFields.current,
      })
      const next = { ...currentFields.current, ...saved.fields }
      setOverrides((previous) => ({ ...previous, [channel]: next }))
      currentFields.current = next
      try {
        localStorage.setItem(
          valuesKey,
          JSON.stringify({ ...overrides, [channel]: next }),
        )
      } catch {}
      setLastChange(null)
      setNotice("Cambio deshecho y compartido.")
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "No se pudo deshacer; conservamos la versión actual.",
      )
    } finally {
      setSaving(false)
    }
  }
  async function improve() {
    if (!editing || !editText.trim() || aiBusy) return
    const field = editing,
      baseline = editText,
      sequence = ++generation.current
    request.current = new AbortController()
    setAiBusy(true)
    setAiError("")
    setProposal(null)
    try {
      const result = await requestEditorial(
        {
          mode: "improve",
          field,
          draft: baseline,
          section: "Rumbo",
          channel: selected.name,
          context,
          messages: [
            {
              role: "user",
              content: `Dale claridad y fuerza a mi idea para ${fieldNames[field]}, sin inventar resultados ni cambiar mi intención: ${baseline}`,
            },
          ],
        },
        request.current.signal,
      )
      if (sequence === generation.current)
        setProposal({ suggestion: result.suggestion, baseline, field })
    } catch (error) {
      if (
        sequence === generation.current &&
        error instanceof Error &&
        error.name !== "AbortError"
      )
        setAiError(error.message)
    } finally {
      if (sequence === generation.current) setAiBusy(false)
    }
  }
  return (
    <section className="direction" aria-label="Rumbo por canal">
      <header className="direction__heading">
        <div>
          <span className="presence__eyebrow">RUMBO</span>
          <h2>Que cada canal tenga una intención.</h2>
          <p>
            Toca una definición para cambiarla. Si la idea está en bruto, la
            trabajamos contigo.
          </p>
        </div>
        {shared.status !== "shared" && (
          <p role="status" className="direction__connection">
            {shared.status === "connecting"
              ? "Cargando tus cambios…"
              : "No pudimos conectar. Tus cambios sin guardar se conservan en este navegador."}
          </p>
        )}
      </header>
      <div
        className="direction__channels"
        role="group"
        aria-label="Elige un canal"
      >
        {channels.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-label={`${item.name}: ${item.purpose}`}
            aria-pressed={channel === item.id}
            onClick={() => {
              clearAI()
              setChannel(item.id)
              setEditing(null)
              setNotice("")
              setLastChange(null)
              try {
                localStorage.setItem("presence:last-direction-channel", item.id)
              } catch {}
            }}
          >
            <span className="direction__icon" aria-hidden="true">
              {item.symbol}
            </span>
            <span>
              <strong>{item.name}</strong>
              <small>{item.purpose}</small>
            </span>
          </button>
        ))}
      </div>
      <FloatingEditorial
        key={channel}
        section="Rumbo"
        channel={selected.name}
        context={context}
        onApply={(suggestion, baseline) =>
          suggestion.field !== "none" &&
          persistField(suggestion.field, suggestion.text, "ai", baseline)
        }
      />
      <div className="direction__body">
        <div className="direction__strategy">
          <div className="direction__channel-heading">
            <h3>{selected.name}</h3>
          </div>
          <p className="direction__context">{selected.description}</p>
          <aside
            className="direction__priorities direction__overview direction__pulse"
            aria-label={`Panorama de ${selected.name}`}
          >
            <div className="direction__pulse-heading">
              <span className="presence__eyebrow">TU CANAL, DE UN VISTAZO</span>{" "}
              <div className="direction__overview-priority">
                <span>Prioridad</span>
                <strong>{fields.priority || "Por definir"}</strong>
              </div>
            </div>
            <h4>
              {pending > 0
                ? "Hay contenido listo para revisar"
                : corrections > 0
                  ? "Hay propuestas en corrección"
                  : published > 0
                    ? "Ya hay contenido publicado"
                    : "Preparado para empezar"}
            </h4>
            <p className="direction__overview-intro">
              {pending > 0
                ? `Revisa ${pending === 1 ? "la propuesta pendiente" : "las " + pending + " propuestas pendientes"} de ${selected.name}: puedes aprobar o pedir cambios antes de publicar.`
                : corrections > 0
                  ? "Consulta los cambios solicitados antes de volver a aprobar el contenido."
                  : published > 0
                    ? "Consulta lo que salió desde Presence y úsalo para orientar las siguientes piezas."
                    : `Aún no hay propuestas de ${selected.name} por revisar. Empieza reuniendo referencias e ideas para este canal.`}
            </p>
            <ul className="direction__publication-links">
              {(
                [
                  {
                    count: pending,
                    status: "IN_REVIEW",
                    label:
                      pending === 1
                        ? "publicación por revisar"
                        : "publicaciones por revisar",
                    hint: "Revisa el texto y el visual para aprobar o pedir cambios.",
                  },
                  {
                    count: corrections,
                    status: "CHANGES_REQUESTED",
                    label:
                      corrections === 1
                        ? "publicación con cambios pedidos"
                        : "publicaciones con cambios pedidos",
                    hint: "Se pidieron cambios antes de poder aprobar.",
                  },
                  {
                    count: published,
                    status: "PUBLISHED",
                    label:
                      published === 1
                        ? "publicación desde Presence"
                        : "publicadas desde Presence",
                    hint: "Abre las publicaciones registradas para este canal.",
                  },
                ] as const
              )
                .filter((item) => item.count > 0)
                .map((item) => (
                  <li key={item.status}>
                    <button
                      type="button"
                      className="direction__publication-link"
                      aria-label={`${item.count} ${item.label} en ${selected.name}`}
                      onClick={() => onReview(channel, item.status)}
                    >
                      <span
                        className="direction__publication-count"
                        aria-hidden="true"
                      >
                        {item.count}
                      </span>
                      <span className="direction__publication-copy">
                        <strong>{item.label}</strong>
                        <span>{item.hint}</span>
                      </span>
                      <span
                        className="direction__publication-arrow"
                        aria-hidden="true"
                      >
                        →
                      </span>
                    </button>
                  </li>
                ))}
            </ul>
            <details className="direction__data-source">
              <summary>Qué estamos contando</summary>
              <p>
                Sólo las propuestas de {selected.name} registradas en Presence.
                No son estadísticas de alcance ni un conteo de todo lo publicado
                en la red.
              </p>
            </details>
          </aside>
          <dl className="direction__cards">
            {fieldKeys
              .filter(
                (field) =>
                  showAdvanced ||
                  [
                    "audience",
                    "pain",
                    "offer",
                    "objective",
                    "priority",
                  ].includes(field),
              )
              .map((field, index) => (
                <div
                  key={field}
                  className={editing === field ? "is-editing" : ""}
                >
                  <dt>
                    <span aria-hidden="true">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    {fieldNames[field]}
                    {localDrafts[channel]?.[field] !== undefined &&
                      editing !== field && (
                        <small className="direction__draft-label">
                          Borrador pendiente
                        </small>
                      )}
                  </dt>
                  <dd>
                    {editing === field ? (
                      <div className="direction__editor">
                        {isGuidedField(field) ? (
                          <DirectionFieldInput
                            key={`${channel}:${field}`}
                            field={field}
                            channel={channel}
                            value={editText}
                            onChange={changeText}
                            disabled={saving}
                          />
                        ) : (
                          <>
                            <label htmlFor={`direction-${field}`}>
                              {questions[field]}
                            </label>
                            <textarea
                              id={`direction-${field}`}
                              value={editText}
                              onChange={(event) =>
                                changeText(event.target.value)
                              }
                              maxLength={1200}
                              rows={4}
                              autoFocus
                              onKeyDown={(event) => {
                                if (event.key === "Escape") {
                                  cancelEdit()
                                }
                              }}
                            />
                          </>
                        )}
                        <div className="direction__editor-actions">
                          {!isGuidedField(field) && (
                            <button
                              type="button"
                              className="direction__improve"
                              disabled={aiBusy || saving || !editText.trim()}
                              onClick={() => void improve()}
                            >
                              {aiBusy ? "✦ Dándole forma…" : "✦ Mejorar con IA"}
                            </button>
                          )}
                          <div className="direction__commit-actions">
                            <span
                              className="direction__edit-state"
                              aria-live="polite"
                            >
                              {hasEdits ? "Cambios sin guardar" : "Sin cambios"}
                            </span>
                            <button
                              type="button"
                              className="direction__cancel"
                              disabled={saving}
                              onClick={cancelEdit}
                            >
                              Cancelar
                            </button>
                            <button
                              className="direction__save"
                              type="button"
                              disabled={saving || !editText.trim() || !hasEdits}
                              onClick={() =>
                                persistField(field, editText, "human")
                              }
                            >
                              {saving ? "Guardando…" : "Guardar cambios"}
                            </button>
                          </div>
                        </div>
                        {aiBusy && (
                          <p role="status" className="direction__ai-status">
                            Tu texto se mantiene intacto mientras preparamos
                            otra versión.
                          </p>
                        )}
                        {aiError && (
                          <p role="alert" className="editorial-studio__error">
                            {aiError}
                          </p>
                        )}
                        {proposal?.field === field && (
                          <EditorialProposal
                            suggestion={proposal.suggestion}
                            stale={
                              !suggestionIsCurrent(proposal.baseline, editText)
                            }
                            acceptLabel="Usar y guardar"
                            onAccept={() => {
                              if (
                                suggestionIsCurrent(proposal.baseline, editText)
                              )
                                persistField(
                                  field,
                                  proposal.suggestion.text,
                                  "ai",
                                )
                            }}
                            onDismiss={() => setProposal(null)}
                          />
                        )}
                      </div>
                    ) : (
                      <button
                        className="direction__value"
                        type="button"
                        aria-label={`Editar ${fieldNames[field]} de ${selected.name}`}
                        onClick={() => openField(field)}
                      >
                        <span
                          className={
                            isGuidedField(field)
                              ? "direction__selected-choices"
                              : undefined
                          }
                        >
                          {isGuidedField(field)
                            ? splitChoices(fields[field]).map((value) => (
                                <span
                                  className="direction__selected-choice"
                                  key={value}
                                >
                                  {value}
                                </span>
                              ))
                            : fields[field] || "Escribe tu primera idea…"}
                        </span>
                      </button>
                    )}
                  </dd>
                </div>
              ))}
          </dl>
          <button
            type="button"
            className="direction__advanced-toggle"
            aria-expanded={showAdvanced}
            onClick={() => setShowAdvanced((value) => !value)}
          >
            {showAdvanced
              ? "Mostrar sólo lo esencial"
              : "Afinar voz, contenido y resultados"}{" "}
            <span aria-hidden="true">{showAdvanced ? "−" : "+"}</span>
          </button>
          {notice && (
            <div role="status" className="direction__save-notice">
              <span>{notice}</span>
              {lastChange?.channel === channel && (
                <button type="button" onClick={undo}>
                  Deshacer
                </button>
              )}
            </div>
          )}
          <p className="direction__footnote">
            Las decisiones guardadas se comparten con tu equipo. Los borradores
            sin guardar quedan sólo en este navegador.
          </p>
        </div>
        <div className="direction__sidebar">
          <ChannelReferences
            key={channel}
            channel={selected.name}
            viewer={actor}
            memory={shared.memory}
            status={shared.status}
            save={shared.save}
          />

          <aside className="direction__priorities direction__research-next">
            {" "}
            <div className="direction__next-stage">
              <span className="presence__eyebrow">SIGUIENTE ETAPA</span>
              <h4>Investigar antes de crear.</h4>
              <p>
                Buscar ideas y evidencia que encajen con este rumbo. Después las
                adaptamos a la red.
              </p>
              <button type="button" onClick={onResearch}>
                Ir a investigación →
              </button>
            </div>
          </aside>
        </div>
      </div>
    </section>
  )
}
