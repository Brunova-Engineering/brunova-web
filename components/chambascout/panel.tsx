"use client"
import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { sessionSchema, type PortalSession } from "@/lib/acquisition-api"
import { EngineHeaderControl } from "@/components/layout/engine-header-control"
import "@/components/brunia/panel.css"
import "./panel.css"

type Count = { status: string; count: number }
type Run = {
  id: string
  status: string
  requestedAt?: string
  startedAt?: string
  finishedAt?: string
  expiresAt?: string
  reason?: string
}
type Snapshot = {
  schemaVersion: 1
  generatedAt: string
  policy: {
    version: number
    scheduleEnabled: boolean
    hour: number
    minute: number
    timeZone: string
  }
  activity: {
    phase: string
    active: number
    tasks?: string[]
    queued: number
    browserConnected: boolean
    paused: boolean
    stopped: boolean
    manual: Run | null
    nextRunAt: string | null
  }
  overview: {
    accounts: number
    jobs: number
    confirmedApplications: number
    pendingQuestions: number
  }
  pipeline: { jobs: Count[]; work: Count[] }
  usage: {
    research: Count[]
    accountingAvailable: boolean
    costUsd: number | null
  }
  users: {
    id: string
    email: string
    createdAt: string
    completedAt: string | null
  }[]
  runs: Run[]
  cycles: Run[]
  events: { id: string; action: string; actor: string; createdAt: string }[]
}
const endpoint = "/api/chambascout/v1/operations"
const names: Record<string, string> = {
  IDLE: "En espera",
  EXTERNAL_BOUNDARY: "Requieren acceso o revisión",
  PREPARING: "Preparando ejecución",
  RUNNING: "Trabajando",
  PAUSING: "Terminando para pausar",
  PAUSED: "En pausa",
  STOPPED: "Detenido",
  CANCELLING: "Terminando para cancelar",
  WAITING_APPROVAL: "Esperando aceptación en la HP",
  OFFLINE: "HP desconectada",
  QUEUED: "En cola",
  WORKING: "En curso",
  COMPLETE: "Completada",
  COMPLETED: "Completada",
  SUCCESS: "Completada",
  PARTIAL: "Con pendientes",
  DECLINED: "No autorizada",
  CANCELLED: "Cancelada",
  EXPIRED: "Ventana terminada",
  FAILED: "Requiere revisión",
  BLOCKED: "Necesita un dato o revisión",
  WAITING: "En espera",
  SCHEDULED: "Programada",
  PENDING: "Pendiente",
  APPLIED: "Enviadas",
  DISCARDED: "Descartadas",
  CLOSED: "Cerradas",
  REJECTED: "Rechazadas",
  ELIGIBLE: "Con encaje",
  SHORTLISTED: "Seleccionadas",
  DISCOVERED: "Descubiertas",
  NEW: "Nuevas",
  ENRICHED: "Enriquecidas",
  TOP_COMPLETE: "Top terminado",
  BUSINESS_CLOSE: "Cierre diario",
  MANUAL_RUN: "Ejecución manual",
  manual: "Solicitar ejecución",
  schedule: "Cambiar horario",
  pause: "Pausar",
  resume: "Reanudar",
  cancel: "Cancelar",
}
const label = (s: string) => names[s] ?? "Otra etapa"
const jobLabel = (status: string) =>
  (
    ({
      DISCOVERED: "Por revisar",
      CLOSED: "Cerradas por la empresa",
      EXPIRED: "No vigentes",
      REJECTED: "Descartadas por encaje",
      IDENTITY_CONFLICT: "Identidad por verificar",
      APPLIED: "Enviadas",
    }) as Record<string, string>
  )[status] ?? label(status)
