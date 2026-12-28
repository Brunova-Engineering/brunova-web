"use client"
import { useEffect, useRef, useState } from "react"
import {
  networks,
  pendingRequests,
  type Composition,
  type Network,
  type Script,
  type Source,
} from "@/lib/presence-composition"
import { FloatingEditorial } from "./floating-editorial"
import { useEditorialMemory } from "./use-editorial-memory"
import { directionPreset } from "@/lib/presence-direction-presets"
import "./composition.css"
const endpoint = "/api/presence-composition"
const states = {
  PROPOSAL: "Propuesta por revisar",
  DRAFT: "Borrador",
  NEEDS_HUMAN: "Necesita de ti",
  READY: "Lista para producir",
}
const shotNames = {
  FACE: "A cámara",
  HANDS: "Tus manos",
  SCREEN: "Tu pantalla",
  PLACE: "En el lugar",
  GRAPHIC: "Visual generado",
}
const voiceNames = {
  HUMAN: "Tu voz grabada",
  VOICE_MODEL: "Tu modelo de voz",
  NONE: "Texto de referencia · sin locución",
}
const errors: Record<string, string> = {
  REVISION_CONFLICT:
    "Esta historia cambió en otra pestaña. Tu edición sigue aquí. Recarga la versión guardada antes de volver a editar.",
  KEY_REQUIRED:
    "Falta configurar la conexión de Brío. Tus fuentes siguen seleccionadas.",
  GENERATION_BUSY:
    "Brío está terminando otra historia. Vuelve a intentarlo en un momento.",
  RATE_LIMITED:
    "La conexión está ocupada. Conservamos tu idea; vuelve a intentar.",
  SOURCE_UNAVAILABLE:
    "Una fuente ya no está disponible. Actualiza la lista y elige otra.",
  HUMAN_INPUT_REQUIRED:
    "Todavía faltan materiales o confirmaciones. Revisa Necesitamos de ti.",
  FILE_TOO_LARGE: "Este archivo supera 32 MB. Adjunta una toma más corta.",
  FILE_TYPE_UNSUPPORTED: "Usa una imagen PNG/JPEG o un video MP4/MOV/WebM.",
  MATERIAL_REQUIRED: "Adjunta primero el material de esta toma.",
  CONFIRMATION_REQUIRED:
    "Cuéntanos qué ocurrió realmente, con al menos una frase.",
  TIMEOUT:
    "Brío tardó más de lo esperado. Tu idea sigue aquí; puedes volver a intentarlo.",
  PROVIDER_UNAVAILABLE:
    "Brío no pudo completar la propuesta. No se guardó una historia incompleta.",
  UNAVAILABLE: "No pudimos conectar. Tus cambios locales siguen aquí.",
  PROJECT_OR_IDEA_REQUIRED: "Elige un proyecto o cuéntanos tu idea.",
}
type SourceChoice = Source & { priority?: string }
export function CompositionWorkshop({
  initialFindingId,
  initialPlatform,
  initialCompositionId,
}: {
  initialFindingId?: string
  initialPlatform?: string
  initialCompositionId?: string
}) {
  const [platform, setPlatform] = useState<Network>(
    initialPlatform && initialPlatform in networks
      ? (initialPlatform as Network)
      : "LINKEDIN",
  )
  const [sources, setSources] = useState<SourceChoice[]>([]),
    [items, setItems] = useState<Composition[]>([]),
    [selected, setSelected] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [configured, setConfigured] = useState(false),
    [creating, setCreating] = useState(false),
    [showArchived, setShowArchived] = useState(false)
  const [project, setProject] = useState(""),
    [topic, setTopic] = useState(""),
    [format, setFormat] = useState(""),
    [idea, setIdea] = useState(""),
    [autoConnect, setAutoConnect] = useState(true)
  const initialChannel = useRef(platform)
  const operation = useRef(false),
    generationCommand = useRef<{ fingerprint: string; id: string } | null>(null)
  const { memory, status } = useEditorialMemory("Rumbo", networks[platform])
  const direction = {
    ...directionPreset(networks[platform]),
    ...memory?.fields,
  }
  useEffect(() => {
    let live = true
    fetch(endpoint, { cache: "no-store" })
      .then(async (response) => {
        const d = await response.json()
        if (!response.ok) throw Error(errors[d.code] || errors.UNAVAILABLE)
        if (!live) return
        setSources(d.sources)
        setItems(d.items)
        setConfigured(d.configured)
        const source = d.sources.find((s: Source) => s.id === initialFindingId)
        if (source?.track === "PROJECT") setProject(source.id)
        else {
          setProject(
            d.sources.find(
              (s: Source) => s.track === "PROJECT" && s.scope === "BRUNOVA",
            )?.id || "",
          )
          if (source?.track === "SERVICE_TREND") setTopic(source.id)
          if (source?.track === "CHANNEL_TREND") setFormat(source.id)
        }
        if (!initialFindingId)
          try {
            const prior = JSON.parse(
              localStorage.getItem(
                "presence:composition-brief:" + initialChannel.current,
              ) || "null",
            )
            if (prior) {
              setProject(prior.project || "")
              setTopic(prior.topic || "")
              setFormat(prior.format || "")
              setIdea(prior.idea || "")
              setAutoConnect(prior.autoConnect !== false)
            }
          } catch {}
        const requested = d.items.find(
          (i: Composition) => i.id === initialCompositionId,
        )
        if (requested) {
          setSelected(requested.id)
          setPlatform(requested.brief.platform)
          setCreating(false)
        } else if (initialFindingId) setCreating(true)
        else
          setSelected(
            d.items.find(
              (i: Composition) =>
                i.brief.platform === initialChannel.current && !i.archived,
            )?.id || null,
          )
      })
      .catch((e) => {
        if (live) setError(e.message)
      })
      .finally(() => {
        if (live) setLoading(false)
      })
    return () => {
      live = false
    }
  }, [initialFindingId, initialCompositionId]) // platform changes select an existing channel below, not a new subscription.
  async function post(data: Record<string, unknown> | FormData) {
    if (operation.current) return null
    operation.current = true
    setBusy(true)
    setError("")
    try {
      const isForm = data instanceof FormData,
        response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "x-csrf-token": "local-preview",
            ...(!isForm ? { "content-type": "application/json" } : {}),
          },
          body: isForm
            ? data
            : JSON.stringify({ commandId: crypto.randomUUID(), ...data }),
        }),
        result = await response.json()
      if (!response.ok)
        throw Error(
          errors[result.code] || "No se pudo guardar. Tu trabajo sigue aquí.",
        )
      const item = result.item as Composition
      setItems((old) => [item, ...old.filter((i) => i.id !== item.id)])
      setSelected(item.id)
      setShowArchived(Boolean(item.archived))
      setCreating(false)
      return item
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos conectar.")
      return null
    } finally {
      operation.current = false
      setBusy(false)
    }
  }
  const current = items.find(
      (i) => i.id === selected && i.brief.platform === platform,
    ),
    visible = items.filter(
      (i) =>
        i.brief.platform === platform && Boolean(i.archived) === showArchived,
    )
  function rememberBrief(patch: Record<string, unknown> = {}) {
    try {
      localStorage.setItem(
        "presence:composition-brief:" + platform,
        JSON.stringify({ project, topic, format, idea, autoConnect, ...patch }),
      )
    } catch {}
  }
  function channel(next: Network) {
    if (busy) return
    rememberBrief()
    setPlatform(next)
    setShowArchived(false)
    try {
      const prior = JSON.parse(
        localStorage.getItem("presence:composition-brief:" + next) || "null",
      )
      setIdea(prior?.idea || "")
      setProject(
        prior?.project ||
          sources.find((s) => s.track === "PROJECT" && s.scope === "BRUNOVA")
            ?.id ||
          "",
      )
      setTopic(prior?.topic || "")
      setFormat(prior?.format || "")
      setAutoConnect(prior?.autoConnect !== false)
    } catch {}
    setSelected(
      items.find((i) => i.brief.platform === next && !i.archived)?.id || null,
    )
    setCreating(false)
    setError("")
  }
  async function propose() {
    const payload = {
        action: "generate",
        platform,
        projectId: project || null,
        topicId: topic || null,
        formatId: format || null,
        autoConnect,
        idea,
      },
      fingerprint = JSON.stringify(payload)
    if (generationCommand.current?.fingerprint !== fingerprint)
      generationCommand.current = { fingerprint, id: crypto.randomUUID() }
    await post({ ...payload, commandId: generationCommand.current!.id })
  }
  return (
    <section
      className="composition presence__panel--full"
      aria-label="Composición"
    >
      <div className="composition__intro">
        <div>
          <p className="presence__eyebrow">COMPOSICIÓN</p>
          <h2>Una historia que se entienda y se sienta.</h2>
          <p>
            Del proyecto real al momento en que a alguien le hace clic. Aquí
            armamos el guion y lo que necesitamos grabar.
          </p>
        </div>
        {!creating && current && (
          <button disabled={busy} onClick={() => setCreating(true)}>
            Otra historia
          </button>
        )}
      </div>
      <div
        className="composition__networks"
        role="group"
        aria-label="Red de la historia"
      >
        {Object.entries(networks).map(([id, name]) => (
          <button
            key={id}
            aria-pressed={platform === id}
            disabled={busy}
            onClick={() => channel(id as Network)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="composition__toolbar">
        <button
          type="button"
          disabled={busy}
          aria-pressed={showArchived}
          onClick={() => {
            setShowArchived(!showArchived)
            setCreating(false)
            setSelected(
              items.find(
                (i) =>
                  i.brief.platform === platform &&
                  Boolean(i.archived) === !showArchived,
              )?.id || null,
            )
          }}
        >
          {showArchived
            ? "Volver a historias activas"
            : "Historias descartadas"}
        </button>
        {current && !creating && (
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              const result = await post({
                action: current.archived ? "restore" : "archive",
                id: current.id,
                version: current.version,
              })
              if (result) setShowArchived(Boolean(result.archived))
            }}
          >
            {current.archived ? "Recuperar historia" : "Descartar historia"}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="composition__error">
          {error}
        </p>
      )}
      {loading ? (
        <p role="status">Conectando proyectos y Rumbo…</p>
      ) : (
        <>
          {(creating || (!current && !showArchived)) && (
            <div className="composition__start">
              <div className="composition__direction">
                <p className="presence__eyebrow">YA TOMAMOS TU RUMBO</p>
                <h3>
                  {direction.objective ||
                    "Define primero qué queremos conseguir."}
                </h3>
                <p>{direction.audience}</p>
                <details>
                  <summary>Ver el rumbo de {networks[platform]}</summary>
                  <p>{direction.offer}</p>
                  <p>{direction.voice}</p>
                  <small>
                    {status === "shared" && memory?.version
                      ? "Decisiones guardadas del canal"
                      : "Base del canal; las decisiones guardadas prevalecen al proponer."}
                  </small>
                </details>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void propose()
                }}
                className="composition__brief"
              >
                <h3>¿Qué vamos a contar?</h3>
                <label>
                  Parte de un proyecto
                  <select
                    value={project}
                    disabled={busy}
                    onChange={(e) => {
                      setProject(e.target.value)
                      rememberBrief({ project: e.target.value })
                    }}
                  >
                    <option value="">Voy a contar una idea propia</option>
                    {["BRUNOVA", "PERSONAL"].map((scope) => (
                      <optgroup
                        key={scope}
                        label={
                          scope === "BRUNOVA"
                            ? "Brunova y empresas"
                            : "Personal"
                        }
                      >
                        {sources
                          .filter(
                            (s) => s.track === "PROJECT" && s.scope === scope,
                          )
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.title}
                            </option>
                          ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
                <label>
                  Tu idea o el detalle que quieres contar{" "}
                  <span>(opcional si elegiste proyecto)</span>
                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={idea}
                    onChange={(e) => {
                      setIdea(e.target.value)
                      rememberBrief({ idea: e.target.value })
                    }}
                    disabled={busy}
                    placeholder="Por ejemplo: lo que descubrimos al revisar el mismo dato en tres lugares."
                  />
                </label>
                <details>
                  <summary>
                    Conectar con Radar <span>· sólo cuando aporte</span>
                  </summary>
                  <p>
                    Una referencia no demuestra una tendencia. Brío revisará si
                    la relación tiene sentido para esta historia.
                  </p>
                  <label className="composition__check">
                    <input
                      type="checkbox"
                      checked={autoConnect}
                      onChange={(e) => {
                        setAutoConnect(e.target.checked)
                        rememberBrief({ autoConnect: e.target.checked })
                      }}
                      disabled={busy}
                    />
                    Brío busca conexiones coherentes en Radar por mí.
                  </label>
                  <label>
                    Tema relacionado
                    <select
                      value={topic}
                      onChange={(e) => {
                        setTopic(e.target.value)
                        rememberBrief({ topic: e.target.value })
                      }}
                      disabled={busy}
                    >
                      <option value="">
                        {autoConnect
                          ? "Brío elige si hay relación"
                          : "Sin tema adicional"}
                      </option>
                      {sources
                        .filter(
                          (s) =>
                            s.track === "SERVICE_TREND" &&
                            s.platform === platform,
                        )
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.title} ·{" "}
                            {s.classification === "BACKED_TREND"
                              ? "Tendencia respaldada"
                              : "Referencia"}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    Forma de contar en {networks[platform]}
                    <select
                      value={format}
                      onChange={(e) => {
                        setFormat(e.target.value)
                        rememberBrief({ format: e.target.value })
                      }}
                      disabled={busy}
                    >
                      <option value="">
                        {autoConnect
                          ? "Brío revisa los formatos disponibles"
                          : "La historia define su formato"}
                      </option>
                      {sources
                        .filter(
                          (s) =>
                            s.track === "CHANNEL_TREND" &&
                            s.platform === platform,
                        )
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.title} ·{" "}
                            {s.classification === "BACKED_TREND"
                              ? "Tendencia respaldada"
                              : "Referencia"}
                          </option>
                        ))}
                    </select>
                  </label>
                </details>
                <button
                  className="composition__primary"
                  disabled={
                    busy || !configured || (!project && idea.trim().length < 10)
                  }
                >
                  {busy
                    ? "Brío está armando la historia…"
                    : "Proponer historia"}
                </button>
                <small>
                  Primero la ves. Tú decides si la trabajamos. No se genera
                  audio ni se publica.
                </small>
                {!configured && (
                  <p>La conexión de Brío necesita configuración.</p>
                )}
              </form>
            </div>
          )}
          {!!visible.length && (
            <div
              className="composition__stories"
              role="group"
              aria-label="Historias de este canal"
            >
              {visible.map((i) => (
                <button
                  key={i.id}
                  disabled={busy}
                  aria-pressed={current?.id === i.id && !creating}
                  onClick={() => {
                    setSelected(i.id)
                    setCreating(false)
                  }}
                >
                  {i.script.title}
                  <small>{states[i.status]}</small>
                </button>
              ))}
            </div>
          )}
          {!creating && current?.archived && (
            <p>
              Esta historia está apartada. Su guion, contexto y materiales se
              conservan; recupérala para seguir trabajando.
            </p>
          )}
          {!creating && current && !current.archived && (
            <StoryEditor
              key={current.id + ":" + current.version}
              item={current}
              busy={busy}
              post={post}
            />
          )}
        </>
      )}
      <FloatingEditorial
        section="Composición"
        channel={networks[platform]}
        context={{
          direction,
          selectedStory: current
            ? {
                title: current.script.title,
                premise: current.script.premise,
                aha: current.script.aha,
                status: current.status,
                sources: current.brief.sources.map((s) => ({
                  ...s,
                  evidence: s.evidence.slice(0, 600),
                })),
                scenes: current.script.scenes.map((s) => ({
                  title: s.title,
                  visual: s.visual.slice(0, 400),
                  spoken: s.spoken.slice(0, 400),
                  voice: s.voice,
                })),
                humanAnswers: Object.fromEntries(
                  Object.entries(current.answers).map(([id, a]) => [
                    id,
                    { status: a.status, text: a.text.slice(0, 600) },
                  ]),
                ),
                needs: pendingRequests(current).map((r) => ({
                  title: r.title,
                  instructions: r.instructions,
                })),
              }
            : null,
          proposedIdea: idea,
          projectId: project,
          topicId: topic,
          formatId: format,
          loading,
        }}
      />
    </section>
  )
}
function StoryEditor({
  item,
  busy,
  post,
}: {
  item: Composition
  busy: boolean
  post: (
    data: Record<string, unknown> | FormData,
  ) => Promise<Composition | null>
}) {
  const [script, setScript] = useState<Script>(item.script),
    [editing, setEditing] = useState(false),
    [approved, setApproved] = useState(false),
    [narration, setNarration] = useState(false)
  const storageKey = "presence:composition-edit:" + item.id + ":" + item.version
  const dirty = JSON.stringify(script) !== JSON.stringify(item.script)
  useEffect(() => {
    Promise.resolve().then(() => {
      try {
        const raw = localStorage.getItem(storageKey)
        if (raw) {
          const data = JSON.parse(raw)
          if (data?.scenes && data?.title) {
            setScript(data)
            setEditing(true)
          }
        }
      } catch {}
    })
  }, [storageKey])
  function change(next: Script) {
    setScript(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {}
  }
  function sceneType(index: number, shot: Script["scenes"][number]["shot"]) {
    const scenes = script.scenes.map((s, i) =>
      i === index
        ? { ...s, shot, requestId: shot === "GRAPHIC" ? null : s.requestId }
        : s,
    )
    change({
      ...script,
      scenes,
      requests: script.requests.filter(
        (r) =>
          r.kind === "CONFIRMATION" || scenes.some((s) => s.requestId === r.id),
      ),
    })
  }
  async function save() {
    const result = await post({
      action: "save",
      id: item.id,
      version: item.version,
      script,
    })
    if (result) localStorage.removeItem(storageKey)
  }
  const pending = pendingRequests(item),
    duration = script.scenes.reduce((n, s) => n + s.seconds, 0),
    proposed = item.status === "PROPOSAL",
    hasVoice = script.scenes.some((s) => s.voice === "VOICE_MODEL")
  return (
    <article className="composition__story">
      <header className="composition__story-head">
        <div>
          <p className="presence__eyebrow">
            {states[item.status]} · {networks[item.brief.platform]} · {duration}{" "}
            segundos
          </p>
          <h2>{script.title}</h2>
          <p>{script.premise}</p>
        </div>
        <div className="composition__aha">
          <span>EL MOMENTO AHA</span>
          <p>
            {script.aha.length > 190
              ? script.aha.slice(0, 190).replace(/\s+\S*$/, "") + "…"
              : script.aha}
          </p>
          {script.aha.length > 190 && (
            <details>
              <summary>Ver idea completa</summary>
              <p>{script.aha}</p>
            </details>
          )}
        </div>
      </header>
      <div className="composition__summary">
        <span>{script.scenes.length} escenas</span>
        <a href={"#requests-" + item.id}>
          {pending.length
            ? `${pending.length} ${pending.length === 1 ? "cosa que necesitamos" : "cosas que necesitamos"} de ti`
            : "Material y confirmaciones completos"}
        </a>
        <span>
          {hasVoice
            ? "Narración con tu modelo de voz"
            : "Voz según cada escena"}
        </span>
      </div>
      {proposed ? (
        <div className="composition__proposal">
          <p>
            Este guion es una propuesta de Brío. Las vivencias y resultados
            personales quedan pendientes de tu confirmación.
          </p>
          <button
            className="composition__primary"
            disabled={busy}
            onClick={() =>
              void post({
                action: "accept",
                id: item.id,
                version: item.version,
              })
            }
          >
            Trabajar esta historia
          </button>
        </div>
      ) : (
        <div className="composition__toolbar">
          <button disabled={busy} onClick={() => setEditing(!editing)}>
            {editing ? "Cerrar edición" : "Editar guion"}
          </button>
          {dirty && (
            <>
              <span>Cambios sin guardar · se conservan en este navegador</span>
              <button disabled={busy} onClick={() => void save()}>
                Guardar guion
              </button>
            </>
          )}
        </div>
      )}
      {editing && !proposed && (
        <div className="composition__editing">
          <label>
            Título
            <input
              value={script.title}
              maxLength={160}
              onChange={(e) => change({ ...script, title: e.target.value })}
            />
          </label>
          <label>
            Qué vamos a contar
            <textarea
              value={script.premise}
              onChange={(e) => change({ ...script, premise: e.target.value })}
            />
          </label>
          <label>
            El momento aha
            <textarea
              value={script.aha}
              onChange={(e) => change({ ...script, aha: e.target.value })}
            />
          </label>
          <label>
            Cierre
            <textarea
              value={script.ending}
              onChange={(e) => change({ ...script, ending: e.target.value })}
            />
          </label>
        </div>
      )}
      {editing && !proposed && (
        <details className="composition__sources">
          <summary>Ajustar las solicitudes de material</summary>
          {script.requests.map((r, n) => (
            <div key={r.id}>
              <strong>{r.title}</strong>
              <label>
                Instrucciones
                <textarea
                  value={r.instructions}
                  onChange={(e) =>
                    change({
                      ...script,
                      requests: script.requests.map((q, i) =>
                        i === n ? { ...q, instructions: e.target.value } : q,
                      ),
                    })
                  }
                />
              </label>
              <label>
                Encuadre
                <textarea
                  value={r.framing}
                  onChange={(e) =>
                    change({
                      ...script,
                      requests: script.requests.map((q, i) =>
                        i === n ? { ...q, framing: e.target.value } : q,
                      ),
                    })
                  }
                />
              </label>
              <label>
                Lugar
                <input
                  value={r.location}
                  onChange={(e) =>
                    change({
                      ...script,
                      requests: script.requests.map((q, i) =>
                        i === n ? { ...q, location: e.target.value } : q,
                      ),
                    })
                  }
                />
              </label>
              <label>
                Alternativa
                <textarea
                  value={r.alternative}
                  onChange={(e) =>
                    change({
                      ...script,
                      requests: script.requests.map((q, i) =>
                        i === n ? { ...q, alternative: e.target.value } : q,
                      ),
                    })
                  }
                />
              </label>
            </div>
          ))}
        </details>
      )}
      <ol className="composition__scenes">
        {script.scenes.map((scene, n) => (
          <li key={scene.id}>
            <div
              className={
                "composition__frame composition__frame--" +
                scene.shot.toLowerCase()
              }
              aria-label={"Referencia de encuadre: " + shotNames[scene.shot]}
            >
              <span className="composition__frame-number">
                {String(n + 1).padStart(2, "0")}
              </span>
              <span className="composition__frame-mark" aria-hidden="true">
                {scene.shot === "FACE"
                  ? "◯"
                  : scene.shot === "SCREEN"
                    ? "▱"
                    : scene.shot === "HANDS"
                      ? "⌁"
                      : scene.shot === "PLACE"
                        ? "⌖"
                        : "✦"}
              </span>
              <strong>{shotNames[scene.shot]}</strong>
              <small>Guía de encuadre · {scene.seconds}s</small>
            </div>
            <div className="composition__scene-body">
              <h3>{scene.title}</h3>
              {editing && !proposed ? (
                <>
                  <label>
                    Qué mostramos
                    <select
                      value={scene.shot}
                      onChange={(e) =>
                        sceneType(n, e.target.value as typeof scene.shot)
                      }
                    >
                      {Object.entries(shotNames).map(([id, name]) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Quién narra
                    <select
                      value={scene.voice}
                      onChange={(e) =>
                        change({
                          ...script,
                          scenes: script.scenes.map((q, i) =>
                            i === n
                              ? {
                                  ...q,
                                  voice: e.target.value as typeof scene.voice,
                                }
                              : q,
                          ),
                        })
                      }
                    >
                      {Object.entries(voiceNames).map(([id, name]) => (
                        <option value={id} key={id}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Qué vemos
                    <textarea
                      value={scene.visual}
                      onChange={(e) =>
                        change({
                          ...script,
                          scenes: script.scenes.map((s, i) =>
                            i === n ? { ...s, visual: e.target.value } : s,
                          ),
                        })
                      }
                    />
                  </label>
                  <label>
                    Qué se escucha
                    <textarea
                      value={scene.spoken}
                      onChange={(e) =>
                        change({
                          ...script,
                          scenes: script.scenes.map((s, i) =>
                            i === n ? { ...s, spoken: e.target.value } : s,
                          ),
                        })
                      }
                    />
                  </label>
                  <label>
                    Texto en pantalla
                    <input
                      value={scene.onScreen}
                      onChange={(e) =>
                        change({
                          ...script,
                          scenes: script.scenes.map((s, i) =>
                            i === n ? { ...s, onScreen: e.target.value } : s,
                          ),
                        })
                      }
                    />
                  </label>
                </>
              ) : (
                <>
                  <p>
                    <span className="composition__label">Qué vemos</span>
                    {scene.visual}
                  </p>
                  {scene.spoken && (
                    <blockquote>
                      <span className="composition__label">
                        {voiceNames[scene.voice]}
                      </span>
                      «{scene.spoken}»
                    </blockquote>
                  )}
                  {scene.onScreen && (
                    <p>
                      <span className="composition__label">En pantalla</span>
                      {scene.onScreen}
                    </p>
                  )}
                </>
              )}
              {scene.requestId && (
                <a href={"#request-" + item.id + "-" + scene.requestId}>
                  Ver qué necesitamos para esta escena →
                </a>
              )}
            </div>
          </li>
        ))}
      </ol>
      <div className="composition__closing">
        <span className="composition__label">Cómo cerramos</span>
        <p>{script.ending}</p>
      </div>
      <details className="composition__sources">
        <summary>Por qué esta historia · Rumbo y fuentes</summary>
        <p>{script.relationship.project}</p>
        <p>{script.relationship.topic}</p>
        <p>{script.relationship.format}</p>
        <p>Objetivo: {item.brief.direction.objective}</p>
        <p>Público: {item.brief.direction.audience}</p>
        {item.brief.sources.map((s) => (
          <div key={s.id}>
            <strong>{s.title}</strong>
            <small>
              {s.track === "PROJECT"
                ? "Proyecto documentado"
                : s.classification === "BACKED_TREND"
                  ? "Tendencia respaldada"
                  : "Referencia; tendencia sin demostrar"}
            </small>
            {s.url.startsWith("https://") && (
              <a href={s.url} target="_blank" rel="noopener noreferrer">
                Abrir fuente ↗
              </a>
            )}
          </div>
        ))}
      </details>
      <section id={"requests-" + item.id} className="composition__requests">
        <h2>
          {pending.length ? "Necesitamos de ti" : "Ya tenemos lo necesario"}
        </h2>
        <p>
          Graba las tomas del mismo lugar en una sola sesión. Las confirmaciones
          nos ayudan a contar lo que realmente ocurrió.
        </p>
        {Array.from(
          new Set(
            [...script.requests]
              .sort(
                (a, b) =>
                  Number(b.kind === "CONFIRMATION") -
                  Number(a.kind === "CONFIRMATION"),
              )
              .map((r) =>
                r.kind === "CONFIRMATION"
                  ? "Antes de grabar"
                  : r.location || "Tu espacio de trabajo",
              ),
          ),
        ).map((group) => (
          <div key={group}>
            <h3>{group}</h3>
            {script.requests
              .filter(
                (r) =>
                  (r.kind === "CONFIRMATION"
                    ? "Antes de grabar"
                    : r.location || "Tu espacio de trabajo") === group,
              )
              .map((r) => (
                <RequestCard
                  key={r.id}
                  request={r}
                  item={item}
                  disabled={busy || proposed || dirty}
                  post={post}
                />
              ))}
          </div>
        ))}
      </section>
      {!proposed && (
        <section className="composition__handoff">
          <h2>
            {item.status === "READY"
              ? "Guion y materiales listos para Producción"
              : "Antes de pasar a Producción"}
          </h2>
          {item.status === "READY" ? (
            <>
              <p>
                El paquete conserva el guion, las fuentes, tus confirmaciones y
                los materiales. La narración aún no se ha generado. La
                publicación necesita su aprobación posterior.
              </p>
              <a
                className="composition__primary"
                href={endpoint + "?bundle=" + item.id}
                download
              >
                Descargar paquete de producción
              </a>
            </>
          ) : (
            <>
              <p>
                {pending.length
                  ? pending.length === 1
                    ? "Falta una solicitud por completar."
                    : `Faltan ${pending.length} solicitudes por completar.`
                  : "Las solicitudes están completas. Revisa el guion antes de continuar."}
              </p>
              <label className="composition__check">
                <input
                  type="checkbox"
                  checked={approved}
                  disabled={busy || dirty}
                  onChange={(e) => setApproved(e.target.checked)}
                />
                Revisé el guion y refleja nuestra experiencia real.
              </label>
              {hasVoice && (
                <label className="composition__check">
                  <input
                    type="checkbox"
                    checked={narration}
                    disabled={busy || dirty}
                    onChange={(e) => setNarration(e.target.checked)}
                  />
                  Apruebo el texto señalado para mi modelo de voz.
                </label>
              )}
              <button
                className="composition__primary"
                disabled={
                  busy ||
                  dirty ||
                  !!pending.length ||
                  !approved ||
                  (hasVoice && !narration)
                }
                onClick={() =>
                  void post({
                    action: "ready",
                    id: item.id,
                    version: item.version,
                    scriptApproved: true,
                    narrationApproved: narration,
                  })
                }
              >
                Dejar lista para Producción
              </button>
              <small>
                Prepara el paquete local. No genera audio ni publica.
              </small>
            </>
          )}
        </section>
      )}
    </article>
  )
}
function RequestCard({
  request: r,
  item,
  disabled,
  post,
}: {
  request: Script["requests"][number]
  item: Composition
  disabled: boolean
  post: (
    data: Record<string, unknown> | FormData,
  ) => Promise<Composition | null>
}) {
  const answer = item.answers[r.id],
    files = item.attachments.filter((a) => a.requestId === r.id),
    [text, setText] = useState(answer?.text || ""),
    input = useRef<HTMLInputElement>(null)
  const answerKey = "presence:composition-answer:" + item.id + ":" + r.id
  useEffect(() => {
    Promise.resolve().then(() => {
      try {
        const value = localStorage.getItem(answerKey)
        if (value) setText(value)
      } catch {}
    })
  }, [answerKey])
  function rememberAnswer(value: string) {
    setText(value)
    try {
      localStorage.setItem(answerKey, value)
    } catch {}
  }
  async function saveAnswer() {
    const result = await post({
      action: "request",
      id: item.id,
      version: item.version,
      requestId: r.id,
      status: "DONE",
      text,
    })
    if (result)
      try {
        localStorage.removeItem(answerKey)
      } catch {}
  }
  async function attach(file: File) {
    const data = new FormData()
    data.set("id", item.id)
    data.set("version", String(item.version))
    data.set("requestId", r.id)
    data.set("commandId", crypto.randomUUID())
    data.set("file", file)
    await post(data)
  }
  return (
    <article
      id={"request-" + item.id + "-" + r.id}
      className="composition__request"
    >
      <header>
        <h4>{r.title}</h4>
        <span>
          {answer?.status === "DONE"
            ? "Listo"
            : answer?.status === "UNAVAILABLE"
              ? "Necesita otra solución"
              : "Pendiente"}
        </span>
      </header>
      <p>{r.instructions}</p>
      {r.kind !== "CONFIRMATION" && (
        <p className="composition__capture">
          {[r.equipment, r.framing, r.seconds ? `${r.seconds} segundos` : ""]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
      <details>
        <summary>Para qué sirve y alternativa</summary>
        <p>{r.why}</p>
        <p>{r.alternative}</p>
      </details>
      {r.kind === "CONFIRMATION" ? (
        <>
          <label>
            Lo que pasó realmente
            <textarea
              disabled={disabled}
              rows={3}
              value={text}
              maxLength={3000}
              onChange={(e) => rememberAnswer(e.target.value)}
              placeholder="Confirma la experiencia o aclara qué debemos corregir."
            />
          </label>
          <button
            disabled={disabled || text.trim().length < 10}
            onClick={() => void saveAnswer()}
          >
            Guardar mi contexto
          </button>
        </>
      ) : (
        <>
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,video/mp4,video/quicktime,video/webm"
            disabled={disabled}
            aria-label={"Adjuntar material: " + r.title}
            onChange={(e) => {
              if (e.target.files?.[0]) void attach(e.target.files[0])
            }}
          />
          <small>
            PNG/JPEG o MP4/MOV/WebM · máximo 32 MB · sólo se guarda en esta Mac.
          </small>
          {files.map((f) => (
            <a key={f.id} href={endpoint + "?asset=" + f.id} download>
              {f.name} · {(f.size / 1024 / 1024).toFixed(1)} MB
            </a>
          ))}
          {!!files.length && answer?.status !== "DONE" && (
            <button
              disabled={disabled}
              onClick={() =>
                void post({
                  action: "request",
                  id: item.id,
                  version: item.version,
                  requestId: r.id,
                  status: "DONE",
                  text: "Material revisado después de editar el guion",
                })
              }
            >
              Esta toma sirve para el guion actualizado
            </button>
          )}
        </>
      )}
      {answer?.status !== "UNAVAILABLE" && (
        <button
          className="composition__quiet"
          disabled={disabled}
          onClick={() =>
            void post({
              action: "request",
              id: item.id,
              version: item.version,
              requestId: r.id,
              status: "UNAVAILABLE",
              text: "No puedo aportar esto; hay que ajustar el guion o la toma.",
            })
          }
        >
          No puedo aportar esto
        </button>
      )}
      {answer?.status === "UNAVAILABLE" && (
        <p role="status">
          Queda pendiente ajustar esta escena o aportar la alternativa. No se
          marcará como completa automáticamente.
        </p>
      )}
    </article>
  )
}

export function CompositionProduction() {
  const [items, setItems] = useState<Composition[]>([])
  useEffect(() => {
    let live = true
    fetch(endpoint, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (live && d)
          setItems(
            d.items.filter(
              (i: Composition) => i.status === "READY" && !i.archived,
            ),
          )
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  if (!items.length) return null
  return (
    <section className="composition presence__panel presence__panel--full">
      <p className="presence__eyebrow">DESDE COMPOSICIÓN</p>
      <h2>Guiones y materiales listos</h2>
      <p>
        Estos paquetes están preparados localmente. La voz, los visuales y la
        publicación aún no se han ejecutado.
      </p>
      {items.map((i) => (
        <article key={i.id}>
          <h3>{i.script.title}</h3>
          <p>
            {networks[i.brief.platform]} · {i.script.scenes.length} escenas ·{" "}
            {i.attachments.length} materiales
          </p>
          <a href={endpoint + "?bundle=" + i.id} download>
            Descargar paquete para producir
          </a>
        </article>
      ))}
    </section>
  )
}
