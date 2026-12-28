"use client"

import { useEffect, useState, type ReactNode } from "react"
import {
  directionPreset,
  populatedFields,
} from "@/lib/presence-direction-presets"
import { useEditorialMemory } from "./use-editorial-memory"
import { FloatingEditorial } from "./floating-editorial"
import type { Locale } from "@/lib/i18n"
import {
  RadarMeasurementSources,
  type RadarMeasurementSample,
} from "./radar-measurement-sources"
import "./exploration.css"

export type RadarSampleFrame = {
  key: string
  current: number
  baseline: number
}

export type Finding = {
  id: string
  title: string
  angle: string
  source_url: string
  source_note: string
  audience?: string
  evidence?: string
  origin?: string
  priority?: "NORMAL" | "HIGH"
  status: string
  created_at: string
  research_track?: "PROJECT" | "SERVICE_TREND" | "CHANNEL_TREND"
  quality_state?: "SOURCE_CHECKED" | "NEEDS_REVIEW" | "REFERENCE_ONLY"
  qualification?: {
    version: number
    level?: string
    brunovaRelevance: string
    audienceFit: string
    market: string
    basis: string
    evidence: { url: string; dateLabel: string | null; metric: string | null }[]
  } | null
  signal_kind?: "REPEATED_PATTERN" | "PLATFORM_TREND_LISTING"
  trend_signal?: string
  observed_at?: string
  platform?: string
  project_scope?: "BRUNOVA" | "PERSONAL"
  company?: string
  sources?: {
    url: string
    title: string
    excerpt: string
    observedAt: string
    publishedAt?: string
  }[]
  usage_state?: "AVAILABLE" | "IN_USE" | "EXHAUSTED"
  usage_count?: number
  adaptations?: {
    id: string
    ideaId: string
    title: string
    platform: string
    status: string
    drafts?: { id: string; status: string }[]
  }[]
  project_stage?: string
  last_reviewed_at?: string
  project_history?: {
    kind: string
    summary: string
    stage: string
    observed_at: string
  }[]
  trend_assessment?: {
    classification: string
    adoptionGrowth: number | null
    diffusionChange: number
    scope: string
    reason: string
    current: {
      samples?: RadarMeasurementSample[]
      sampledPosts: number
      matchedPosts: number
      adoptionShare: number | null
      independentCreators: number
      activeDays: number
    }
    baseline: {
      samples?: RadarMeasurementSample[]
      sampledPosts: number
      matchedPosts: number
      adoptionShare: number | null
      independentCreators: number
    }
  } | null
  project_name?: string
}
export function findingSource(item: Finding) {
  if (item.origin === "DEV01_HQ") return "projects"
  try {
    const url = new URL(item.source_url)
    if (
      url.protocol === "https:" &&
      !/^(docs|drive)\.google\.com$/.test(url.hostname)
    )
      return "public"
  } catch {}
  return "team"
}
export function projectScope(item: Finding) {
  if (item.project_scope) return item.project_scope
  if (item.origin === "DEV01_HQ") return "BRUNOVA"
  if (
    item.origin === "JORGE" &&
    /\b(?:Brunia|ChambaScout|Panky|CES)(?:\/docs\/|\b)/i.test(
      item.evidence || "",
    )
  )
    return "PERSONAL"
  return null
}
export function projectName(item: Finding) {
  return (
    item.project_name ||
    item.evidence?.match(/\b(Brunia|ChambaScout|Panky|CES)\b/i)?.[1] ||
    ""
  )
}
export function projectCompany(item: Finding) {
  return item.company || (item.origin === "DEV01_HQ" ? "Headquarters" : "")
}
/** A saved link is not a trend: require explicit classification, dated signal and source. */
export function radarTrack(item: Finding, now = Date.now()) {
  if (item.quality_state === "NEEDS_REVIEW") return "saved"
  if (item.quality_state === "REFERENCE_ONLY") return "references"
  if (
    item.research_track === "SERVICE_TREND" ||
    item.research_track === "CHANNEL_TREND"
  ) {
    const age = now - Date.parse(item.observed_at || "")
    let source = false
    try {
      source = new URL(item.source_url).protocol === "https:"
    } catch {}
    if (
      source &&
      item.trend_signal?.trim() &&
      age >= 0 &&
      age <= 7 * 86400000
    ) {
      if (item.research_track === "SERVICE_TREND") return "topics"
      if (item.platform) return "formats"
    }
    return "saved"
  }
  return item.research_track === "PROJECT" || projectScope(item)
    ? "projects"
    : "saved"
}
const channels = [
  ["LINKEDIN", "LinkedIn"],
  ["INSTAGRAM", "Instagram"],
  ["TIKTOK", "TikTok"],
  ["FACEBOOK", "Facebook"],
] as const
export function Exploration({
  locale,
  items: loadedItems,
  activePlatforms,
  loading,
  researching = false,
  researchScope,
  researchPaused = false,
  sampleFrames = [],
  incomplete = false,
  busy,
  archived,
  canManage,
  onArchived,
  onInterest,
  recovery,
  intake,
  more,
  onDirection,
  onAdapt,
  onStartAdapt,
  onUsage,
  schedule,
}: {
  locale: Locale
  items: Finding[]
  activePlatforms: string[]
  incomplete?: boolean
  researching?: boolean
  researchScope?: "TRENDS" | "PROJECTS" | "FULL"
  researchPaused?: boolean
  sampleFrames?: RadarSampleFrame[]
  loading: boolean
  busy: boolean
  archived: boolean
  canManage: boolean
  onArchived: (value: boolean) => void
  onInterest: (item: Finding, priority: "HIGH" | "NORMAL") => Promise<unknown>
  recovery: (item: Finding) => ReactNode
  intake?: ReactNode
  more?: ReactNode
  onDirection: () => void
  onAdapt: (ideaId?: string) => void
  onStartAdapt?: (item: Finding, platform: string) => Promise<unknown>
  onUsage?: (item: Finding, action: "exhaust" | "reopen") => Promise<unknown>
  schedule?: {
    intervalDays: number
    lastSuccessfulReviewAt: string | null
    nextDueAt: string
    lastResult: string | null
  } | null
}) {
  const es = locale === "es"
  // A tab change can still hold the previous response until the new read ends.
  // Do not present archived results or a prior run's counts as current evidence.
  const items = loading ? [] : loadedItems
  const [channel, setChannel] = useState("LINKEDIN")
  const [track, setTrack] = useState("projects")
  const [interested, setInterested] = useState(false)
  const [usedUp, setUsedUp] = useState(false)
  const [project, setProject] = useState("BRUNOVA")
  const [company, setCompany] = useState("all")
  const researchRelevant =
    !researchScope ||
    researchScope === "FULL" ||
    (researchScope === "PROJECTS" ? track === "projects" : track !== "projects")
  const sample =
    loading || track === "projects"
      ? undefined
      : sampleFrames.find(
          (frame) =>
            frame.key ===
            `${channel}:${track === "topics" ? "SERVICE_TREND" : "CHANNEL_TREND"}`,
        )
  const hasSample = Boolean(sample && sample.current + sample.baseline > 0)
  const sampleComplete = Boolean(
    sample && sample.current >= 10 && sample.baseline >= 10,
  )
  useEffect(() => {
    try {
      const saved = localStorage.getItem("presence:last-direction-channel")
      // Restore the existing preference only after hydration.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (channels.some(([id]) => id === saved)) setChannel(saved!)
      const savedProject = localStorage.getItem("presence:radar-project")
      if (["BRUNOVA", "PERSONAL"].includes(savedProject || ""))
        setProject(savedProject!)
      const previous = localStorage.getItem("presence:radar-track")
      if (["projects", "topics", "formats"].includes(previous || ""))
        setTrack(previous!)
    } catch {}
  }, [])
  const channelName = channels.find(([id]) => id === channel)![1]
  const { memory, status } = useEditorialMemory("Rumbo", channelName)
  const fields = {
    ...directionPreset(channel),
    ...populatedFields(memory?.fields),
  }
  const tracks = [
    {
      id: "projects",
      icon: "◈",
      title: es ? "Proyectos" : "Projects",
      detail: es
        ? "Lo que hacemos en Brunova y por cuenta propia"
        : "Brunova and personal work",
      purpose: es
        ? "Mostrar lo que sabemos resolver."
        : "Show what we can solve.",
    },
    {
      id: "topics",
      icon: "↗",
      title: es ? "Temas en tendencia" : "Trending topics",
      detail: es
        ? "Conversaciones sobre lo que ofrecemos"
        : "Conversations around our services",
      purpose: es
        ? "Conectar lo que ofrecemos con una necesidad actual."
        : "Connect our services to a current need.",
    },
    {
      id: "formats",
      icon: "▤",
      title: es ? "Tendencias por red" : "Channel trends",
      detail: es
        ? "Ganchos, formatos y maneras de contar"
        : "Hooks, formats and storytelling",
      purpose: es
        ? "Tomar una forma de contar y hacerla nuestra."
        : "Adapt a useful storytelling format.",
    },
  ]
  const inDecisionView = (item: Finding) => {
    if (archived) return true
    if (usedUp) return item.usage_state === "EXHAUSTED"
    return (
      item.usage_state !== "EXHAUSTED" &&
      (!interested || item.priority === "HIGH")
    )
  }
  const selected = tracks.find((t) => t.id === track) || tracks[0]!
  const forTrack = (item: Finding) =>
    radarTrack(item) === track &&
    (track === "projects" || item.platform === channel)
  const companies = [
    ...new Set(
      items
        .filter(
          (item) =>
            radarTrack(item) === "projects" && projectScope(item) === "BRUNOVA",
        )
        .map(projectCompany)
        .filter(Boolean),
    ),
  ]
  const visible = items.filter(
    (item) =>
      forTrack(item) &&
      inDecisionView(item) &&
      (track !== "projects" ||
        (projectScope(item) === project &&
          (project !== "BRUNOVA" ||
            company === "all" ||
            projectCompany(item) === company))),
  )
  const unassignedTopics = items.filter(
    (item) =>
      radarTrack(item) === "topics" && !item.platform && inDecisionView(item),
  )
  const references =
    track === "projects"
      ? []
      : items.filter(
          (item) =>
            radarTrack(item) === "references" &&
            inDecisionView(item) &&
            item.platform === channel &&
            item.research_track ===
              (track === "topics" ? "SERVICE_TREND" : "CHANNEL_TREND"),
        )
  const relatedFormats = items.filter(
    (item) =>
      item.platform === channel &&
      item.research_track === "CHANNEL_TREND" &&
      ["references", "formats"].includes(radarTrack(item)) &&
      inDecisionView(item),
  )
  const saved = items.filter(
    (item) =>
      radarTrack(item) === "saved" &&
      inDecisionView(item) &&
      (track === "projects"
        ? item.research_track === "PROJECT" &&
          projectScope(item) === project &&
          (project !== "BRUNOVA" ||
            company === "all" ||
            projectCompany(item) === company)
        : item.platform === channel &&
          item.research_track ===
            (track === "topics" ? "SERVICE_TREND" : "CHANNEL_TREND")),
  )
  const short = (value: string, length = 150) =>
    value.length > length
      ? value.slice(0, length).replace(/\s+\S*$/, "") + "…"
      : value
  const safeLink = (value: string) => {
    try {
      const url = new URL(value)
      return url.protocol === "https:" ? url : null
    } catch {
      return null
    }
  }
  function choose(id: string) {
    setTrack(id)
    setInterested(false)
    setUsedUp(false)
    try {
      localStorage.setItem("presence:radar-track", id)
    } catch {}
  }
  function card(item: Finding) {
    const link = safeLink(item.source_url)
    const comparisonComplete = Boolean(
      item.trend_assessment &&
      item.trend_assessment.current.sampledPosts >= 10 &&
      item.trend_assessment.baseline.sampledPosts >= 10,
    )
    return (
      <article className="radar__finding" key={item.id}>
        <div className="radar__meta">
          <span>
            {track === "projects"
              ? projectCompany(item) ||
                projectName(item) ||
                (projectScope(item) === "PERSONAL" ? "Personal" : "Brunova")
              : link?.hostname || (es ? "Aporte propio" : "Own contribution")}
          </span>
          <time dateTime={item.observed_at || item.created_at}>
            {item.observed_at
              ? es
                ? "Observado "
                : "Observed "
              : es
                ? "Guardado "
                : "Saved "}
            {new Date(item.observed_at || item.created_at).toLocaleDateString(
              locale,
              { day: "numeric", month: "short" },
            )}
          </time>
        </div>
        <h3>{item.title}</h3>
        {item.angle && <p className="radar__summary">{short(item.angle)}</p>}
        {item.qualification?.brunovaRelevance && (
          <p className="radar__signal">
            <strong>{es ? "Para Brunova: " : "For Brunova: "}</strong>
            {short(item.qualification.brunovaRelevance, 150)}
          </p>
        )}
        {track !== "projects" && (
          <p className="radar__evidence-level">
            {item.signal_kind === "PLATFORM_TREND_LISTING"
              ? es
                ? link?.searchParams.get("region") === "US"
                  ? "Listado oficial · Estados Unidos"
                  : "Listado oficial · revisa país y periodo"
                : "Official listing · check region and period"
              : [2, 3].includes(item.qualification?.version || 0)
                ? es
                  ? item.qualification?.level === "REFERENCE_ONLY"
                    ? "Caso con fuente · tendencia sin comprobar"
                    : item.qualification?.level === "SINGLE_OBSERVATION"
                      ? "Señal puntual · falta corroborar"
                      : item.qualification?.level === "BACKED_TREND"
                        ? "Crecimiento comprobado en la muestra observada"
                        : item.qualification?.level === "EMERGING_SIGNAL"
                          ? comparisonComplete
                            ? "Comparación completa · crecimiento no demostrado"
                            : "Señal emergente · comparación todavía insuficiente"
                          : "Interés observado · crecimiento no medido"
                  : "Observed evidence · see scope"
                : es
                  ? "Patrón observado · crecimiento sin comprobar"
                  : "Observed pattern · growth unverified"}
          </p>
        )}
        {track === "formats" && link?.searchParams.get("region") === "US" && (
          <p className="radar__signal">
            {es
              ? "Esta referencia no acredita una tendencia en México ni resultados para Brunova."
              : "This reference does not establish a Mexican trend or outcomes for Brunova."}
          </p>
        )}
        {item.trend_signal && (
          <p className="radar__signal">{short(item.trend_signal, 120)}</p>
        )}
        {item.usage_state === "EXHAUSTED" ? (
          <p className="radar__usage">
            {es
              ? "Ya aprovechado · puedes reabrirlo"
              : "Used up · can be reopened"}
          </p>
        ) : (
          !!item.usage_count && (
            <p className="radar__usage">
              {es ? "En uso" : "In use"} · {item.usage_count}{" "}
              {es
                ? item.usage_count === 1
                  ? "pieza vinculada"
                  : "piezas vinculadas"
                : "linked pieces"}
            </p>
          )
        )}
        {item.project_stage && item.project_stage !== "UNKNOWN" && (
          <p className="radar__usage">
            {{
              PLANNED: "Planificado",
              ACTIVE: "En desarrollo",
              PROTOTYPE: "Prototipo",
              DEPLOYED: "En producción",
              MAINTENANCE: "En mantenimiento",
              PAUSED: "En pausa",
              COMPLETED: "Finalizado",
            }[item.project_stage] || item.project_stage}
          </p>
        )}
        {[
          "PROJECT_UPDATE",
          "SOURCE_REFRESH",
          "STATE_DOCUMENTED",
          "STATE_CHANGE",
        ].includes(item.project_history?.[0]?.kind || "") && (
          <p className="radar__usage">
            {es
              ? ["STATE_CHANGE", "STATE_DOCUMENTED"].includes(
                  item.project_history?.[0]?.kind || "",
                )
                ? "Estado documentado actualizado"
                : "Fuentes actualizadas"
              : "Updated project evidence"}
          </p>
        )}
        <div className="radar__actions">
          {canManage && !archived && (
            <button
              type="button"
              aria-pressed={item.priority === "HIGH"}
              disabled={busy}
              onClick={() =>
                void onInterest(
                  item,
                  item.priority === "HIGH" ? "NORMAL" : "HIGH",
                )
              }
            >
              {item.priority === "HIGH"
                ? es
                  ? "✓ Me interesa"
                  : "✓ Interested"
                : es
                  ? "Me interesa"
                  : "Interested"}
            </button>
          )}
          {canManage &&
            !archived &&
            item.usage_state !== "EXHAUSTED" &&
            onStartAdapt && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void onStartAdapt(
                    item,
                    track === "projects" ? "LINKEDIN" : channel,
                  )
                }
              >
                {es
                  ? item.usage_count
                    ? "Crear otra pieza"
                    : "Trabajar en Composición"
                  : "Start composition"}
              </button>
            )}
          {canManage &&
            !archived &&
            item.usage_state === "EXHAUSTED" &&
            onUsage && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void onUsage(item, "reopen")}
              >
                {es ? "Volver a trabajar este hallazgo" : "Reopen finding"}
              </button>
            )}
          <details className="radar__detail">
            <summary>{es ? "Ver detalle" : "View details"}</summary>
            <div>
              {item.angle && <p>{item.angle}</p>}
              {!!item.adaptations?.length && (
                <section
                  className="radar__sources"
                  aria-label={es ? "Piezas de este hallazgo" : "Linked pieces"}
                >
                  <strong>
                    {es ? "Lo que ya estamos trabajando" : "Work in progress"}
                  </strong>
                  {item.adaptations.map((a) => (
                    <button
                      type="button"
                      key={a.id}
                      onClick={() => onAdapt(a.ideaId)}
                    >
                      {a.title} · {a.platform} ·{" "}
                      {{
                        IN_REVIEW: es ? "En revisión" : "In review",
                        IN_COMPOSITION: es
                          ? "En Composición"
                          : "In composition",
                        READY_FOR_PRODUCTION: es
                          ? "Lista para producir"
                          : "Ready for production",
                        PUBLISHED: es ? "Publicada" : "Published",
                        APPROVED: es ? "Aprobada" : "Approved",
                        CHANGES_REQUESTED: es
                          ? "Con cambios pedidos"
                          : "Changes requested",
                        DISCARDED: es
                          ? "Borrador descartado"
                          : "Draft discarded",
                      }[a.status] || (es ? "En Composición" : "In composition")}
                    </button>
                  ))}
                </section>
              )}
              {item.project_history && (
                <section
                  className="radar__sources"
                  aria-label={es ? "Historial del proyecto" : "Project history"}
                >
                  {item.project_history.map((h, i) => (
                    <div key={i}>
                      <strong>
                        {new Date(h.observed_at).toLocaleDateString(
                          es ? "es-MX" : "en-US",
                        )}
                      </strong>
                      <p>{h.summary}</p>
                    </div>
                  ))}
                </section>
              )}
              {item.trend_assessment && (
                <section
                  className="radar__sources"
                  aria-label={es ? "Cómo se midió" : "How it was measured"}
                >
                  <strong>
                    {es
                      ? "Dentro de la muestra revisada"
                      : "Within the observed sample"}
                  </strong>
                  <p>
                    {es ? "Adopción: " : "Adoption: "}
                    {item.trend_assessment.baseline.matchedPosts}/
                    {item.trend_assessment.baseline.sampledPosts} →{" "}
                    {item.trend_assessment.current.matchedPosts}/
                    {item.trend_assessment.current.sampledPosts}
                  </p>
                  <p>
                    {es
                      ? "Creadores independientes: "
                      : "Independent creators: "}
                    {item.trend_assessment.baseline.independentCreators} →{" "}
                    {item.trend_assessment.current.independentCreators}
                  </p>
                  <p>
                    {comparisonComplete &&
                    item.trend_assessment.classification !== "BACKED_TREND"
                      ? es
                        ? "La comparación está completa y no demuestra crecimiento sostenido en esta muestra."
                        : "The comparison is complete and does not demonstrate sustained growth in this sample."
                      : item.trend_assessment.reason}
                  </p>
                </section>
              )}
              {item.trend_assessment && (
                <RadarMeasurementSources
                  current={item.trend_assessment.current.samples}
                  baseline={item.trend_assessment.baseline.samples}
                  criterion={item.title}
                  es={es}
                />
              )}
              {canManage &&
                !archived &&
                item.usage_state !== "EXHAUSTED" &&
                onUsage && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onUsage(item, "exhaust")}
                  >
                    {es ? "Ya aproveché este hallazgo" : "Mark used up"}
                  </button>
                )}

              {item.qualification && (
                <section
                  className="radar__sources"
                  aria-label={es ? "Relación con Brunova" : "Brunova relevance"}
                >
                  <p>{item.qualification.brunovaRelevance}</p>
                  <p>{item.qualification.audienceFit}</p>
                  <small>
                    {item.qualification.market === "MX_LATAM"
                      ? "México / Latinoamérica"
                      : item.qualification.market === "GLOBAL"
                        ? "Formato internacional de otros sectores; alcance local sin comprobar"
                        : "Contexto B2B internacional; sin atribuir alcance local"}
                  </small>
                </section>
              )}
              {item.audience && (
                <p>
                  <strong>{es ? "Para quién: " : "Audience: "}</strong>
                  {item.audience}
                </p>
              )}
              {item.sources?.length ? (
                <section
                  className="radar__sources"
                  aria-label={es ? "Fuentes verificadas" : "Verified sources"}
                >
                  {item.sources.map((source) => {
                    const original = safeLink(source.url)
                    const dated = item.qualification?.evidence.find(
                      (e) => e.url === source.url,
                    )
                    return (
                      <div key={source.url}>
                        <strong>{source.title}</strong>
                        <p>{source.excerpt}</p>
                        {dated && (
                          <small>
                            {dated.dateLabel ||
                              (es ? "Fecha no visible" : "Date unavailable")}
                            {dated.metric ? ` · ${dated.metric}` : ""}
                          </small>
                        )}
                        {original ? (
                          <a
                            href={original.href}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {es
                              ? "Abrir fuente original"
                              : "Open original source"}{" "}
                            ↗
                          </a>
                        ) : (
                          <small>
                            {es
                              ? "Documento interno · lectura verificada"
                              : "Internal document · verified reading"}
                          </small>
                        )}
                      </div>
                    )
                  })}
                </section>
              ) : (
                <>
                  {item.source_note && <p>{item.source_note}</p>}
                  {item.evidence && <p>{item.evidence}</p>}
                  {link ? (
                    <a href={link.href} target="_blank" rel="noreferrer">
                      {es ? "Abrir fuente" : "Open source"} ↗
                    </a>
                  ) : (
                    <p>
                      {es
                        ? "Todavía falta una fuente."
                        : "A source is still needed."}
                    </p>
                  )}
                </>
              )}
              {recovery(item)}
            </div>
          </details>
        </div>
      </article>
    )
  }
  return (
    <div className="exploration radar" aria-busy={loading}>
      <FloatingEditorial
        section="Radar"
        channel={track === "projects" ? "Proyectos" : channelName}
        context={{
          currentView: "Radar",
          direction: track === "projects" ? undefined : fields,
          filters: {
            line: selected.title,
            projectScope: track === "projects" ? project : undefined,
            company:
              track === "projects" && project === "BRUNOVA"
                ? company
                : undefined,
            selection: usedUp
              ? "Ya aprovechados"
              : interested
                ? "Me interesan"
                : "Todos",
            status: archived ? "Descartados" : "Activos",
          },
          visibleItems: [...visible, ...references].slice(0, 8),
          visibleItemCount: visible.length + references.length,
          scope:
            "Three independent research lines: own projects, service topic trends, and channel format trends. Do not call legacy saved links trends. Trends require original source, observed date, and a recent signal. Projects have no social-network filter. Both topic and presentation trends require explicit network evidence; a general technical discussion is not evidence from each network. Repeated examples alone do not demonstrate growth or performance.",
        }}
      />
      <div
        className="radar__tracks"
        role="group"
        aria-label={es ? "Qué investigar" : "Research lines"}
      >
        {tracks.map((t) => {
          const count = items.filter(
            (item) =>
              radarTrack(item) === t.id &&
              inDecisionView(item) &&
              (t.id === "projects" || item.platform === channel),
          ).length
          return (
            <button
              type="button"
              key={t.id}
              aria-pressed={track === t.id}
              onClick={() => choose(t.id)}
            >
              <span aria-hidden="true" className="radar__track-icon">
                {t.icon}
              </span>
              <strong>{t.title}</strong>
              <span>{t.detail}</span>
              {count > 0 && (
                <small>
                  {count}{" "}
                  {es
                    ? usedUp
                      ? "ya aprovechados"
                      : archived
                        ? "descartados"
                        : interested
                          ? "de tu interés"
                          : "identificados"
                    : "identified"}
                </small>
              )}
            </button>
          )
        })}
      </div>
      {track !== "projects" && (
        <>
          <div className="radar__toolbar">
            <div
              className="exploration__channels"
              role="group"
              aria-label={es ? "Red social" : "Social channel"}
            >
              {channels
                .filter(([id]) => activePlatforms.includes(id))
                .map(([id, name]) => (
                  <button
                    type="button"
                    key={id}
                    aria-pressed={channel === id}
                    onClick={() => {
                      setChannel(id)
                      try {
                        localStorage.setItem(
                          "presence:last-direction-channel",
                          id,
                        )
                      } catch {}
                    }}
                  >
                    {name}
                  </button>
                ))}
            </div>
            <details className="radar__direction">
              <summary>{es ? "Enfoque de Rumbo" : "Channel direction"}</summary>
              <div>
                <strong>{channelName}</strong>
                <p>{fields.objective}</p>
                <p>{fields.topics}</p>
                <button type="button" onClick={onDirection}>
                  {es ? "Cambiar en Rumbo" : "Change in Direction"} ↗
                </button>
              </div>
            </details>
          </div>
          {status === "offline" && (
            <p role="status" className="radar__status">
              {es
                ? "Rumbo no está disponible. Mostramos el enfoque inicial del canal."
                : "Direction is unavailable. Showing the channel starting point."}
            </p>
          )}
        </>
      )}
      {track === "projects" && (
        <div
          className="radar__project-scope"
          role="group"
          aria-label={es ? "Proyectos de" : "Project scope"}
        >
          {[
            ["BRUNOVA", "Brunova"],
            ["PERSONAL", "Personal"],
          ].map(([id, label]) => (
            <button
              type="button"
              key={id}
              aria-pressed={project === id}
              onClick={() => {
                setProject(id!)
                setCompany("all")
                setInterested(false)
                try {
                  localStorage.setItem("presence:radar-project", id!)
                } catch {}
              }}
            >
              {label}
            </button>
          ))}
          {project === "BRUNOVA" && companies.length === 1 && (
            <span>{companies[0]}</span>
          )}
          {project === "BRUNOVA" && companies.length > 1 && (
            <div className="radar__companies" role="group" aria-label="Empresa">
              <button
                type="button"
                aria-pressed={company === "all"}
                onClick={() => setCompany("all")}
              >
                Todas las empresas
              </button>
              {companies.map((name) => (
                <button
                  type="button"
                  key={name}
                  aria-pressed={company === name}
                  onClick={() => setCompany(name)}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {!loading && researching && researchRelevant && (
        <p
          className="radar__count"
          role="status"
          aria-label={es ? "Avance de la investigación" : "Research progress"}
        >
          <strong>
            {researchPaused
              ? es
                ? "Investigación en pausa. Conservamos el avance."
                : "Research paused. Progress is saved."
              : track === "projects"
                ? es
                  ? "Revisando cambios en tus proyectos."
                  : "Reviewing changes in your projects."
                : sampleComplete
                  ? es
                    ? `Muestra completa de ${channelName}.`
                    : `${channelName} sample complete.`
                  : hasSample
                    ? es
                      ? `Comparando publicaciones de ${channelName}.`
                      : `Comparing ${channelName} posts.`
                    : es
                      ? `Buscando fuentes verificables de ${channelName}.`
                      : `Finding verifiable ${channelName} sources.`}
          </strong>
          {hasSample && sample && (
            <>
              <br />
              {es
                ? `${sample.current ? `Actuales: ${sample.current} de 10` : "Muestra actual pendiente"} · ${sample.baseline ? `Anteriores: ${sample.baseline} de 10` : "Muestra anterior pendiente"}.`
                : `${sample.current ? `Current: ${sample.current} of 10` : "Current sample pending"} · ${sample.baseline ? `Previous: ${sample.baseline} of 10` : "Previous sample pending"}.`}
            </>
          )}
          <br />
          {sampleComplete
            ? researchPaused
              ? es
                ? "La muestra de esta red está guardada."
                : "This network’s sample is saved."
              : es
                ? "La investigación continúa con las comparaciones pendientes."
                : "Research continues with the remaining comparisons."
            : es
              ? "Los resultados aparecen al terminar la comparación y verificar las fuentes."
              : "Results appear after the comparison and source checks are complete."}
        </p>
      )}
      {track === "projects" && schedule && (
        <p className="radar__count">
          {es ? "Revisión semanal" : "Weekly review"} ·{" "}
          {schedule.lastSuccessfulReviewAt
            ? `${es ? "Última revisión completa" : "Last complete review"}: ${new Intl.DateTimeFormat(es ? "es-MX" : "en", { dateStyle: "medium", timeZone: "America/Mexico_City" }).format(new Date(schedule.lastSuccessfulReviewAt))}`
            : es
              ? "Primera revisión completa pendiente"
              : "First complete review pending"}{" "}
          · {es ? "Próxima" : "Next"}:{" "}
          {new Intl.DateTimeFormat(es ? "es-MX" : "en", {
            dateStyle: "medium",
            timeZone: "America/Mexico_City",
          }).format(new Date(schedule.nextDueAt))}
        </p>
      )}
      {track === "projects" &&
        schedule &&
        ["FAILED", "TIMED_OUT", "CANCELLED", "PARTIAL"].includes(
          schedule.lastResult ?? "",
        ) && (
          <p className="radar__count" role="status">
            {es
              ? "La última revisión no se completó. Se conserva el inventario anterior."
              : "The last review did not complete. The previous inventory is preserved."}
          </p>
        )}
      {!loading && !researching && incomplete && track !== "projects" && (
        <p className="radar__count" role="status">
          {sample ? (
            <>
              <strong>
                {sample.current === 10 && sample.baseline === 10
                  ? es
                    ? `Muestra completa de ${channelName}.`
                    : `Complete ${channelName} sample.`
                  : es
                    ? `La comparación de ${channelName} quedó incompleta.`
                    : `The ${channelName} comparison is incomplete.`}
              </strong>
              <br />
              {es
                ? `Actuales: ${sample.current} de 10 · Anteriores: ${sample.baseline} de 10.`
                : `Current: ${sample.current} of 10 · Previous: ${sample.baseline} of 10.`}
              <br />
              {sample.current === 10 && sample.baseline === 10
                ? es
                  ? "La muestra completa no implica crecimiento demostrado. Revisa el resultado y sus fuentes."
                  : "A complete sample does not establish growth. Check the result and its sources."
                : es
                  ? "Faltan publicaciones verificables para medir crecimiento en esta comparación."
                  : "More verifiable posts are needed to measure growth in this comparison."}
            </>
          ) : es ? (
            "La revisión quedó parcial. Sólo mostramos lo que sí se pudo verificar."
          ) : (
            "The review is partial. Only verified findings are shown."
          )}
        </p>
      )}
      <div className="radar__results-heading">
        <h2>
          {archived
            ? es
              ? "Descartados"
              : "Discarded"
            : track === "projects"
              ? project === "BRUNOVA"
                ? "Trabajo con empresas"
                : "Desarrollos personales"
              : selected.title}
        </h2>
        <div>
          <button
            type="button"
            aria-pressed={!interested && !archived && !usedUp}
            onClick={() => {
              setInterested(false)
              setUsedUp(false)
              onArchived(false)
            }}
          >
            {es ? "Todos" : "All"}
          </button>
          <button
            type="button"
            aria-pressed={usedUp}
            onClick={() => {
              setInterested(false)
              setUsedUp(!usedUp)
              if (archived) onArchived(false)
            }}
          >
            {es ? "Ya aprovechados" : "Used up"}
          </button>
          <button
            type="button"
            aria-pressed={interested}
            onClick={() => {
              setInterested(!interested)
              setUsedUp(false)
              if (archived) onArchived(false)
            }}
          >
            {es ? "Me interesan" : "Interested"}
          </button>
          <button
            type="button"
            aria-pressed={archived}
            onClick={() => {
              setInterested(false)
              setUsedUp(false)
              onArchived(!archived)
            }}
          >
            {es ? "Descartados" : "Discarded"}
          </button>
        </div>
      </div>
      <p className="radar__count" role="status">
        {loading
          ? es
            ? "Cargando…"
            : "Loading…"
          : visible.length
            ? `${visible.length} ${es ? "identificados" : "identified"}`
            : null}
      </p>
      {track === "formats" && visible.length > 0 && (
        <p className="radar__review" role="note">
          {es
            ? "Una coincidencia entre publicaciones no demuestra que el formato esté creciendo o que funcione para Brunova. Revisa la señal y el alcance de cada referencia."
            : "Similar posts alone do not establish growth or effectiveness. Check each observation's signal and scope."}
        </p>
      )}
      <div className="radar__cards">{visible.map(card)}</div>
      {!loading && !researching && !visible.length && !references.length && (
        <section className="radar__empty">
          <span aria-hidden="true">{selected.icon}</span>
          <h3>
            {usedUp
              ? es
                ? "Todavía no has cerrado ningún hallazgo"
                : "No findings marked used up"
              : interested
                ? es
                  ? "Aún no has marcado ninguno"
                  : "Nothing marked yet"
                : archived
                  ? es
                    ? "No hay descartados aquí"
                    : "No discarded findings here"
                  : track === "projects"
                    ? es
                      ? "Todavía no hay proyectos registrados"
                      : "No projects recorded yet"
                    : es
                      ? `Todavía no hay evidencia suficiente de ${channelName}`
                      : "No verified trends yet"}
          </h3>
          <p>
            {usedUp
              ? es
                ? "Aquí aparecerán los que marques como ya aprovechados. Sus piezas se conservan y puedes reabrirlos."
                : "Used-up findings keep their pieces and can be reopened."
              : interested
                ? es
                  ? "Marca Me interesa en lo que quieras retomar."
                  : "Mark findings you want to revisit."
                : track === "formats"
                  ? es
                    ? `Aquí verás formatos y ganchos actuales de ${channelName}, con ejemplos y señales que los respalden.`
                    : `Current ${channelName} formats and hooks will appear here with supporting examples and signals.`
                  : track === "topics"
                    ? es
                      ? "Aquí irán los temas que están creciendo alrededor de los servicios de Brunova."
                      : "Growing topics related to Brunova's services belong here."
                    : es
                      ? "Los proyectos aparecerán cuando se verifiquen sus documentos y entregables."
                      : "Projects appear once their documents and deliveries are verified."}
          </p>
          {track === "topics" &&
            !interested &&
            !archived &&
            relatedFormats.length > 0 && (
              <>
                <p>
                  {es
                    ? `Sí encontramos ejemplos de cómo se presenta este problema en ${channelName}. Puedes revisarlos sin confundirlos con una tendencia.`
                    : `We found examples of how this problem is presented on ${channelName}. They do not establish a trend.`}
                </p>
                <button type="button" onClick={() => choose("formats")}>
                  {es ? "Ver formatos encontrados" : "View observed formats"}
                </button>
              </>
            )}
          {interested && (
            <button type="button" onClick={() => setInterested(false)}>
              {es ? "Ver todos" : "Show all"}
            </button>
          )}
        </section>
      )}
      {track !== "projects" && references.length > 0 && (
        <details
          className="radar__saved radar__unassigned"
          open={visible.length === 0}
        >
          <summary>
            {es
              ? `${references.length} ${references.length === 1 ? "caso" : "casos"} con fuente · tendencia sin comprobar`
              : `${references.length} sourced cases · trend unconfirmed`}
          </summary>
          <p>
            {es
              ? "Estas fuentes no acreditan una tendencia. Cuando existe una muestra comparable, puedes revisar sus resultados en el detalle; una comparación sin crecimiento también es un resultado válido."
              : "These sources do not establish a trend. Completed comparisons, including results without growth, are available in the details."}
          </p>
          <div className="radar__cards">{references.map(card)}</div>
        </details>
      )}
      {track === "topics" && unassignedTopics.length > 0 && (
        <details className="radar__saved radar__unassigned">
          <summary>
            {es
              ? `${unassignedTopics.length} ${unassignedTopics.length === 1 ? "tema sin verificar" : "temas sin verificar"} por red`
              : `${unassignedTopics.length} topics without network evidence`}
          </summary>
          <p>
            {es
              ? "Se detectaron en comunidades técnicas, pero todavía no sabemos si tienen interés en esta red. No se cuentan como resultados del canal."
              : "These were observed in technical communities, not verified on this network. They do not count as channel results."}
          </p>
          <div className="radar__cards">{unassignedTopics.map(card)}</div>
        </details>
      )}
      {more}
      <div className="radar__bottom">
        <div>{intake}</div>
        <button type="button" onClick={() => onAdapt()}>
          {es ? "Continuar a Composición" : "Continue to Composition"} →
        </button>
      </div>
      {saved.length > 0 && (
        <details className="radar__saved">
          <summary>
            {es
              ? `Observaciones anteriores por revisar · ${saved.length}`
              : `Saved reading · ${saved.length}`}
          </summary>
          <p>
            {es
              ? "Se conservan sus fuentes, pero no cumplen la validación actual por red y relevancia. No se cuentan como tendencias verificadas."
              : "Earlier references; they do not establish a current trend."}
          </p>
          <ul>
            {saved.map((item) => (
              <li key={item.id}>
                <details>
                  <summary>{item.title}</summary>
                  <p>{item.angle}</p>
                  {safeLink(item.source_url) && (
                    <a href={item.source_url} target="_blank" rel="noreferrer">
                      {es ? "Abrir fuente" : "Open source"} ↗
                    </a>
                  )}
                  {recovery(item)}
                </details>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
