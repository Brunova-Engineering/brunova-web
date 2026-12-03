"use client"

import Link from "next/link"
import { ThemeControl } from "@/components/theme/theme-control"

import { useCallback, useEffect, useRef, useState } from "react"
import { CrmBoundarySection } from "./crm-boundary"
import { CycleControlSection } from "./cycle-control"
import { PolicySettings } from "./policy-settings"
import { WorkHealthSummary } from "./work-health-summary"
import { C6Preview } from "./c6-preview"
import { ContactChannelPolicyControl } from "./contact-channel-policy-control"
import { EmailWaveControl } from "./email-wave-control"
import { ContactEffectGrantControl } from "./contact-effect-grant-control"
import { ExecutiveSystemStatus } from "./executive-system-status"
import { ActivationPreflight } from "./activation-preflight"
import { ContactWorkspace } from "./contact-workspace"
import { DiscoveryHealth } from "./discovery-health"
import { CycleAttention } from "./operating-overview"
import { ManagementOverview } from "./management-overview"
import { ExplorationMap } from "./exploration-map"
import { UnplacedCompanyInbox } from "./unplaced-company-inbox"
import { EvidenceDimensions } from "./evidence-dimensions"
import { ProblemOwner } from "./problem-owner"
import { CommercialFunnel } from "./commercial-funnel"
import {
  acquisitionText,
  acquisitionErrorText,
  acquisitionCode,
  type AcquisitionCopyKey,
} from "@/content/acquisition-locale"
import { localizedPath, type Locale } from "@/lib/i18n"
import { invalidateDiscoveryRead } from "@/lib/acquisition-discovery-read"
import {
  portalSessionExpiredEvent,
  sessionExpiryDelay,
} from "@/lib/portal-session-expiry"
import {
  acquisitionApi as api,
  AcquisitionError,
  type PortalSession,
  type Cycle,
  type AccountDetail,
  type Attention,
  type Health,
  type Work,
  type Disposition,
  type DispositionInput,
} from "@/lib/acquisition-api"

