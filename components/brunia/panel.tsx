"use client"
import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { ThemeControl } from "@/components/theme/theme-control"
import type { PortalSession } from "@/lib/acquisition-api"
import "./panel.css"

type Account = {
  id: string
  email: string
  suspended_at?: string | null
  suspension_reason?: string | null
  entitlement: string
  expires_at: string | null
  cooldown_until: string | null
  created_at: string
  last_seen_at: string | null
  last_sync_at: string | null
  last_sync_status: number | null
  app_version: string | null
  devices: number
  sessions?: number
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
  email?: string | null
  details?: Record<string, { before: number; after: number }> | null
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
    version: number
    account_concurrency: number
    global_concurrency: number
    cooldown_first: number
    cooldown_second: number
    cooldown_third: number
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
  admin_policy: "Protecciones actualizadas",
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
  admin_suspend: "Acceso Plus suspendido",
  admin_restore: "Suspensión de Plus retirada",
  plus_suspended: "Plus suspendido por políticas de uso",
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
    action: "pause" | "release" | "policy" | "suspend" | "restore"
    expectedVersion?: number
    paused?: boolean
    accountID?: string
  } | null>(null)
  const [policyDraft, setPolicyDraft] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState("")
  const dialog = useRef<HTMLElement>(null)
  const dialogTrigger = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    if (!pending) return
    const previous =
      dialogTrigger.current ?? (document.activeElement as HTMLElement | null)
    const overflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    // Opening a long form must not scroll its title away or open the mobile keyboard.
    dialog.current
      ?.querySelector<HTMLElement>(".brunia-ops__close")
      ?.focus({ preventScroll: true })
    const viewport = window.visualViewport
    const backdrop = dialog.current?.parentElement
    const fitViewport = () => {
      backdrop?.style.setProperty(
        "--brunia-dialog-height",
        `${viewport?.height ?? window.innerHeight}px`,
      )
      backdrop?.style.setProperty(
        "--brunia-dialog-top",
        `${viewport?.offsetTop ?? 0}px`,
      )
    }
    fitViewport()
    viewport?.addEventListener("resize", fitViewport)
    viewport?.addEventListener("scroll", fitViewport)
    window.addEventListener("resize", fitViewport)
    return () => {
      viewport?.removeEventListener("resize", fitViewport)
      viewport?.removeEventListener("scroll", fitViewport)
      window.removeEventListener("resize", fitViewport)
      document.body.style.overflow = overflow
      previous?.focus({ preventScroll: true })
    }
  }, [pending])
  useEffect(() => {
    if (!pending) return
    const handle = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) {
        event.preventDefault()
        setPending(null)
        setReason("")
      }
      if (event.key !== "Tab") return
      const controls = dialog.current?.querySelectorAll<HTMLElement>(
        "input,textarea,button:not([disabled])",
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
        body: JSON.stringify({
          ...pending,
          reason: reason.trim(),
          ...(pending.action === "policy" ? { values: policyValues } : {}),
        }),
      })
      if (!r.ok)
        throw Error(
          r.status === 409
            ? "Otra persona cambió las protecciones. Cierra este formulario, actualiza el panel y revisa los valores nuevos."
            : "No se aplicó el cambio. Revisa los límites e intenta de nuevo.",
        )
      setNotice(
        "Cambio guardado. Se aplica en el servidor a las nuevas solicitudes.",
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
  const policyValues = Object.fromEntries(
    policyFields
      .map((f) => [
        f.key,
        Number(policyDraft[f.key]) * (f.money ? 1_000_000 : 1),
      ])
      .map(([k, v]) => [k, Math.round(Number(v))]),
  )
  const validPolicy =
    policyFields.every(
      (f) =>
        policyDraft[f.key]?.trim() &&
        Number.isFinite(Number(policyDraft[f.key])) &&
        Number(policyDraft[f.key]) >= f.min &&
        Number(policyDraft[f.key]) <= f.max &&
        (f.money || Number.isInteger(Number(policyDraft[f.key]))),
    ) &&
    policyValues.day_micro <= policyValues.month_micro &&
    policyValues.account_day_micro <= policyValues.account_month_micro &&
    policyValues.credit_day <= policyValues.credit_month &&
    policyValues.account_concurrency <= policyValues.global_concurrency &&
    policyValues.cooldown_first <= policyValues.cooldown_second &&
    policyValues.cooldown_second <= policyValues.cooldown_third
  function editPolicy(trigger: HTMLButtonElement) {
    dialogTrigger.current = trigger
    if (!data) return
    setPolicyDraft(
      Object.fromEntries(
        policyFields.map((f) => [
          f.key,
          String(
            Number(data.policy[f.key as keyof Snapshot["policy"]]) /
              (f.money ? 1_000_000 : 1),
          ),
        ]),
      ),
    )
    setReason("")
    setPending({ action: "policy", expectedVersion: data.policy.version })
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
          <button
            onClick={(event) => editPolicy(event.currentTarget)}
            disabled={!data || !canManage}
            aria-label="Configurar protecciones"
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
          </button>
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
      {notice && (
        <p role="status" className="brunia-ops__notice">
          {notice}
        </p>
      )}
      {error && !pending && (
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
                    <strong>{data.policy.account_concurrency}</strong>{" "}
                    {data.policy.account_concurrency === 1
                      ? "solicitud simultánea por cuenta"
                      : "solicitudes simultáneas por cuenta"}
                    <small>
                      Hasta {data.policy.global_concurrency} globales
                    </small>
                  </span>
                  <span>
                    <strong>
                      {data.policy.cooldown_first} s →{" "}
                      {data.policy.cooldown_second} s →{" "}
                      {data.policy.cooldown_third} s
                    </strong>{" "}
                    espera progresiva por ráfagas repetidas
                  </span>
                </div>
                {canManage && (
                  <button
                    className="brunia-ops__danger"
                    onClick={(event) => {
                      dialogTrigger.current = event.currentTarget
                      setPending({
                        action: "pause",
                        paused: !data.policy.paused,
                      })
                    }}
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
                <div
                  className="brunia-ops__scroll"
                  role="region"
                  aria-label="Consumo por función"
                  tabIndex={0}
                >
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
                  audio: 4. La voz combina conversación y audio. Los fallos no
                  descuentan créditos, aunque pueden generar gasto del
                  proveedor. La generación de avatares está retirada. El
                  presupuesto de protección por cuenta es{" "}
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
              <div
                className="brunia-ops__scroll"
                role="region"
                aria-label="Usuarios de la aplicación"
                tabIndex={0}
              >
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
                          {a.suspended_at
                            ? "Gratis · Plus suspendido"
                            : a.entitlement === "trial"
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
                          <small title="Instalaciones distintas que reportaron actividad en los últimos 30 días. Las sesiones anteriores no cuentan como teléfonos.">
                            {a.devices
                              ? `${a.devices} dispositivo${a.devices === 1 ? "" : "s"} reciente${a.devices === 1 ? "" : "s"}`
                              : "Dispositivo aún sin identificar"}
                          </small>
                        </td>
                        <td>
                          {money(a.month_micro)}
                          <small>{a.requests_day} solicitudes hoy</small>
                        </td>
                        <td>
                          {a.suspended_at && (
                            <>
                              <strong>Plus suspendido</strong>
                              <small>{a.suspension_reason}</small>
                            </>
                          )}
                          {canManage && (
                            <button
                              onClick={(event) => {
                                dialogTrigger.current = event.currentTarget
                                setReason("")
                                setPending({
                                  action: a.suspended_at
                                    ? "restore"
                                    : "suspend",
                                  accountID: a.id,
                                })
                              }}
                            >
                              {a.suspended_at
                                ? "Revisar y restaurar acceso"
                                : "Suspender acceso Plus"}
                            </button>
                          )}
                          {a.cooldown_until &&
                          new Date(a.cooldown_until) > new Date() ? (
                            <>
                              <span>
                                En espera hasta {when(a.cooldown_until)}
                              </span>
                              {canManage && (
                                <button
                                  onClick={(event) => {
                                    dialogTrigger.current = event.currentTarget
                                    setPending({
                                      action: "release",
                                      accountID: a.id,
                                    })
                                  }}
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
              <EventsPanel
                accounts={data.accounts}
                revision={data.generatedAt}
              />
              <h2>Últimas solicitudes de IA · todas las cuentas</h2>
              <p>
                Identificadores y métricas técnicas, sin contenido personal. Las
                cuentas eliminadas se muestran desvinculadas.
              </p>
              <div
                className="brunia-ops__scroll"
                role="region"
                aria-label="Últimas solicitudes de IA"
                tabIndex={0}
              >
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
            <div className="brunia-ops__modal-head">
              <button
                className="brunia-ops__close"
                aria-label="Cerrar configuración"
                disabled={busy}
                onClick={() => {
                  setPending(null)
                  setReason("")
                }}
              >
                ×
              </button>
              <h2 id="operation-title">
                {pending.action === "policy"
                  ? "Configurar protecciones"
                  : pending.action === "suspend"
                    ? "Suspender acceso Plus"
                    : pending.action === "restore"
                      ? "Retirar suspensión de Plus"
                      : pending.action === "release"
                        ? "Levantar espera de la cuenta"
                        : pending.paused
                          ? "Pausar la IA de Brunia"
                          : "Reactivar la IA de Brunia"}
              </h2>
            </div>
            <div className="brunia-ops__modal-body">
              {error && <p role="alert">{error}</p>}
              <p>
                La decisión quedará registrada con tu identidad. Los cuidados y
                datos siguen disponibles.
              </p>
              {(pending.action === "suspend" ||
                pending.action === "restore") && (
                <p>
                  {pending.action === "suspend"
                    ? "La cuenta pasará automáticamente a las funciones Gratis. El motivo se mostrará en la app al conectarse. Conserva mascotas, historial y sincronización."
                    : "Se quitará la restricción. Solo recuperará Plus si su prueba o suscripción sigue vigente; no se concede ni se extiende un plan."}{" "}
                  <strong>
                    Esto no cancela la suscripción ni los cobros de Apple.
                  </strong>{" "}
                  Revisa el caso y la facturación antes de confirmar. La persona
                  podrá solicitar revisión desde la app.
                </p>
              )}
              {pending.action === "policy" && (
                <>
                  <p>
                    Los contadores muestran actividad real. Aquí cambias límites
                    y esperas para nuevas solicitudes; no borras el consumo ni
                    generas cargos extra.
                  </p>
                  {[
                    "Presupuesto global",
                    "Límites por cuenta",
                    "Ráfagas y esperas",
                  ].map((group) => (
                    <fieldset className="brunia-ops__policy-group" key={group}>
                      <legend>{group}</legend>
                      <div className="brunia-ops__policy-grid">
                        {policyFields
                          .filter((f) => f.group === group)
                          .map((f) => (
                            <label key={f.key}>
                              {f.label}
                              <input
                                type="number"
                                aria-label={f.label}
                                required
                                min={f.min}
                                max={f.max}
                                step={f.money ? "0.01" : "1"}
                                value={policyDraft[f.key] ?? ""}
                                onChange={(e) =>
                                  setPolicyDraft((v) => ({
                                    ...v,
                                    [f.key]: e.target.value,
                                  }))
                                }
                              />
                              <small>{f.hint}</small>
                            </label>
                          ))}
                      </div>
                    </fieldset>
                  ))}
                  <p className="brunia-ops__muted">
                    Las esperas deben ir de menor a mayor; el límite diario no
                    puede superar al mensual. La infraestructura también puede
                    limitar la concurrencia. Guardar no interrumpe solicitudes
                    ya autorizadas.
                  </p>
                  {!validPolicy && (
                    <p role="status">
                      Revisa los valores y su relación antes de guardar.
                    </p>
                  )}
                </>
              )}
              <label>
                {pending.action === "suspend"
                  ? "Motivo visible para el usuario"
                  : "Motivo"}
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  minLength={3}
                  maxLength={300}
                />
              </label>
            </div>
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
                disabled={
                  busy ||
                  reason.trim().length < 3 ||
                  (pending.action === "policy" && !validPolicy)
                }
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

const policyFields = [
  {
    key: "day_micro",
    label: "Tope global diario · USD",
    group: "Presupuesto global",
    min: 0.06,
    max: 10000,
    money: true,
    hint: "Gasto estimado de todas las cuentas.",
  },
  {
    key: "month_micro",
    label: "Tope global mensual · USD",
    group: "Presupuesto global",
    min: 0.06,
    max: 100000,
    money: true,
    hint: "El consumo actual no se reinicia.",
  },
  {
    key: "global_concurrency",
    label: "Solicitudes simultáneas globales",
    group: "Presupuesto global",
    min: 1,
    max: 8,
    hint: "La capacidad de infraestructura puede ser menor.",
  },
  {
    key: "account_day_micro",
    label: "Tope diario por cuenta · USD",
    group: "Límites por cuenta",
    min: 0.06,
    max: 1000,
    money: true,
    hint: "Protección adicional al cupo de créditos.",
  },
  {
    key: "account_month_micro",
    label: "Tope mensual por cuenta · USD",
    group: "Límites por cuenta",
    min: 0.06,
    max: 10000,
    money: true,
    hint: "Estimación de gasto, no un cobro al usuario.",
  },
  {
    key: "credit_day",
    label: "Créditos diarios por cuenta",
    group: "Límites por cuenta",
    min: 1,
    max: 1000000,
    hint: "Conversación o plan: 3; audio: 4.",
  },
  {
    key: "credit_month",
    label: "Créditos mensuales por cuenta",
    group: "Límites por cuenta",
    min: 1,
    max: 1000000,
    hint: "Compartidos entre todos sus dispositivos.",
  },
  {
    key: "text_month",
    label: "Conversaciones y planes al mes",
    group: "Límites por cuenta",
    min: 1,
    max: 1000000,
    hint: "Tope adicional por función.",
  },
  {
    key: "speech_month",
    label: "Respuestas de voz al mes",
    group: "Límites por cuenta",
    min: 1,
    max: 1000000,
    hint: "Tope adicional para generar audio.",
  },
  {
    key: "account_concurrency",
    label: "Solicitudes simultáneas por cuenta",
    group: "Límites por cuenta",
    min: 1,
    max: 4,
    hint: "No puede superar el tope global.",
  },
  {
    key: "per_minute",
    label: "Intentos por minuto y cuenta",
    group: "Ráfagas y esperas",
    min: 1,
    max: 120,
    hint: "Superarlo activa una espera automática.",
  },
  {
    key: "cooldown_first",
    label: "Primera espera · segundos",
    group: "Ráfagas y esperas",
    min: 1,
    max: 3600,
    hint: "Primera ráfaga detectada.",
  },
  {
    key: "cooldown_second",
    label: "Segunda espera · segundos",
    group: "Ráfagas y esperas",
    min: 1,
    max: 86400,
    hint: "Si se repite dentro de 24 horas.",
  },
  {
    key: "cooldown_third",
    label: "Tercera espera · segundos",
    group: "Ráfagas y esperas",
    min: 1,
    max: 86400,
    hint: "Espera máxima por reincidencia.",
  },
]
const reasons: Record<string, string> = {
  plus_required: "La cuenta no tenía acceso Plus activo.",
  global_paused: "La IA estaba pausada por administración.",
  credits_exhausted: "Se alcanzó el cupo de créditos.",
  account_safety_budget:
    "Se alcanzó el presupuesto de protección de la cuenta.",
  global_budget: "Se alcanzó el presupuesto global.",
  repeated_requests: "Se detectaron demasiados intentos en poco tiempo.",
  allowance_exhausted: "Se alcanzó el cupo incluido de la función.",
  revalidation_required: "Se solicitó volver a verificar la suscripción.",
}
function EventsPanel({
  accounts,
  revision,
}: {
  accounts: Account[]
  revision: string
}) {
  const [account, setAccount] = useState(""),
    [days, setDays] = useState("7"),
    [kind, setKind] = useState("")
  const [rows, setRows] = useState<Event[]>([]),
    [cursor, setCursor] = useState<number | null>(null),
    [loading, setLoading] = useState(false),
    [failure, setFailure] = useState("")
  const sequence = useRef(0)
  const fetchEvents = useCallback(
    async (before?: number) => {
      const current = ++sequence.current
      if (!before) {
        setRows([])
        setCursor(null)
      }
      setLoading(true)
      setFailure("")
      const params = new URLSearchParams({
        view: "events",
        days,
        ...(account ? { accountID: account } : {}),
        ...(kind ? { kind } : {}),
        ...(before ? { before: String(before) } : {}),
      })
      try {
        const response = await fetch(endpoint + "?" + params, {
          cache: "no-store",
          signal: AbortSignal.timeout(12000),
        })
        if (!response.ok)
          throw Error("No pudimos cargar las alertas. Intenta de nuevo.")
        const result = (await response.json()) as {
          events: Event[]
          nextCursor: number | null
        }
        if (sequence.current !== current) return
        setRows((old) => (before ? [...old, ...result.events] : result.events))
        setCursor(result.nextCursor)
      } catch (e) {
        if (sequence.current === current)
          setFailure(
            e instanceof Error ? e.message : "No se pudieron leer las alertas.",
          )
      } finally {
        if (sequence.current === current) setLoading(false)
      }
    },
    [account, days, kind],
  )
  useEffect(() => {
    const timer = setTimeout(() => void fetchEvents(), 0)
    return () => clearTimeout(timer)
  }, [fetchEvents, revision])

  return (
    <>
      <div className="brunia-ops__filters">
        <label>
          Usuario
          <select value={account} onChange={(e) => setAccount(e.target.value)}>
            <option value="">Todas las cuentas</option>
            <option value="system">Solo decisiones globales</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.email}
              </option>
            ))}
          </select>
        </label>
        <label>
          Periodo
          <select value={days} onChange={(e) => setDays(e.target.value)}>
            <option value="1">Últimas 24 horas</option>
            <option value="7">Últimos 7 días</option>
            <option value="30">Últimos 30 días</option>
            <option value="90">Últimos 90 días</option>
          </select>
        </label>
        <details>
          <summary>Tipo de evento{kind ? " · filtrado" : ""}</summary>
          <label>
            Mostrar
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="">Todos los tipos</option>
              {[
                "denied",
                "cooldown",
                "budget_cutoff",
                "provider_error",
                "admin_policy",
                "admin_pause",
                "admin_resume",
                "admin_release",
                "admin_suspend",
                "admin_restore",
                "trial_granted",
                "apple_verified",
              ].map((k) => (
                <option key={k} value={k}>
                  {names[k] ?? k}
                </option>
              ))}
            </select>
          </label>
        </details>
        {(account || kind || days !== "7") && (
          <button
            onClick={() => {
              setAccount("")
              setKind("")
              setDays("7")
            }}
          >
            Limpiar filtros
          </button>
        )}
      </div>
      {failure && (
        <p role="alert">
          {failure}{" "}
          <button onClick={() => void fetchEvents()}>Reintentar</button>
        </p>
      )}
      <ol className="brunia-ops__events">
        {rows.map((e) => (
          <li key={e.id}>
            <span className="brunia-ops__event-dot" />
            <div>
              <strong>{names[e.kind] ?? e.kind}</strong>
              <small>
                {e.email ??
                  (e.account_id ||
                  ![
                    "admin_policy",
                    "admin_pause",
                    "admin_resume",
                    "policy_calibration",
                    "budget_cutoff",
                    "budget_estimate_exceeded",
                  ].includes(e.kind)
                    ? "Cuenta desvinculada"
                    : "Sistema · todas las cuentas")}
              </small>
              <p>
                {reasons[e.reason ?? ""] ?? e.reason ?? "Sin detalle adicional"}
              </p>
              {e.details && (
                <details>
                  <summary>Ver valores modificados</summary>
                  <ul>
                    {Object.entries(e.details).map(([key, v]) => (
                      <li key={key}>
                        {policyFields.find((f) => f.key === key)?.label ?? key}:{" "}
                        {key.endsWith("_micro")
                          ? `${money(v.before)} → ${money(v.after)}`
                          : `${v.before} → ${v.after}`}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <small>
                {when(e.created_at)} ·{" "}
                {e.actor === "system" ? "Automático" : e.actor}
              </small>
            </div>
          </li>
        ))}
      </ol>
      {loading && <p role="status">Cargando alertas…</p>}
      {!loading && !failure && !rows.length && (
        <p>No hay eventos para estos filtros.</p>
      )}
      {cursor && !loading && (
        <button onClick={() => void fetchEvents(cursor)}>
          Cargar anteriores
        </button>
      )}
    </>
  )
}
