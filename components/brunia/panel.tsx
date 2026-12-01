"use client"
import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { ThemeControl } from "@/components/theme/theme-control"
import type { PortalSession } from "@/lib/acquisition-api"
import "./panel.css"

type Account = {
  id: string
  email: string
  entitlement: string
  expires_at: string | null
  cooldown_until: string | null
  created_at: string
  last_seen_at: string | null
  last_sync_at: string | null
  last_sync_status: number | null
  app_version: string | null
  devices: number
  month_micro: number
  requests_day: number
}
type Event = {
  id: number
  account_id: string | null
  kind: string
  reason: string | null
  actor: string
  created_at: string
}
type Route = {
  route: string
  requests: number
  cost_micro: number
  errors: number
  latency_ms: number | null
}
type Trace = {
  id: string
  account_id: string | null
  route: string
  status: string
  cost_micro: number
  provider_calls: number
  input_tokens: number | null
  output_tokens: number | null
  duration_ms: number | null
  created_at: string
}
type Snapshot = {
  registered: number
  appleConfigured: boolean
  generatedAt: string
  policy: {
    paused: boolean
    day_micro: number
    month_micro: number
    account_day_micro: number
    account_month_micro: number
    per_minute: number
    text_month: number
    speech_month: number
    image_month: number
    credit_month: number
    credit_day: number
  }
  usage: { day: number; month: number; inflight: number; minute: number }
  accounts: Account[]
  events: Event[]
  routes: Route[]
  requests: Trace[]
}
const endpoint = "/api/brunia/v1/operations"
const money = (n: number) =>
  new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 4,
  }).format(n / 1_000_000)