function copyFor(locale: Locale) {
  const t = (key: AcquisitionCopyKey) => acquisitionText(locale, key)
  return {
    t,
    humanize: (code: string) => acquisitionCode(locale, code),
    when: (date: string | null) =>
      date
        ? new Date(date).toLocaleString(locale === "es" ? "es-MX" : "en-US")
        : t("Sin actividad"),
  }
}
const epistemic: Record<string, AcquisitionCopyKey> = {
  OBSERVED_FACT: "Lo que sabemos · Hechos observados",
  SUPPORTED_INFERENCE: "Lo que respalda la evidencia · Inferencias",
  WORKING_HYPOTHESIS: "Hipótesis de trabajo",
  UNKNOWN: "Lo que no sabemos",
  CONFLICT_OR_STALE: "Evidencia desactualizada / en conflicto",
}
function Lines({
  values,
  empty,
  locale,
  coded = false,
}: {
  values: string[]
  empty?: string
  locale: Locale
  coded?: boolean
}) {
  const { t, humanize } = copyFor(locale)
  return values.length ? (
    <ul>
      {values.map((v, i) => (
        <li key={i}>{coded ? humanize(v) : v}</li>
      ))}
    </ul>
  ) : (
    <p className="acq-muted">
      {empty ?? t("Sin factores adicionales registrados.")}
    </p>
  )
}
function Meaning({ item, locale }: { item: Attention; locale: Locale }) {
  const { t, humanize, when } = copyFor(locale)
  const r = item.result
  return (
    <>
      <div className="acq-badges">
        <span>
          {t("Prioridad")} {humanize(r.tier)}
        </span>
        <span>
          {t("Evidencia")} {humanize(r.evidenceConfidence)}
        </span>
        <span>{humanize(item.status)}</span>
        {item.stale && <span>{t("Revisión desactualizada")}</span>}
      </div>
      <h3>{t("Por qué ahora · soporte observado")}</h3>
      <Lines
        locale={locale}
        values={r.whyNow.map(
          (w) => `${w.observedContext} · ${when(w.validAsOf)}`,
        )}
        empty={t("No hay un fundamento vigente registrado.")}
      />
      <p className="acq-muted">
        {t("Recomendación:")} {humanize(r.recommendation)}
      </p>
      <h3>{t("Qué limita la confianza")}</h3>
      <Lines
        locale={locale}
        coded
        values={[...r.hardStops, ...r.limitingFactors]}
      />
      <h3>{t("Qué falta saber")}</h3>
      <Lines locale={locale} values={r.knownUnknowns} />
      <h3>{t("Incógnitas materiales")}</h3>
      <Lines
        locale={locale}
        values={r.materialUnknowns}
        empty={t("Ningún bloqueo material explícito registrado.")}
      />
    </>
  )
}
export function AcquisitionPortal({
  session,
  locale,
}: {
  session: PortalSession
  locale: Locale
}) {
  const { t, humanize, when } = copyFor(locale)
  const [cycles, setCycles] = useState<Cycle[]>([]),
    [cycleId, setCycleId] = useState("")
  const [tab, setTab] = useState("Overview")
  const [active, setActive] = useState<Attention[]>([])
  const [health, setHealth] = useState<Health | null>(null),
    [work, setWork] = useState<Work[]>([]),
    [workCursor, setWorkCursor] = useState(""),
    [workState, setWorkState] = useState(""),
    [workNext, setWorkNext] = useState<string | null>(null)
  const [loading, setLoading] = useState(true),
    [error, setError] = useState<AcquisitionError | null>(null),
    [notice, setNotice] = useState("")
  const [detail, setDetail] = useState<AccountDetail | null>(null),
    [selected, setSelected] = useState<Attention | null>(null),
    [detailLoading, setDetailLoading] = useState(false)
  const [choice, setChoice] = useState<Disposition | null>(null),
    [reason, setReason] = useState(""),
    [notes, setNotes] = useState(""),
    [pending, setPending] = useState(false)
  const [hasCommand, setHasCommand] = useState(false)
  const [projectionRevision, setProjectionRevision] = useState(0)
  const command = useRef<DispositionInput | null>(null),
    generation = useRef(0),
    lock = useRef(false),
    dialog = useRef<HTMLDialogElement>(null)
  const canDecide = session.actor.capabilities.includes(
    "RECORD_ATTENTION_DISPOSITION",
  )
  useEffect(() => {
    let leaving = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const leave = () => {
      if (leaving) return
      leaving = true
      window.location.replace(localizedPath(locale, "/"))
    }
    const checkExpiry = () => {
      if (timer) clearTimeout(timer)
      const delay = sessionExpiryDelay(session.expiresAt)
      if (delay === 0) leave()
      else if (delay !== null) timer = setTimeout(checkExpiry, delay)
    }
    window.addEventListener(portalSessionExpiredEvent, leave)
    window.addEventListener("focus", checkExpiry)
    document.addEventListener("visibilitychange", checkExpiry)
    checkExpiry()
    return () => {
      if (timer) clearTimeout(timer)
      window.removeEventListener(portalSessionExpiredEvent, leave)
      window.removeEventListener("focus", checkExpiry)
      document.removeEventListener("visibilitychange", checkExpiry)
    }
  }, [locale, session.expiresAt])
  const cycle = cycles.find((c) => c.cycleId === cycleId)
  const refresh = useCallback(async () => {
    const run = ++generation.current
    setLoading(true)
    setError(null)
    try {
      await api.contract()
      const [cs, hs] = await Promise.all([
        api.cycles(),
        session.actor.capabilities.includes("VIEW_HEALTH")
          ? api.health()
          : Promise.resolve(null),
      ])
      if (run !== generation.current) return
      setCycles(cs.items)
      setHealth(hs)
      const current = cycleId || cs.items[0]?.cycleId || ""
      if (current !== cycleId) setCycleId(current)
      if (current) {
        const [ats, ws] = await Promise.all([
          api.attention(current, true),
          api.work(current, workCursor, workState),
        ])
        if (run !== generation.current) return
        setActive(ats.items)
        setWork(ws.items)
        setWorkNext(ws.nextCursor)
      } else {
        setActive([])
        setWork([])
      }
    } catch (e) {
      if (run === generation.current)
        setError(e instanceof AcquisitionError ? e : new AcquisitionError(503))
    } finally {
      if (run === generation.current) {
        setLoading(false)
      }
    }
  }, [cycleId, workCursor, workState, session.actor.capabilities])
  useEffect(() => {
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) void refresh()
    })
    return () => {
      cancelled = true
    }
  }, [refresh])
  async function inspect(accountId: string, attention: Attention | null) {
    setDetail(null)
    setSelected(attention)
    setChoice(null)
    setReason("")
    setNotes("")
    command.current = null
    setHasCommand(false)
    setDetailLoading(true)
    dialog.current?.showModal()
    try {
      const [research, latest] = await Promise.all([
        api.detail(cycleId, accountId),
        attention
          ? api.attentionDetail(attention.attention_id)
          : Promise.resolve(null),
      ])
      setDetail(research)
      setSelected(latest)
    } catch (e) {
      setError(e instanceof AcquisitionError ? e : new AcquisitionError(503))
    } finally {
      setDetailLoading(false)
    }
  }
  async function decide() {
    if (!selected || !choice || !reason.trim() || lock.current) return
    lock.current = true
    setPending(true)
    setError(null)
    command.current ??= {
      schemaVersion: "1",
      commandId: crypto.randomUUID(),
      attentionId: selected.attention_id,
      expectedVersion: selected.version,
      disposition: choice,
      reason: reason.trim(),
      notes,
    }
    setHasCommand(true)
    try {
      const receipt = await api.disposition(command.current, session.csrfToken)
      setNotice(
        `${t("Decisión confirmada:")} ${humanize(choice)}. ${receipt.refill.activated.length ? t("La siguiente cuenta elegible fue promovida según la política vigente.") : t("Sin nuevas promociones. La capacidad es un máximo, no una cuota.")}`,
      )
      command.current = null
      setHasCommand(false)
      setChoice(null)
      dialog.current?.close()
      await refresh()
      invalidateDiscoveryRead()
      setProjectionRevision((v) => v + 1)
    } catch (e) {
      const failure =
        e instanceof AcquisitionError ? e : new AcquisitionError(503)
      setError(failure)
      if (failure.status === 409) {
        command.current = null
        setHasCommand(false)
        setChoice(null)
        setSelected(
          await api.attentionDetail(selected.attention_id).catch(() => null),
        )
        setDetail(
          await api.detail(cycleId, selected.account_id).catch(() => null),
        )
        await refresh()
        setError(failure)
      }
    } finally {
      setPending(false)
      lock.current = false
    }
  }
  return (
    <main
      id="main-content"
      className="acq"
      data-authenticated="true"
      lang={locale}
    >
      <header className="acq-heading">
        <div>
          <Link className="workspace-back" href={localizedPath(locale, "/portal")}>← Portal Brunova</Link>
          <p className="acq-kicker">{t("Portal / Adquisición")}</p>
          <h1>{locale === "es" ? "Adquisición" : "Acquisition"}</h1>
          <p>
            {locale === "es"
              ? "Motor de adquisición de Brunova · Observa, revisa y decide."
              : "Brunova Acquisition Engine · Observe, review, and decide."}
          </p>
        </div>
        <div className="acq-header-tools">
          <ThemeControl compact locale={locale} />
          <div className="acq-actions">
          <button
            aria-current={tab === "SystemStatus" ? "page" : undefined}
            onClick={() => setTab("SystemStatus")}
            disabled={loading}
          >
            {locale === "es" ? "Estado del sistema" : "System status"}
          </button>
          <button
            onClick={() => {
              invalidateDiscoveryRead()
              setProjectionRevision((v) => v + 1)
              void refresh()
            }}
            disabled={loading || pending}
          >
            {t("Actualizar")}
          </button>
          <button
            onClick={async () => {
              try {
                await api.logout(session.csrfToken)
                window.location.assign(localizedPath(locale, "/portal"))
              } catch (failure) {
                if (
                  failure instanceof AcquisitionError &&
                  failure.status === 401
                )
                  window.location.replace(localizedPath(locale, "/"))
                else setError(new AcquisitionError(503))
              }
            }}
          >
            {t("Cerrar sesión")}
          </button>
        </div>
        </div>
      </header>
      {error && (
        <div role="alert" className="acq-alert">
          {acquisitionErrorText(locale, error.status)}
          {error.status === 401 && (
            <a href={localizedPath(locale, "/")}>
              {locale === "es" ? "Volver a Brunova" : "Return to Brunova"}
            </a>
          )}
        </div>
      )}
      {notice && (
        <p role="status" className="acq-notice">
          {notice}
        </p>
      )}
      {loading && <p role="status">{t("Actualizando estado del Engine…")}</p>}
      <div className="acq-cycle">
        <label>
          {t("Ciclo")}{" "}
          <select
            value={cycleId}
            disabled={!cycles.length || pending}
            onChange={(e) => {
              setCycleId(e.target.value)
              setWorkCursor("")
            }}
          >
            {!cycles.length && <option value="">{t("Sin ciclo")}</option>}
            {cycles.map((c) => (
              <option key={c.cycleId} value={c.cycleId}>
                {c.cycleId.startsWith("synthetic-")
                  ? locale === "es"
                    ? "Ensayo sintético"
                    : "Synthetic rehearsal"
                  : c.policy.id === "brunova-systems-cycle-1"
                    ? locale === "es"
                      ? "Ciclo 1"
                      : "Cycle 1"
                    : locale === "es"
                      ? "Ciclo"
                      : "Cycle"}{" "}
                · {humanize(c.status)}
              </option>
            ))}
          </select>
        </label>
        {cycle && (
          <details>
            <summary>
              {locale === "es"
                ? "Identidad y política del ciclo"
                : "Cycle identity and policy"}
            </summary>
            <p>
              {cycle.cycleId} · {cycle.policy.id} / {cycle.policy.version}
            </p>
          </details>
        )}
      </div>
      <nav className="acq-tabs" aria-label={t("Secciones de Adquisición")}>
        {[
          ["Overview", locale === "es" ? "Resumen" : "Overview"],
          ["Exploration", locale === "es" ? "Exploración" : "Exploration"],
          [
            "Opportunities",
            locale === "es" ? "Oportunidades" : "Opportunities",
          ],
          ["Outreach", locale === "es" ? "Contacto" : "Outreach"],
          ["Attention", t("Necesita tu atención")],
        ].map(([key, label]) => (
          <button
            key={key}
            aria-current={tab === key ? "page" : undefined}
            aria-controls="acq-active-panel"
            disabled={loading}
            onClick={() => setTab(key!)}
          >
            {label}
          </button>
        ))}
      </nav>
      <div id="acq-active-panel" aria-live="off">
        {tab === "Exploration" && cycle && <>
          <UnplacedCompanyInbox key={`inbox:${cycleId}:${projectionRevision}`} cycleId={cycleId} locale={locale}/>
          <ExplorationMap
            key={`${cycleId}:${projectionRevision}`}
            cycleId={cycleId}
            locale={locale}
            session={session}
          />
        </>}
        {tab === "SystemStatus" && (
          <section className="acq-section-heading">
            <div>
              <h2>
                {locale === "es" ? "Estado del sistema" : "System status"}
              </h2>
              <p className="acq-muted">
                {locale === "es"
                  ? "Trabajo y decisiones primero; diagnóstico técnico disponible al abrir el detalle."
                  : "Work and decisions first; technical diagnostics available on demand."}
              </p>
            </div>
          </section>
        )}
        {tab === "SystemStatus" && (
          <ExecutiveSystemStatus
            key={`executive-status:${projectionRevision}`}
            locale={locale}
            health={health}
            csrf={session.csrfToken}
            canManage={session.actor.capabilities.includes("MANAGE_CYCLE")}
            onAttention={() => setTab("Attention")}
          />
        )}
        {tab === "SystemStatus" && (
          <C6Preview key={`plan:${cycleId}`} cycleId={cycleId} csrf={session.csrfToken} />
        )}
        {tab === "SystemStatus" && cycleId && (
          <ContactChannelPolicyControl cycleId={cycleId} locale={locale} session={session} />
        )}
        {tab === "SystemStatus" && cycleId && (
          <EmailWaveControl key={cycleId} cycleId={cycleId} locale={locale} session={session} />
        )}
        {tab === "SystemStatus" && cycleId && (
          <ContactEffectGrantControl cycleId={cycleId} locale={locale} session={session} />
        )}
        {tab === "SystemStatus" && (
          <details className="acq-panel acq-executive-diagnostics">
            <summary>
              {locale === "es" ? "Salud, política y diagnóstico" : "Health, policy and diagnostics"}
            </summary>
            <WorkHealthSummary
              key={`health-summary:${projectionRevision}`}
              locale={locale}
              health={health}
            />
            {cycle ? (
              <DiscoveryHealth
                key={`discovery-health:${projectionRevision}`}
                locale={locale}
              />
            ) : (
              <ActivationPreflight
                key={`preflight:${projectionRevision}`}
                locale={locale}
              />
            )}
            <PolicySettings
              key={`settings:${projectionRevision}`}
              locale={locale}
              session={session}
              cycleId={cycleId}
            />
          </details>
        )}
        {tab === "Overview" && cycle && (
          <CommercialFunnel
            key={`commercial-funnel:${cycleId}`}
            cycleId={cycleId}
            locale={locale}
            session={session}
            onNavigate={setTab}
          />
        )}
        {tab === "Overview" && cycle && (
          <ManagementOverview
            key={`overview:${cycleId}:${projectionRevision}`}
            cycleId={cycleId}
            cycleStatus={cycle.status}
            locale={locale}
            onNavigate={setTab}
          />
        )}
        {tab === "Opportunities" && (
          <ExplorationMap
            key={`opportunities:${cycleId}:${projectionRevision}`}
            cycleId={cycleId}
            locale={locale}
            session={session}
            mode="opportunities"
          />
        )}
        {tab === "Outreach" && (
          <ContactWorkspace
            key={`outreach:${cycleId}:${projectionRevision}`}
            cycleId={cycleId}
            locale={locale}
            session={session}
          />
        )}
        {tab === "Outreach" && (
          <details className="acq-panel acq-executive-diagnostics">
            <summary>
              {locale === "es"
                ? "Controles y antecedentes del ciclo"
                : "Cycle controls and history"}
            </summary>
            <CycleControlSection
              key={`cycle-control:${cycleId}:${projectionRevision}`}
              cycleId={cycleId}
              session={session}
              locale={locale}
              onInspect={(accountId) => void inspect(accountId, null)}
            />
          </details>
        )}
        {health && (tab === "Overview" || tab === "SystemStatus") && (
          <p className="acq-safety">
            {t("DATOS REALES DE ADQUISICIÓN:")}{" "}
            {t(
              health.realAcquisitionDataAllowed
                ? "HABILITADOS"
                : "DESHABILITADOS",
            )}{" "}
            <span>
              {t("EFECTOS EXTERNOS:")}{" "}
              {health.externalEffectsMode === "disabled"
                ? t("DESHABILITADOS")
                : health.externalEffectsMode}
            </span>
            <small>
              {t(
                "Estado de seguridad intencional. Cada efecto de contacto requiere un permiso exacto.",
              )}
            </small>
          </p>
        )}
        {tab === "Overview" && !loading && !cycles.length && !error && (
          <section className="acq-empty">
            <h2>{t("Aún no hay un ciclo de Adquisición.")}</h2>
            <p>
              {t(
                "El Engine está preparado; no se ha iniciado investigación real. Aquí aparecerá el contexto de un ciclo autorizado.",
              )}
            </p>
            <p>
              {locale === "es"
                ? "El Ciclo 1 está configurado. Primero se autorizarán el descubrimiento y la investigación reales; después, Dirección revisará el primer grupo antes de cualquier contacto."
                : "Cycle 1 is configured. Real discovery and research will be authorized first; Management then reviews the first wave before any outreach."}
            </p>
            <button onClick={() => setTab("SystemStatus")}>
              {locale === "es"
                ? "Revisar configuración del ciclo"
                : "Review Cycle settings"}
            </button>
            <ActivationPreflight key={projectionRevision} locale={locale} />
            <h3>
              {locale === "es" ? "Aprendizaje de mercado" : "Market learning"}
            </h3>
            <p>
              {locale === "es"
                ? "Comenzará cuando el Ciclo 1 se inicie. Los ensayos sintéticos no son evidencia del mercado."
                : "Begins when Cycle 1 starts. Synthetic rehearsals are not market evidence."}
            </p>
          </section>
        )}
        {tab === "Attention" && (
          <section>
            {cycleId && (
              <ExplorationMap
                key={`candidate-attention:${cycleId}:${projectionRevision}`}
                cycleId={cycleId}
                locale={locale}
                session={session}
                mode="attention"
              />
            )}
            {cycleId && (
              <CycleAttention
                key={projectionRevision}
                cycleId={cycleId}
                locale={locale}
                onNavigate={setTab}
              />
            )}
            <div className="acq-section-heading">
              <h2>
                {locale === "es"
                  ? "Otras decisiones operativas"
                  : "Other operating decisions"}
              </h2>
              <p className="acq-muted">
                {locale === "es"
                  ? "Sólo decisiones que necesita Dirección; las esperas normales no son tareas."
                  : "Management decisions only; ordinary waiting is not a task."}
              </p>
            </div>
            {!active.length && !loading && (
              <div className="acq-empty">
                <h3>
                  {locale === "es"
                    ? "No hay decisiones adicionales de organizaciones pendientes."
                    : "No additional organization decisions are pending."}
                </h3>
                <p>
                  {locale === "es"
                    ? "El sistema conserva el trabajo permitido; una espera ordinaria y la espera de respuesta no requieren que intervengas."
                    : "The Engine retains permitted work; ordinary HOLD and reply waiting do not require your intervention."}
                </p>
              </div>
            )}
            <div className="acq-cards">
              {active.map((item) => (
                <article key={item.attention_id}>
                  <h2>{item.displayName}</h2>
                  <p className="acq-muted">{item.domain}</p>
                  <p>
                    {locale === "es" ? "Decisión requerida" : "Decision needed"}
                    : {humanize(item.result.recommendation)}
                  </p>
                  <p className="acq-muted">
                    {item.result.whyNow[0]?.observedContext ??
                      (locale === "es"
                        ? "Revisar evidencia vigente."
                        : "Review current evidence.")}
                  </p>
                  <p>
                    <strong>{locale === "es" ? "Opciones" : "Options"}:</strong>{" "}
                    {canDecide
                      ? locale === "es"
                        ? "Continuar promueve sólo bajo política; HOLD conserva y detiene; Rechazar exige evidencia y conserva historial."
                        : "Continue advances only under policy; HOLD preserves and pauses; Reject requires evidence and preserves history."
                      : locale === "es"
                        ? "Esta sesión puede inspeccionar, pero no registrar la decisión."
                        : "This session may inspect, but cannot record the decision."}
                  </p>
                  <details>
                    <summary>
                      {locale === "es"
                        ? "Consecuencias y evidencia"
                        : "Consequences and evidence"}
                    </summary>
                    <Meaning locale={locale} item={item} />
                  </details>
                  <button
                    disabled={pending}
                    onClick={() => void inspect(item.account_id, item)}
                  >
                    {t("Revisar evidencia y decisión")}
                  </button>
                </article>
              ))}
            </div>
          </section>
        )}
        {tab === "SystemStatus" && (
          <details className="acq-panel">
            <summary>
              {locale === "es" ? "Actividad y auditoría" : "Activity and audit"}
            </summary>
            <label>
              {t("Estado del trabajo")}
              <select
                value={workState}
                onChange={(e) => {
                  setWorkState(e.target.value)
                  setWorkCursor("")
                }}
              >
                <option value="">{t("Todos")}</option>
                {[
                  "QUEUED",
                  "WORKING",
                  "COMPLETED",
                  "BLOCKED",
                  "FAILED",
                  "CANCELLED",
                ].map((state) => (
                  <option key={state} value={state}>
                    {humanize(state)}
                  </option>
                ))}
              </select>
            </label>
            <p>
              {t("Observabilidad; las colas no se editan desde el Portal.")}
            </p>
            {health && (
              <p>
                {t("Trabajo pendiente más antiguo:")}
                {when(health.oldestPendingAt)}.
              </p>
            )}
            {!work.length && !loading && (
              <p className="acq-empty">
                {t(
                  "No hay trabajo registrado. El Engine no tiene tareas para este ciclo.",
                )}
              </p>
            )}
            {work.map((w) => (
              <article className="acq-work" key={w.workItemId}>
                <h3>{humanize(w.workType)}</h3>
                <p>
                  {humanize(w.state)} · {t("Intentos")} {w.attemptCount}/
                  {w.maxAttempts} · {t("Disponible")} {when(w.availableAt)}
                </p>
                <details>
                  <summary>{t("Detalles técnicos")}</summary>
                  <p>{w.workItemId}</p>
                  <p>
                    {t("Correlación:")} {w.correlationId ?? t("No registrada")}
                  </p>
                </details>
              </article>
            ))}
            <button disabled={!workCursor} onClick={() => setWorkCursor("")}>
              {t("Primera página de trabajo")}
            </button>
            <button
              disabled={!workNext}
              onClick={() => setWorkCursor(workNext ?? "")}
            >
              {t("Más trabajo")}
            </button>
          </details>
        )}
      </div>
      <dialog
        ref={dialog}
        className="acq-dialog"
        aria-labelledby="acq-detail-title"
        onCancel={(e) => {
          if (pending) e.preventDefault()
        }}
      >
        <div className="acq-actions">
          <button disabled={pending} onClick={() => dialog.current?.close()}>
            {t("Cerrar detalle")}
          </button>
        </div>
        <h2 id="acq-detail-title">
          {detail?.canonicalIdentity.displayName ??
            selected?.displayName ??
            t("Detalle de cuenta")}
        </h2>
        {detailLoading && <p role="status">{t("Cargando evidencia…")}</p>}
        {error && (
          <p role="alert">{acquisitionErrorText(locale, error.status)}</p>
        )}
        {selected && <Meaning locale={locale} item={selected} />}
        {detail && (
          <>
            <EvidenceDimensions
              assertions={detail.assertions}
              locale={locale}
            />
            <ProblemOwner
              key={`problem-owner:${detail.accountId}`}
              cycleId={cycleId}
              accountId={detail.accountId}
              roleHypothesis={detail.researchDecision?.buyer_role_hypothesis}
              locale={locale}
            />
            <CrmBoundarySection
              key={`crm-boundary:${detail.accountId}`}
              cycleId={cycleId}
              accountId={detail.accountId}
              session={session}
              locale={locale}
            />
            <h3>{t("Razón de investigación")}</h3>
            <p>
              {detail.rationale?.summary ?? t("Sin justificación registrada.")}
            </p>
            <h3>{t("Fuentes registradas")}</h3>
            <ul>
              {detail.sourceObservations.map((source) => (
                <li key={source.id}>
                  {/^https?:\/\//.test(source.canonical_uri) ? (
                    <a
                      href={source.canonical_uri}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {source.canonical_uri}
                    </a>
                  ) : (
                    source.canonical_uri
                  )}{" "}
                  · {when(source.observed_at)}
                </li>
              ))}
            </ul>
            {Object.entries(epistemic).map(([kind, title]) => (
              <section className="acq-evidence" key={kind}>
                <h3>{t(title)}</h3>
                {detail.assertions
                  .filter((a) => a.epistemic_status === kind)
                  .map((a) => (
                    <div key={a.id}>
                      <p>{a.statement}</p>
                      <small>
                        {t("Confianza:")} {humanize(a.confidence)}
                      </small>
                      {a.falsifier && (
                        <p>
                          {t("Falsificador:")} {a.falsifier}
                        </p>
                      )}
                    </div>
                  ))}
                {!detail.assertions.some(
                  (a) => a.epistemic_status === kind,
                ) && (
                  <p className="acq-muted">
                    {t("Sin registros en esta categoría.")}
                  </p>
                )}
              </section>
            ))}
            <details>
              <summary>{t("Actividad y política")}</summary>
              {selected && (
                <p>
                  {selected.result.policyId} / {selected.result.policyVersion}
                </p>
              )}
              {detail.materialEvents.map((e, i) => (
                <p key={i}>
                  {humanize(e.event_type)} · {when(e.occurred_at)}
                </p>
              ))}
            </details>
          </>
        )}
        {selected?.human && (
          <section>
            <h3>{t("Decisión Humana registrada")}</h3>
            <p>
              {humanize(selected.human.decision)} · {selected.human.reason}
            </p>
            <p>{selected.human.notes}</p>
            <p>{when(selected.human.decidedAt)}</p>
          </section>
        )}
        {selected?.reconsideration_required && (
          <p>
            {t(
              "El Engine requiere reconsideración explícita. La decisión anterior se conserva.",
            )}
          </p>
        )}
        {canDecide && !detailLoading && detail && selected && (
          <section className="acq-decision">
            <h3>{t("Decisión Humana")}</h3>
            {!selected.allowedDispositions.length && (
              <p>{t("No hay acciones permitidas en el estado actual.")}</p>
            )}
            <div className="acq-actions">
              {selected.allowedDispositions.map((d) => (
                <button
                  disabled={pending || hasCommand}
                  key={d}
                  onClick={() => {
                    setChoice(d)
                    setReason("")
                    setNotes("")
                  }}
                >
                  {humanize(d)}
                </button>
              ))}
            </div>
            {choice && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void decide()
                }}
              >
                <h4>
                  {t("Confirmar")} {humanize(choice)}
                </h4>
                <p>
                  {choice === "CONTINUE"
                    ? t(
                        "Registra la decisión para la etapa posterior. No ejecuta investigación de personas ni mensajes.",
                      )
                    : choice === "HOLD"
                      ? t(
                          "Retira el ítem de atención hasta una reconsideración gobernada.",
                        )
                      : t(
                          "Resuelve el ítem para este ciclo. No volverá por refill automático.",
                        )}
                </p>
                <label>
                  {t("Motivo (obligatorio)")}
                  <textarea
                    required
                    maxLength={1000}
                    disabled={pending || hasCommand}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
                <label>
                  {t("Notas opcionales")}
                  <textarea
                    maxLength={2000}
                    disabled={pending || hasCommand}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </label>
                <button type="submit" disabled={pending || !reason.trim()}>
                  {pending
                    ? t("Confirmando…")
                    : hasCommand
                      ? t("Reintentar la misma decisión")
                      : `${t("Confirmar")} ${humanize(choice)}`}
                </button>
              </form>
            )}
          </section>
        )}
      </dialog>
    </main>
  )
}