const when = (s?: string | null) =>
  s
    ? new Date(s).toLocaleString("es-MX", {
        timeZone: "America/Mexico_City",
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "Sin registro"
const number = (n: number) => new Intl.NumberFormat("es-MX").format(n)
function Metric({
  title,
  value,
  note,
}: {
  title: string
  value: string
  note: string
}) {
  return (
    <article className="brunia-ops__metric">
      <p>{title}</p>
      <strong>{value}</strong>
      <small>{note}</small>
    </article>
  )
}
export function ChambaScoutPanel({ session }: { session: PortalSession }) {
  const [data, setData] = useState<Snapshot | null>(null),
    [error, setError] = useState(""),
    [readError, setReadError] = useState(""),
    [csrf, setCsrf] = useState(""),
    [notice, setNotice] = useState(""),
    [tab, setTab] = useState("overview"),
    [busy, setBusy] = useState<string | null>(null),
    [refreshing, setRefreshing] = useState(false),
    [time, setTime] = useState("")
  const lock = useRef(false),
    serial = useRef(0)
  const canManage = session.actor.capabilities.includes("MANAGE_CHAMBASCOUT")
  useEffect(() => {
    let active = true
    fetch("/api/acquisition/v1/auth/session", {
      credentials: "include",
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    })
      .then(async (response) => {
        const parsed = sessionSchema.safeParse(
          response.ok ? await response.json() : null,
        )
        if (!parsed.success || !parsed.data.csrfToken)
          throw Error(
            "Tu sesión necesita renovarse. Vuelve al portal para entrar.",
          )
        if (active) setCsrf(parsed.data.csrfToken)
      })
      .catch((e) => {
        if (active)
          setError(
            e instanceof Error ? e.message : "No pudimos verificar tu sesión.",
          )
      })
    return () => {
      active = false
    }
  }, [])
  const load = useCallback(async () => {
    const seq = ++serial.current
    try {
      const response = await fetch(endpoint, {
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      })
      if (!response.ok)
        throw Error(
          response.status === 401
            ? "Tu sesión terminó. Vuelve al portal para entrar."
            : "No pudimos actualizar. Conservamos la última información disponible.",
        )
      const next = (await response.json()) as Snapshot
      if (next.schemaVersion !== 1 || !next.policy || !next.activity)
        throw Error("La respuesta no pudo verificarse.")
      if (seq === serial.current && !lock.current) {
        setData(next)
        setReadError("")
      }
    } catch (e) {
      setReadError(e instanceof Error ? e.message : "No pudimos actualizar.")
    }
  }, [])
  useEffect(() => {
    let stream: EventSource | null = null,
      timer: ReturnType<typeof setTimeout> | undefined
    const connect = () => {
      stream?.close()
      if (document.visibilityState === "hidden") return
      void load()
      stream = new EventSource("/api/chambascout/v1/events")
      stream.addEventListener("changed", () => {
        clearTimeout(timer)
        timer = setTimeout(() => {
          if (!lock.current) void load()
        }, 350)
      })
    }
    connect()
    document.addEventListener("visibilitychange", connect)
    return () => {
      clearTimeout(timer)
      stream?.close()
      document.removeEventListener("visibilitychange", connect)
    }
  }, [load])
  async function command(action: string, extra: Record<string, unknown> = {}) {
    if (!data || !csrf || lock.current || !canManage) return
    lock.current = true
    serial.current++
    setBusy(action)
    setError("")
    setNotice("")
    const previous = data
    if (action === "schedule")
      setData({
        ...previous,
        policy: {
          ...previous.policy,
          scheduleEnabled: extra.enabled as boolean,
          hour: extra.hour as number,
          minute: extra.minute as number,
        },
      })
    if (action === "pause")
      setData({
        ...previous,
        activity: { ...previous.activity, phase: "PAUSING" },
      })
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "include",
        headers: {
          "content-type": "application/json",
          "x-csrf-token": csrf,
        },
        body: JSON.stringify({
          action,
          commandId: crypto.randomUUID(),
          expectedVersion: previous.policy.version,
          ...extra,
        }),
        signal: AbortSignal.timeout(15000),
      })
      if (!response.ok) {
        const result = await response.json().catch(() => ({}))
        throw Error(
          response.status === 409
            ? "El estado cambió en otra sesión. Lo actualizamos; vuelve a elegir."
            : result.error === "MANUAL_RUN_ALREADY_ACTIVE"
              ? "Ya existe una ejecución manual pendiente."
              : "No pudimos confirmar el cambio. Revisa el estado actualizado antes de repetirlo.",
        )
      }
      const result = (await response.json()) as {
        snapshot: Snapshot
        controlDelivery?: string
      }
      setData(result.snapshot)
      setNotice(
        result.controlDelivery
          ? "Orden guardada. La HP debe reconectarse para recibir el control."
          : action === "manual"
            ? "Solicitud guardada. Si hay trabajo, verás el aviso de aceptación en la HP."
            : action === "pause"
              ? "Pausa solicitada. La tarea actual llegará a un punto seguro."
              : action === "cancel"
                ? "Cancelación solicitada. Se conservan las decisiones y la evidencia."
                : "Cambio guardado.",
      )
    } catch (e) {
      setData(previous)
      setError(
        e instanceof Error ? e.message : "No pudimos confirmar el cambio.",
      )
      lock.current = false
      await load()
    } finally {
      lock.current = false
      setBusy(null)
    }
  }
  const activity = data?.activity,
    policy = data?.policy
  const hasManual =
    !!activity?.manual &&
    ["QUEUED", "WAITING_APPROVAL", "RUNNING"].includes(activity.manual.status)
  const scheduleTime = policy
    ? `${String(policy.hour).padStart(2, "0")}:${String(policy.minute).padStart(2, "0")}`
    : "16:30"
  const schedule = (
    <div className="chamba-ops__schedule">
      <div>
        <strong>Cierre diario · {scheduleTime}</strong>
        <small>Lunes a viernes · hora de México</small>
      </div>
      <button
        type="button"
        className="chamba-ops__switch"
        role="switch"
        aria-label="Cierre diario"
        aria-checked={policy?.scheduleEnabled ?? false}
        disabled={!policy || !!busy || !canManage || !csrf}
        onClick={() =>
          void command("schedule", {
            enabled: !policy?.scheduleEnabled,
            hour: policy?.hour,
            minute: policy?.minute,
          })
        }
      >
        <span />
      </button>
    </div>
  )
  const controls = (
    <div className="chamba-ops__controls">
      <strong>Ventana de hasta 2 horas</strong>
      <p>
        Revisa vacantes y procesa tus decisiones liberadas. Sólo envía
        candidaturas y correos ya autorizados.
      </p>
      <button
        type="button"
        disabled={
          !data ||
          !!busy ||
          !canManage ||
          hasManual ||
          !!activity?.paused ||
          !!activity?.stopped
        }
        onClick={() => void command("manual")}
      >
        {busy === "manual"
          ? "Guardando solicitud…"
          : hasManual
            ? "Ejecución manual solicitada"
            : "Solicitar ejecución manual · 2 horas"}
      </button>
      {hasManual && (
        <small>
          {label(activity!.manual!.status)} · hasta{" "}
          {when(activity!.manual!.expiresAt)}
        </small>
      )}
      <div className="chamba-ops__actions">
        <button
          disabled={!data || !!busy || !canManage || !csrf}
          onClick={() =>
            void command(
              activity?.paused || activity?.stopped ? "resume" : "pause",
            )
          }
        >
          {activity?.paused || activity?.stopped ? "Reanudar" : "Pausar"}
        </button>
        <button
          disabled={
            !data ||
            !!busy ||
            !canManage ||
            (!hasManual && !activity?.active && !activity?.queued)
          }
          onClick={() => void command("cancel")}
        >
          Cancelar ejecución
        </button>
      </div>
    </div>
  )
  return (
    <main
      className="brunia-ops chamba-ops"
      id="main-content"
      tabIndex={-1}
      lang="es"
    >
      <EngineHeaderControl
        label="Actividad de ChambaScout"
        status={
          activity
            ? ({
                WAITING_APPROVAL: "Por autorizar",
                PAUSING: "Pausando",
                CANCELLING: "Cancelando",
              }[activity.phase] ?? label(activity.phase))
            : "Comprobando"
        }
        active={activity?.phase === "RUNNING"}
      >
        {schedule}
        {controls}
        <small className="chamba-ops__help">
          Terminar el top también activa el coordinador. La HP pide aceptación
          antes de usar el navegador.
        </small>
      </EngineHeaderControl>
      <header className="brunia-ops__header">
        <div>
          <Link href="/es/portal">← Portal Brunova</Link>
          <p className="brunia-ops__eyebrow">CHAMBASCOUT · CENTRO DE CONTROL</p>
          <div className="brunia-ops__product-title">
            <span className="chamba-ops__product-mark" aria-hidden="true"><span /><span /><span /></span>
            <h1>Operación de ChambaScout</h1>
          </div>
          <p>Del descubrimiento a la respuesta, con visibilidad y control.</p>
          <a
            className="chamba-ops__product-link"
            href="https://chambascout.brunova.mx"
            target="_blank"
            rel="noreferrer"
          >
            Abrir ChambaScout ↗
          </a>
        </div>
        <div className="brunia-ops__status">
          <span
            className={`brunia-ops__badge${activity?.phase === "OFFLINE" ? " warning" : ""}`}
          >
            {activity ? label(activity.phase) : "Cargando estado"}
          </span>
          <small>
            {data
              ? `Actualizado ${when(data.generatedAt)}`
              : "Conectando con el producto…"}
          </small>
          <button
            disabled={refreshing}
            onClick={async () => {
              setRefreshing(true)
              await load()
              setRefreshing(false)
            }}
          >
            {refreshing ? "Actualizando…" : "Actualizar"}
          </button>
        </div>
      </header>
      {(error || readError) && (
        <p className="brunia-ops__alert" role="alert">
          {error || readError}
        </p>
      )}
      {notice && (
        <p className="chamba-ops__notice" role="status">
          {notice}
        </p>
      )}
      <nav className="brunia-ops__tabs" aria-label="Centro de control">
        {(
          [
            ["overview", "Panorama general"],
            ["runs", "Corridas y horarios"],
            ["users", "Usuarios"],
            ["usage", "Consumo y trazabilidad"],
          ] as const
        ).map(([key, name]) => (
          <button
            key={key}
            aria-current={tab === key ? "page" : undefined}
            onClick={() => setTab(key)}
          >
            {name}
          </button>
        ))}
      </nav>
      {!data ? (
        <section className="brunia-ops__card" aria-busy="true">
          <h2>Reuniendo el estado del producto…</h2>
          <p>Las corridas siguen su curso mientras abrimos este panel.</p>
        </section>
      ) : (
        <>
          {tab === "overview" && (
            <>
              <div className="brunia-ops__metrics">
                <Metric
                  title="Usuarios registrados"
                  value={number(data.overview.accounts)}
                  note="Espacios de trabajo del producto"
                />
                <Metric
                  title="Vacantes registradas"
                  value={number(data.overview.jobs)}
                  note="Inventario e historial conservados"
                />
                <Metric
                  title="Envíos confirmados"
                  value={number(data.overview.confirmedApplications)}
                  note="Con registro de aplicación recibida"
                />
                <Metric
                  title="Datos por completar"
                  value={number(data.overview.pendingQuestions)}
                  note="Preguntas que requieren al solicitante"
                />
              </div>
              <div className="chamba-ops__grid">
                <section className="brunia-ops__card">
                  <h2>Actividad real</h2>
                  <dl className="chamba-ops__facts">
                    <div>
                      <dt>Navegador de trabajo</dt>
                      <dd>
                        {activity?.browserConnected
                          ? "HP conectada"
                          : "HP desconectada"}
                      </dd>
                    </div>
                    <div>
                      <dt>Tareas en curso</dt>
                      <dd>{activity?.active}</dd>
                    </div>
                    <div>
                      <dt>Tareas en cola</dt>
                      <dd>{activity?.queued}</dd>
                    </div>
                    <div>
                      <dt>Próximo cierre</dt>
                      <dd>{when(activity?.nextRunAt)}</dd>
                    </div>
                  </dl>
                  <div>
                    {activity?.tasks?.map((task, index) => (
                      <p key={index}>{task}</p>
                    ))}
                  </div>
                  <p>
                    Un solo coordinador. Se activa al terminar el top o en el
                    cierre diario; no despierta workers sin trabajo.
                  </p>
                </section>
                <section className="brunia-ops__card">
                  <h2>Protecciones de las candidaturas</h2>
                  <ul>
                    <li>Autorización de la candidatura antes de enviarla.</li>
                    <li>Aceptación en la HP antes de usar el navegador.</li>
                    <li>Pausa y cancelación al llegar a un punto seguro.</li>
                    <li>Evidencia conservada antes de marcar un envío.</li>
                    <li>Los datos que faltan se preguntan en Pendientes.</li>
                  </ul>
                </section>
              </div>
              <section className="brunia-ops__card">
                <h2>Inventario por etapa</h2>
                <div className="chamba-ops__stage-grid">
                  {data.pipeline.jobs.map((row) => (
                    <div key={row.status}>
                      <span>{jobLabel(row.status)}</span>
                      <strong>{number(row.count)}</strong>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}
          {tab === "runs" && (
            <>
              <div className="chamba-ops__grid">
                <section className="brunia-ops__card">
                  <h2>Cuándo trabaja</h2>
                  {schedule}
                  <p>
                    Apagar el cierre diario no cambia tus preferencias ni
                    detiene el disparo al terminar el top.
                  </p>
                  <label className="chamba-ops__time">
                    Hora del cierre
                    <input
                      type="time"
                      aria-label="Hora del cierre"
                      value={time || scheduleTime}
                      onChange={(e) => setTime(e.target.value)}
                      disabled={!canManage || !!busy}
                    />
                    <button
                      disabled={!time || !!busy || !canManage || !csrf}
                      onClick={() => {
                        const [hour, minute] = time.split(":").map(Number)
                        void command("schedule", {
                          enabled: policy?.scheduleEnabled,
                          hour,
                          minute,
                        })
                      }}
                    >
                      Guardar hora
                    </button>
                  </label>
                  <small>Próximo cierre: {when(activity?.nextRunAt)}</small>
                </section>
                <section className="brunia-ops__card">
                  <h2>Ejecución manual</h2>
                  {controls}
                </section>
              </div>
              <section className="brunia-ops__card">
                <h2>Corridas manuales</h2>
                <RunList rows={data.runs} />
              </section>
              <section className="brunia-ops__card">
                <h2>Ciclos del coordinador</h2>
                <RunList rows={data.cycles} />
              </section>
            </>
          )}
          {tab === "users" && (
            <section className="brunia-ops__card">
              <h2>Usuarios del producto</h2>
              <p>
                Identidad y estado del onboarding. Este centro no muestra el
                contenido del resumé ni del correo.
              </p>
              {data.users.length ? (
                data.users.map((user) => (
                  <article className="chamba-ops__row" key={user.id}>
                    <div>
                      <strong>{user.email}</strong>
                      <small>Registro: {when(user.createdAt)}</small>
                    </div>
                    <span className="chamba-ops__tag">
                      {user.completedAt
                        ? "Perfil preparado"
                        : "Onboarding pendiente"}
                    </span>
                  </article>
                ))
              ) : (
                <p>Aún no hay usuarios registrados.</p>
              )}
            </section>
          )}
          {tab === "usage" && (
            <>
              <div className="chamba-ops__grid">
                <section className="brunia-ops__card">
                  <h2>Análisis asistidos por IA</h2>
                  <div className="chamba-ops__stage-grid">
                    {data.usage.research.map((row) => (
                      <div key={row.status}>
                        <span>{label(row.status)}</span>
                        <strong>{row.count}</strong>
                      </div>
                    ))}
                  </div>
                  <p>
                    Solicitudes de análisis registradas por ChambaScout,
                    separadas de las tareas de envío.
                  </p>
                </section>
                <section className="brunia-ops__card">
                  <h2>Coste y tokens</h2>
                  <strong className="chamba-ops__unmeasured">
                    Aún sin medición consolidada
                  </strong>
                  <p>
                    Los registros actuales no incluyen una contabilidad completa
                    de coste y tokens. No se presentan como gasto cero ni como
                    un presupuesto protegido.
                  </p>
                </section>
              </div>
              <section className="brunia-ops__card">
                <h2>Cambios de operación</h2>
                {data.events.length ? (
                  data.events.map((event) => (
                    <article className="chamba-ops__row" key={event.id}>
                      <div>
                        <strong>{label(event.action)}</strong>
                        <small>{when(event.createdAt)}</small>
                      </div>
                      <span className="chamba-ops__tag">
                        Operador autorizado
                      </span>
                    </article>
                  ))
                ) : (
                  <p>Los cambios que hagas en este centro aparecerán aquí.</p>
                )}
              </section>
            </>
          )}
        </>
      )}
    </main>
  )
}
function RunList({ rows }: { rows: Run[] }) {
  return rows.length ? (
    <div>
      {rows.map((row) => (
        <article className="chamba-ops__row" key={row.id}>
          <div>
            <strong>
              {row.reason ? label(row.reason) : "Ejecución manual"}
            </strong>
            <small>
              {when(row.startedAt || row.requestedAt)}
              {row.finishedAt ? ` · Finalizó ${when(row.finishedAt)}` : ""}
            </small>
          </div>
          <span className="chamba-ops__tag">{label(row.status)}</span>
        </article>
      ))}
    </div>
  ) : (
    <p>No hay corridas registradas todavía.</p>
  )
}