const when = (s: string | null) =>
  s
    ? new Date(s).toLocaleString("es-MX", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "Sin actividad registrada"
const names: Record<string, string> = {
  budget_estimate_exceeded: "Diferencia de coste detectada",
  policy_calibration: "Presupuesto de protección actualizado",
  completed: "Completada",
  reserved: "En curso",
  failed: "Fallida",
  uncertain: "Sin confirmación",
  "/v1/agent": "Conversación",
  "/v1/plan": "Planes",
  "/v1/speak": "Voz",
  "/v1/avatar": "Retratos",
  denied: "Solicitud detenida",
  cooldown: "Espera automática",
  budget_cutoff: "Protección de presupuesto",
  provider_error: "Error del proveedor",
  admin_pause: "IA pausada",
  admin_resume: "IA reactivada",
  admin_release: "Espera levantada",
  trial_granted: "Prueba autorizada",
  apple_verified: "Suscripción verificada",
}
export function BruniaPanel({ session }: { session: PortalSession }) {
  const [data, setData] = useState<Snapshot | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [tab, setTab] = useState("general"),
    [query, setQuery] = useState(""),
    [reason, setReason] = useState("")
  const [pending, setPending] = useState<{
    action: "pause" | "release"
    paused?: boolean
    accountID?: string
  } | null>(null)
  const dialog = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!pending) return
    const previous = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    dialog.current?.querySelector("textarea")?.focus()
    const handle = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) {
        event.preventDefault()
        setPending(null)
        setReason("")
      }
      if (event.key !== "Tab") return
      const controls = dialog.current?.querySelectorAll<HTMLElement>(
        "textarea,button:not([disabled])",
      )
      const first = controls?.[0],
        last = controls?.[controls.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      }
      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }
    document.addEventListener("keydown", handle)
    return () => {
      document.removeEventListener("keydown", handle)
      document.body.style.overflow = overflow
      previous?.focus()
    }
  }, [pending, busy])
  const canManage = session.actor.capabilities.includes("MANAGE_BRUNIA")
  const load = useCallback(async () => {
    try {
      const r = await fetch(endpoint, {
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      })
      if (!r.ok)
        throw Error(
          r.status === 401
            ? "Tu sesión terminó. Vuelve al portal para iniciar sesión."
            : r.status === 403
              ? "Tu cuenta no tiene acceso a esta sección."
              : "No pudimos actualizar el panel. Los controles del servidor siguen activos.",
        )
      const d = (await r.json()) as Snapshot
      setData(d)
      setError("")
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No pudimos actualizar el panel.",
      )
    }
  }, [])
  useEffect(() => {
    const timer = setTimeout(() => void load(), 0)
    const poll = setInterval(() => {
      if (document.visibilityState === "visible") void load()
    }, 30000)
    return () => {
      clearTimeout(timer)
      clearInterval(poll)
    }
  }, [load])
  async function confirm() {
    if (!pending || reason.trim().length < 3) return
    setBusy(true)
    try {
      const r = await fetch(endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-csrf-token": session.csrfToken,
        },
        body: JSON.stringify({ ...pending, reason: reason.trim() }),
      })
      if (!r.ok)
        throw Error(
          "No se aplicó el cambio. Actualiza el panel e intenta de nuevo.",
        )
      setPending(null)
      setReason("")
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar.")
    } finally {
      setBusy(false)
    }
  }
  const accounts =
    data?.accounts.filter(
      (a) =>
        a.email.toLowerCase().includes(query.toLowerCase()) ||
        a.id.includes(query),
    ) ?? []
  return (
    <main className="brunia-ops" id="main-content" lang="es">
      <header className="brunia-ops__header">
        <div>
          <Link href="/es/portal">← Portal Brunova</Link>
          <p className="brunia-ops__eyebrow">BRUNIA · CENTRO DE OPERACIÓN</p>
          <h1>Operación de Brunia</h1>
          <p>Actividad, consumo y protecciones de la aplicación.</p>
        </div>
        <div className="brunia-ops__status">
          <ThemeControl compact locale="es" />
          <span
            className={
              data?.policy.paused
                ? "brunia-ops__badge warning"
                : "brunia-ops__badge"
            }
          >
            {!data
              ? "Conectando"
              : data.policy.paused
                ? "IA en pausa"
                : "Protecciones activas"}
          </span>
          <small>
            {data
              ? `Actualizado ${when(data.generatedAt)}`
              : "Leyendo el servidor…"}
          </small>
          <button onClick={() => void load()} disabled={busy}>
            Actualizar
          </button>
        </div>
      </header>
      {error && (
        <p className="brunia-ops__alert" role="alert">
          {error}
        </p>
      )}
      <nav aria-label="Secciones de Brunia" className="brunia-ops__tabs">
        {(
          [
            ["general", "Panorama general"],
            ["consumption", "Consumo de IA"],
            ["users", "Usuarios"],
            ["events", "Alertas y trazabilidad"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            aria-current={tab === id ? "page" : undefined}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </nav>
      {!data ? (
        <p role="status">Cargando operación de Brunia…</p>
      ) : (
        <>
          {data.usage.day >= data.policy.day_micro * 0.8 && (
            <p className="brunia-ops__alert">
              El consumo reservado de hoy alcanzó el 80% del presupuesto. El
              corte automático impedirá nuevas solicitudes que lo excedan.
            </p>
          )}
          {tab === "general" && (
            <>
              <section
                className="brunia-ops__metrics"
                aria-label="Indicadores principales"
              >
                <Metric
                  label="Usuarios registrados"
                  value={String(data.registered)}
                  detail="Cuentas de la aplicación"
                />
                <Metric
                  label="Gasto protegido de hoy"
                  value={money(data.usage.day)}
                  detail={`de ${money(data.policy.day_micro)} diarios`}
                />
                <Metric
                  label="Gasto protegido del mes"
                  value={money(data.usage.month)}
                  detail={`de ${money(data.policy.month_micro)} mensuales`}
                />
                <Metric
                  label="Solicitudes en curso"
                  value={String(data.usage.inflight)}
                  detail={`${data.usage.minute} solicitudes en el último minuto`}
                />
              </section>
              <section className="brunia-ops__card">
                <h2>Protección antes de cada solicitud</h2>
                <p>
                  El servidor comprueba acceso, presupuesto y concurrencia antes
                  de llamar a la IA. Las esperas y el corte de emergencia dejan
                  disponibles los cuidados, recordatorios, historial y
                  sincronización.
                </p>
                <div className="brunia-ops__limits">
                  <span>
                    <strong>{data.policy.per_minute}</strong> solicitudes /
                    minuto por cuenta
                  </span>
                  <span>
                    <strong>1</strong> solicitud simultánea por cuenta
                  </span>
                  <span>
                    <strong>60 s → 5 min → 30 min</strong> espera progresiva por
                    ráfagas repetidas
                  </span>
                </div>
                {canManage && (
                  <button
                    className="brunia-ops__danger"
                    onClick={() =>
                      setPending({
                        action: "pause",
                        paused: !data.policy.paused,
                      })
                    }
                  >
                    {data.policy.paused
                      ? "Reactivar IA"
                      : "Pausar nuevas solicitudes de IA"}
                  </button>
                )}
              </section>
              <section className="brunia-ops__card">
                <h2>Preparación de suscripciones</h2>
                <p>
                  {data.appleConfigured
                    ? "Conexión de Apple configurada. La verificación real se consulta en el servidor."
                    : "Las credenciales de App Store aún no están configuradas. No se autorizan compras por una bandera del dispositivo. Los accesos de prueba se conceden de forma explícita en el servidor."}
                </p>
              </section>
            </>
          )}
          {tab === "consumption" && (
            <>
              <section className="brunia-ops__card">
                <h2>Consumo estimado, no factura</h2>
                <p>
                  Importes en USD. Cada llamada reserva una cantidad
                  conservadora y la ajusta con los tokens o caracteres medidos.
                  Las llamadas sin medición fiable y los fallos inciertos
                  conservan su reserva. No son cargos al usuario ni sustituyen
                  la factura de Google. Los reintentos con resultado guardado no
                  vuelven a llamar al proveedor.
                </p>
                <Meter
                  label="Hoy"
                  used={data.usage.day}
                  limit={data.policy.day_micro}
                />
                <Meter
                  label="Este mes"
                  used={data.usage.month}
                  limit={data.policy.month_micro}
                />
              </section>
              <section className="brunia-ops__card">
                <h2>Por función · últimas 24 horas</h2>
                <div className="brunia-ops__scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Función</th>
                        <th>Solicitudes</th>
                        <th>Gasto estimado</th>
                        <th>Errores / inciertas</th>
                        <th>Tiempo medio</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.routes.map((r) => (
                        <tr key={r.route}>
                          <td>{names[r.route] ?? r.route}</td>
                          <td>{r.requests}</td>
                          <td>{money(r.cost_micro)}</td>
                          <td>{r.errors}</td>
                          <td>
                            {r.latency_ms === null
                              ? "—"
                              : `${(r.latency_ms / 1000).toFixed(1)} s`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {data.routes.length === 0 && (
                  <p>
                    Aún no hay consumo registrado. Las métricas comienzan con
                    esta implementación.
                  </p>
                )}
              </section>
              <section className="brunia-ops__card">
                <h2>Cupo mensual por cuenta · prueba actual</h2>
                <p>
                  {data.policy.credit_month} créditos al mes, máximo{" "}
                  {data.policy.credit_day} por día. Conversación o plan: 3 ·
                  audio: 4. La voz combina conversación y audio.
                  Los fallos no descuentan créditos, aunque pueden generar gasto
                  del proveedor. La generación de avatares está retirada. El presupuesto de
                  protección por cuenta es{" "}
                  {money(data.policy.account_day_micro)} USD diarios y{" "}
                  {money(data.policy.account_month_micro)} USD mensuales. El uso
                  combinado puede alcanzar esa protección antes del cupo por
                  función.
                </p>
                <p>
                  Los cupos se renuevan al inicio del mes UTC. La oferta de pago
                  debe publicar sus límites antes de habilitar compras.
                </p>
              </section>
            </>
          )}
          {tab === "users" && (
            <section className="brunia-ops__card">
              <h2>Usuarios de la aplicación</h2>
              <p>
                Hasta 100 cuentas, ordenadas por consumo mensual. Se distingue
                el uso de IA de la última sincronización con el servidor.
              </p>
              <label className="brunia-ops__search">
                Buscar por correo o identificador
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar cuenta"
                  type="search"
                />
              </label>
              <div className="brunia-ops__scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Cuenta</th>
                      <th>Acceso</th>
                      <th>Última actividad</th>
                      <th>App / dispositivos</th>
                      <th>Mes · USD</th>
                      <th>Protección</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accounts.map((a) => (
                      <tr key={a.id}>
                        <td>
                          <strong>{a.email}</strong>
                          <small>{a.id}</small>
                        </td>
                        <td>
                          {a.entitlement === "trial"
                            ? "Prueba"
                            : a.entitlement === "apple"
                              ? "Apple"
                              : "Gratis"}
                          <small>
                            {a.expires_at
                              ? `Hasta ${when(a.expires_at)}`
                              : "Sin suscripción"}
                          </small>
                        </td>
                        <td>
                          IA: {when(a.last_seen_at)}
                          <small>
                            Sincronización: {when(a.last_sync_at)}
                            {a.last_sync_status
                              ? ` · HTTP ${a.last_sync_status}`
                              : ""}
                          </small>
                        </td>
                        <td>
                          {a.app_version || "Versión no reportada"}
                          <small>{a.devices} dispositivos</small>
                        </td>
                        <td>
                          {money(a.month_micro)}
                          <small>{a.requests_day} solicitudes hoy</small>
                        </td>
                        <td>
                          {a.cooldown_until &&
                          new Date(a.cooldown_until) > new Date() ? (
                            <>
                              <span>
                                En espera hasta {when(a.cooldown_until)}
                              </span>
                              {canManage && (
                                <button
                                  onClick={() =>
                                    setPending({
                                      action: "release",
                                      accountID: a.id,
                                    })
                                  }
                                >
                                  Levantar espera
                                </button>
                              )}
                            </>
                          ) : (
                            "Sin espera activa"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {accounts.length === 0 && <p>No hay cuentas que coincidan.</p>}
            </section>
          )}
          {tab === "events" && (
            <section className="brunia-ops__card">
              <h2>Alertas y decisiones del sistema</h2>
              <p>
                Conservamos 90 días de métricas y eventos. Los resultados para
                evitar duplicados están cifrados y se eliminan después de 24
                horas. Aquí no se muestran conversaciones, documentos ni audio.
              </p>
              <ol className="brunia-ops__events">
                {data.events.map((e) => (
                  <li key={e.id}>
                    <span className="brunia-ops__event-dot" />
                    <div>
                      <strong>{names[e.kind] ?? e.kind}</strong>
                      <p>{e.reason || "Sin detalle adicional"}</p>
                      <small>
                        {when(e.created_at)} ·{" "}
                        {e.actor === "system" ? "Automático" : e.actor}
                        {e.account_id ? ` · ${e.account_id}` : ""}
                      </small>
                    </div>
                  </li>
                ))}
              </ol>
              {data.events.length === 0 && <p>No hay alertas registradas.</p>}
              <h2>Últimas solicitudes de IA</h2>
              <p>
                Identificadores y métricas técnicas, sin contenido personal. Las
                cuentas eliminadas se muestran desvinculadas.
              </p>
              <div className="brunia-ops__scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Solicitud</th>
                      <th>Función</th>
                      <th>Resultado</th>
                      <th>Proveedor</th>
                      <th>Entrada / salida</th>
                      <th>Estimado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.requests ?? []).map((r) => (
                      <tr key={r.id}>
                        <td>
                          <strong>{when(r.created_at)}</strong>
                          <small>{r.id}</small>
                          <small>{r.account_id ?? "Cuenta desvinculada"}</small>
                        </td>
                        <td>{names[r.route] ?? r.route}</td>
                        <td>
                          {names[r.status] ?? r.status}
                          <small>
                            {r.duration_ms === null
                              ? ""
                              : `${(r.duration_ms / 1000).toFixed(1)} s`}
                          </small>
                        </td>
                        <td>{r.provider_calls} llamadas</td>
                        <td>
                          {r.input_tokens === null ? "—" : r.input_tokens} /{" "}
                          {r.output_tokens === null ? "—" : r.output_tokens}{" "}
                          tokens
                        </td>
                        <td>{money(r.cost_micro)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!data.requests?.length && (
                <p>Aún no hay solicitudes registradas.</p>
              )}
            </section>
          )}
        </>
      )}
      {pending && (
        <div className="brunia-ops__modal-backdrop">
          <section
            ref={dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="operation-title"
            className="brunia-ops__modal"
          >
            <h2 id="operation-title">
              {pending.action === "release"
                ? "Levantar espera de la cuenta"
                : pending.paused
                  ? "Pausar la IA de Brunia"
                  : "Reactivar la IA de Brunia"}
            </h2>
            <p>
              La decisión quedará registrada con tu identidad. Los cuidados y
              datos siguen disponibles.
            </p>
            <label>
              Motivo
              <textarea
                autoFocus
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                minLength={3}
                maxLength={300}
              />
            </label>
            <div className="brunia-ops__actions">
              <button
                disabled={busy}
                onClick={() => {
                  setPending(null)
                  setReason("")
                }}
              >
                Cancelar
              </button>
              <button
                disabled={busy || reason.trim().length < 3}
                onClick={() => void confirm()}
              >
                {busy ? "Aplicando…" : "Confirmar cambio"}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  )
}
function Metric({
  label,
  value,
  detail,
}: {
  label: string
  value: string
  detail: string
}) {
  return (
    <article className="brunia-ops__metric">
      <p>{label}</p>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  )
}
function Meter({
  label,
  used,
  limit,
}: {
  label: string
  used: number
  limit: number
}) {
  return (
    <div className="brunia-ops__meter">
      <div>
        <strong>{label}</strong>
        <span>
          {money(used)} / {money(limit)}
        </span>
      </div>
      <progress aria-label={label} value={Math.min(used, limit)} max={limit} />
    </div>
  )
}
