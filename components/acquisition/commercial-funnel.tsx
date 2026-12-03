"use client"

import { useCallback, useEffect, useState } from "react"
import type { FormEvent } from "react"
import {
  acquisitionApi as api,
  AcquisitionError,
  type CommercialFunnel,
  type PortalSession,
} from "@/lib/acquisition-api"
import type { Locale } from "@/lib/i18n"

function interval95(successes: number, trials: number) {
  if (trials <= 0 || successes < 0 || successes > trials) return null
  const p = successes / trials
  const z = 1.96
  const d = 1 + (z * z) / trials
  const center = (p + (z * z) / (2 * trials)) / d
  const margin =
    (z * Math.sqrt((p * (1 - p)) / trials + (z * z) / (4 * trials * trials))) /
    d
  return [Math.max(0, center - margin), Math.min(1, center + margin)] as const
}

function httpsHostname(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === "https:" ? url.hostname : null
  } catch {
    return null
  }
}

export function CommercialFunnel({
  cycleId,
  locale,
  session,
  onNavigate,
}: {
  cycleId: string
  locale: Locale
  session: PortalSession
  onNavigate: (tab: string) => void
}) {
  const es = locale === "es"
  const [data, setData] = useState<CommercialFunnel | null>(null)
  const [failed, setFailed] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const [volume, setVolume] = useState("10")
  const [assumption, setAssumption] = useState("0.1")
  const [traces, setTraces] = useState<Awaited<ReturnType<typeof api.commercialRevenueTraces>>["items"]>([])
  const [tracesReady, setTracesReady] = useState(false)
  const [traceProblem, setTraceProblem] = useState("")
  const [traceBusy, setTraceBusy] = useState(false)
  const canAttestRevenue = session.actor.capabilities.includes("MANAGE_CRM_BOUNDARY")
  const collectionLabel = (stage: string) => stage === "NOT_COLLECTED"
    ? (es ? "Sin cobro registrado" : "No receipt recorded")
    : stage === "PARTIALLY_COLLECTED"
      ? (es ? "Cobro parcial registrado" : "Partial collection recorded")
      : stage === "COLLECTED"
        ? (es ? "Cobrado" : "Collected")
        : (es ? "Desconocido" : "Unknown")
  const loadTraces = useCallback(async () => {
    try {
      const result = await api.commercialRevenueTraces(cycleId)
      setTraces(result.items)
      setTracesReady(true)
      setTraceProblem("")
    } catch {
      setTracesReady(true)
      setTraceProblem(es ? "No se pudo consultar el seguimiento por empresa." : "Company-level traces could not be loaded.")
    }
  }, [cycleId, es])
  useEffect(() => {
    let live = true
    api
      .commercialFunnel(cycleId)
      .then(({ funnel }) => {
        if (live) setData(funnel)
      })
      .catch((error: unknown) => {
        if (!live) return
        if (error instanceof AcquisitionError && error.status === 404)
          setUnavailable(true)
        else setFailed(true)
      })
    return () => {
      live = false
    }
  }, [cycleId])
  useEffect(() => {
    const timer = window.setTimeout(() => void loadTraces(), 0)
    return () => window.clearTimeout(timer)
  }, [loadTraces])

  async function attest(e: FormEvent<HTMLFormElement>, path: string, ids: Record<string,string>) {
    e.preventDefault()
    if (traceBusy) return
    setTraceBusy(true)
    setTraceProblem("")
    const form=e.currentTarget
    const fields=Object.fromEntries(new FormData(form))
    try {
      const response=await fetch("/api/acquisition/v1/commercial-revenue/"+path,{
        method:"POST",headers:{"content-type":"application/json","x-csrf-token":session.csrfToken},
        body:JSON.stringify({...ids,...fields,commandId:crypto.randomUUID()}),
      })
      if(!response.ok){const result=await response.json().catch(()=>({}));throw Error(result.code||String(response.status))}
      form.reset()
      await loadTraces()
    } catch(error) {
      setTraceProblem(es?`No se guardó la constancia (${error instanceof Error?error.message:"error"}).`:`Attestation was not saved (${error instanceof Error?error.message:"error"}).`)
    } finally {setTraceBusy(false)}
  }

  const pct = (value: number | null) =>
    value === null || !Number.isFinite(value)
      ? es
        ? "Desconocido"
        : "Unknown"
      : new Intl.NumberFormat(es ? "es-MX" : "en-US", {
          style: "percent",
          maximumFractionDigits: 1,
        }).format(value)
  const count = (value: number | null | undefined, status: string) =>
    status !== "OBSERVED" || value == null
      ? es
        ? "Desconocido"
        : "Unknown"
      : new Intl.NumberFormat(es ? "es-MX" : "en-US").format(value)
  const money=(value:number,currency:string)=>new Intl.NumberFormat(es?"es-MX":"en-US",{
    style:"currency",currency,currencyDisplay:"code",maximumFractionDigits:2,
  }).format(value)
  const wonTotals:Record<string,number>={},collectedTotals:Record<string,number>={}
  let wonCount=0
  for(const trace of traces){
    if(trace.wonAttestationId&&trace.wonCurrency&&trace.wonAmount){
      wonCount++
      wonTotals[trace.wonCurrency]=(wonTotals[trace.wonCurrency]??0)+Number(trace.wonAmount)
    }
    if(trace.wonAttestationId&&trace.wonCurrency&&Number(trace.collectedAmount)>0)
      collectedTotals[trace.wonCurrency]=(collectedTotals[trace.wonCurrency]??0)+Number(trace.collectedAmount)
  }
  const moneyTotals=(totals:Record<string,number>)=>Object.entries(totals).map(([currency,amount])=>money(amount,currency)).join(" · ")
  const action =
    data?.inbound_coverage_status !== "COMPLETE"
      ? "INBOUND_COVERAGE_UNKNOWN"
      : data.actionable_bottleneck
  const needsFirstDraft =
    data?.conversations === 0 &&
    (data.new_email_companies ?? 0) > 0 &&
    data.new_email_drafts === 0
  const actionTab = needsFirstDraft
    ? "Exploration"
    : !data || action === "UNKNOWN" || action === "OUTREACH_NOT_OBSERVED"
      ? "SystemStatus"
      : action === "ADVANCE_POSITIVE_CONVERSATIONS"
        ? "Opportunities"
        : "Outreach"
  const actionTitle = needsFirstDraft
    ? es
      ? "Preparar el primer contacto"
      : "Prepare the first outreach"
    : !data || action === "UNKNOWN"
      ? es
        ? "Verificar la medición del ciclo"
        : "Verify cycle measurement"
      : action === "OUTREACH_NOT_OBSERVED"
        ? es
          ? "Revisar autorización de contacto"
          : "Review contact authorization"
        : action === "INBOUND_COVERAGE_UNKNOWN"
          ? es
            ? "Verificar cobertura de respuestas"
            : "Verify reply coverage"
          : action === "NO_ATTRIBUTED_CONVERSATIONS"
            ? es
              ? "Revisar conversaciones atribuidas"
              : "Review attributed conversations"
            : action === "REPLY_INTERPRETATION_INCOMPLETE"
              ? es
                ? "Completar interpretación de respuestas"
                : "Complete reply interpretation"
              : action === "NO_POSITIVE_RESPONSES_OBSERVED"
                ? es
                  ? "Revisar respuestas recibidas"
                  : "Review received replies"
                : es
                  ? "Avanzar conversaciones positivas"
                  : "Advance positive conversations"
  const actionHelp = needsFirstDraft
    ? es
      ? "Revisa la empresa en Exploración. Si encaja con la oferta, prepara un borrador con una pregunta concreta."
      : "Review the company in Exploration. If the offer fits, prepare a draft with a specific question."
    : !data || action === "UNKNOWN"
      ? es
        ? "No hay evidencia suficiente para elegir una acción."
        : "There is not enough evidence to select an action."
      : action === "OUTREACH_NOT_OBSERVED"
        ? es
          ? "Confirma las autorizaciones vigentes en Controles del ciclo. El panel no inicia envíos."
          : "Check current approvals in cycle controls. This panel does not initiate messages."
        : action === "INBOUND_COVERAGE_UNKNOWN"
          ? es
            ? "La cobertura de entrada está incompleta; cero respuestas no puede interpretarse como ausencia de conversaciones. Revisa el registro de contacto."
            : "Inbound coverage is incomplete; zero replies cannot be read as no conversations. Review the contact log."
          : action === "NO_ATTRIBUTED_CONVERSATIONS"
            ? es
              ? "Verifica las respuestas vinculadas a intentos confirmados."
              : "Check replies linked to confirmed attempts."
            : action === "REPLY_INTERPRETATION_INCOMPLETE"
              ? es
                ? "Hay respuestas que requieren interpretación antes de evaluar intención."
                : "Some replies need interpretation before intent can be assessed."
              : action === "NO_POSITIVE_RESPONSES_OBSERVED"
                ? es
                  ? "Revisa las respuestas y sus interpretaciones registradas."
                  : "Review replies and their recorded interpretations."
                : es
                  ? "Revisa las oportunidades antes de registrar el siguiente avance."
                  : "Review opportunities before recording the next stage."

  const n = Number(volume)
  const p = Number(assumption)
  const valid =
    Number.isInteger(n) &&
    n >= 1 &&
    n <= 1000 &&
    Number.isFinite(p) &&
    p > 0 &&
    p <= 1
  const probability = valid ? 1 - Math.pow(1 - p, n) : null
  const interval =
    data?.positive_responses_status === "OBSERVED" &&
    data?.conversations_status === "OBSERVED" &&
    data.conversations !== null &&
    data.positive_responses !== null
      ? interval95(data.positive_responses, data.conversations)
      : null
  const conversionObserved =
    data?.positive_conversion_status === "OBSERVED" &&
    data.positive_conversion !== null
  const sparse =
    !data ||
    data.conversations_status !== "OBSERVED" ||
    (data.conversations ?? 0) < 30

  return (
    <section
      className="acq-panel acq-commercial-funnel"
      aria-labelledby="commercial-funnel-title"
    >
      <div className="acq-section-heading">
        <div>
          <p className="acq-kicker">
            {es ? "Vista comercial" : "Commercial view"}
          </p>
          <h2 id="commercial-funnel-title">
            {es ? "Del contacto al resultado" : "From contact to outcome"}
          </h2>
        </div>
        <span className="acq-funnel-scope">
          {es ? "Sólo contacto saliente del motor" : "Engine outbound only"}
        </span>
      </div>
      {unavailable ? (
        <p role="status">
          {es
            ? "Este ciclo no tiene una medición comercial disponible; las etapas no se interpretan como cero."
            : "This cycle has no commercial measurement available; its stages are not treated as zero."}
        </p>
      ) : failed ? (
        <p role="alert">
          {es
            ? "No se pudo consultar el embudo comercial. Actualiza para volver a intentarlo."
            : "The commercial funnel could not be loaded. Refresh to try again."}
        </p>
      ) : !data ? (
        <p role="status">
          {es
            ? "Consultando resultados verificados…"
            : "Loading verified results…"}
        </p>
      ) : (
        <>
          <div className="acq-commercial-stages">
            <div>
              <span>
                {es
                  ? "Prospectos únicos con envío aceptado por proveedor"
                  : "Unique prospects with provider-accepted sends"}
              </span>
              <strong>
                {count(data.contacted_unique_prospects, data.contacted_status)}
              </strong>
            </div>
            <div>
              <span>
                {es
                  ? "Respuestas registradas"
                  : "Replies recorded in the Engine ledger"}
              </span>
              <strong>
                {count(
                  data.replies_observed,
                  data.replies_evidence === "ENGINE_REPLY_LEDGER_OBSERVED"
                    ? "OBSERVED"
                    : "UNKNOWN",
                )}
              </strong>
              <small>
                {data.conversation_conversion !== null
                  ? es
                    ? "Tasa mínima observada (cobertura sin verificar)"
                    : "Observed lower-bound rate (coverage unverified)"
                  : es
                    ? "Tasa del registro"
                    : "Ledger rate"}
                : {pct(data.conversation_conversion)}
              </small>
            </div>
            <div>
              <span>
                {es ? "Interpretaciones positivas" : "Positive interpretations"}
              </span>
              <strong>
                {count(data.positive_responses, data.positive_responses_status)}
              </strong>
              <small>
                {es ? "Tasa positiva del registro" : "Positive ledger rate"}:{" "}
                {pct(
                  data.positive_conversion_status === "OBSERVED"
                    ? data.positive_conversion
                    : null,
                )}
              </small>
            </div>
            <div>
              <span>
                {es
                  ? "Empresas calificadas en HubSpot"
                  : "Companies qualified in HubSpot"}
              </span>
              <strong>{count(data.qualified_companies, "OBSERVED")}</strong>
            </div>
            <div className="is-unavailable">
              <span>{es ? "Reuniones agendadas" : "Meetings booked"}</span>
              <strong>{es ? "Sin medición" : "Not measured"}</strong>
            </div>
            <div className="is-unavailable">
              <span>{es ? "Ganado" : "Won"}</span>
              <strong>{!tracesReady||traceProblem
                ? (es?"Desconocido":"Unknown")
                : wonCount>0
                  ? `${wonCount} · ${moneyTotals(wonTotals)}`
                  : (es?"Sin constancia de venta":"No won attestation recorded")}</strong>
            </div>
            <div className="is-unavailable">
              <span>{es ? "Cobrado" : "Collected"}</span>
              <strong>{!tracesReady||traceProblem
                ? (es?"Desconocido":"Unknown")
                : Object.keys(collectedTotals).length>0
                  ? moneyTotals(collectedTotals)
                  : (es?"Sin cobro registrado":"No receipt recorded")}</strong>
            </div>
          </div>
          <p className="acq-funnel-intake">
            <strong>{es ? "Ingreso de contacto" : "Contact intake"}</strong>:{" "}
            {count(
              data.new_email_companies,
              data.new_email_companies === null ? "UNKNOWN" : "OBSERVED",
            )}{" "}
            {es
              ? data.new_email_companies === 1
                ? "empresa nueva con correo registrado ·"
                : "empresas nuevas con correo registrado ·"
              : data.new_email_companies === 1
                ? "new company with email on record ·"
                : "new companies with email on record ·"}{" "}
            {count(
              data.new_email_drafts,
              data.new_email_drafts === null ? "UNKNOWN" : "OBSERVED",
            )}{" "}
            {es
              ? "con borrador de correo vigente para la etapa seleccionada."
              : "with a current email draft for the selected stage."}{" "}
            {!needsFirstDraft && (
              <button type="button" onClick={() => onNavigate("Exploration")}>
                {es ? "Revisar ingreso" : "Review intake"}
              </button>
            )}
          </p>
          {data.channels && data.channels.length > 0 && (
            <div
              className="acq-funnel-channels"
              role="region"
              tabIndex={0}
              aria-label={
                es ? "Actividad registrada por canal" : "Recorded activity by channel"
              }
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget ||
                  !["ArrowLeft", "ArrowRight"].includes(event.key)) return
                event.preventDefault()
                event.currentTarget.scrollBy({
                  left: (event.key === "ArrowRight" ? 1 : -1) *
                    Math.max(160, event.currentTarget.clientWidth * 0.8),
                })
              }}
            >
              <table>
                <caption>
                  {es
                    ? "Actividad registrada por canal"
                    : "Recorded activity by channel"}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">{es ? "Canal" : "Channel"}</th>
                    <th scope="col">{es ? "Empresas" : "Companies"}</th>
                    <th scope="col">
                      {es
                        ? "Conversaciones registradas"
                        : "Recorded conversations"}
                    </th>
                    <th scope="col">
                      {es ? "Empresas interesadas" : "Interested companies"}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.channels.map((item) => (
                    <tr key={item.channel}>
                      <th scope="row">{item.channel.replaceAll("_", " ")}</th>
                      <td>
                        {count(
                          item.companies,
                          item.companies === null ? "UNKNOWN" : "OBSERVED",
                        )}
                      </td>
                      <td>
                        {count(
                          item.recorded_conversations,
                          item.recorded_conversations === null
                            ? "UNKNOWN"
                            : "OBSERVED",
                        )}
                      </td>
                      <td>
                        {count(
                          item.interested_companies,
                          item.interested_companies === null
                            ? "UNKNOWN"
                            : "OBSERVED",
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="acq-muted">
                {es
                  ? "Conteos descriptivos; la cobertura de respuestas no está verificada y las muestras pequeñas no permiten comparar canales."
                  : "Descriptive counts; reply coverage is unverified and small samples do not support channel comparisons."}
              </p>
            </div>
          )}
          <p className="acq-muted">
            {data.inbound_coverage_status !== "COMPLETE"
              ? es
                ? "La cobertura de entrada no está verificada. La tasa de respuestas es un límite inferior observado en el registro del motor, no la tasa total de respuesta. Las etapas CRM posteriores no se presentan como ceros porque no hay atribución confiable."
                : "Inbound coverage is unverified. The reply rate is an observed lower bound from the Engine ledger, not the full reply rate. Later CRM stages are not shown as zero because trustworthy attribution is unavailable."
              : es
                ? "Las etapas CRM posteriores no se presentan como ceros porque no hay atribución confiable."
                : "Later CRM stages are not shown as zero because trustworthy attribution is unavailable."}
          </p>
          {conversionObserved && interval && (
            <p className="acq-muted">
              {sparse ? (es ? "Muestra pequeña: " : "Small sample: ") : ""}
              {es
                ? "Intervalo orientativo del 95% para la conversión positiva observada:"
                : "Approximate 95% interval for observed positive conversion:"}{" "}
              {pct(interval[0])}–{pct(interval[1])} ({data.conversations}{" "}
              {es ? "conversaciones" : "conversations"})
            </p>
          )}
          <div className="acq-funnel-next">
            <div>
              <p className="acq-kicker">
                {es ? "Siguiente mejor acción" : "Next best action"}
              </p>
              <h3>{actionTitle}</h3>
              <p>{actionHelp}</p>
            </div>
            <button onClick={() => onNavigate(actionTab)}>
              {actionTab === "Exploration"
                ? es
                  ? "Abrir exploración"
                  : "Open exploration"
                : actionTab === "Opportunities"
                  ? es
                    ? "Abrir oportunidades"
                    : "Open opportunities"
                  : actionTab === "SystemStatus"
                    ? es
                      ? "Abrir controles"
                      : "Open controls"
                    : es
                      ? "Abrir contacto"
                      : "Open outreach"}
            </button>
          </div>
          {data.email_channel_approved !== true ||
          data.email_grant_current !== true ? (
            <p className="acq-funnel-authority" role="note">
              {data.email_channel_approved === false ||
              data.email_grant_current === false
                ? es
                  ? "Falta al menos un requisito de permiso de correo. Revisa los controles del ciclo; estos permisos no equivalen a un envío habilitado."
                  : "At least one email permission prerequisite is missing. Review cycle controls; these permissions do not mean sending is enabled."
                : es
                  ? "No se pudo verificar el estado de permisos de correo. Revisa los controles del ciclo; los permisos no equivalen a un envío habilitado."
                  : "Email permission status could not be verified. Review cycle controls; permissions do not mean sending is enabled."}
            </p>
          ) : null}
          <details className="acq-funnel-calculator">
            <summary>
              {es
                ? "Explorar un escenario hipotético"
                : "Explore a hypothetical scenario"}
            </summary>
            <p>
              {es
                ? "Supone empresas independientes con la misma probabilidad de responder. Elige una tasa para explorar el efecto del volumen."
                : "Assumes independent companies with the same chance of replying. Choose a rate to explore the effect of volume."}
            </p>
            <div className="acq-funnel-inputs">
              <label>
                {es ? "Contactos hipotéticos" : "Hypothetical contacts"}
                <input
                  type="number"
                  min="1"
                  max="1000"
                  step="1"
                  value={volume}
                  onChange={(e) => setVolume(e.target.value)}
                  aria-describedby="funnel-volume-hint"
                />
              </label>
              <label>
                {es ? "Tasa supuesta por contacto" : "Assumed rate per contact"}
                <select
                  value={assumption}
                  onChange={(e) => setAssumption(e.target.value)}
                >
                  <option value="0.001">0.1%</option>
                  <option value="0.01">1%</option>
                  <option value="0.05">5%</option>
                  <option value="0.1">10%</option>
                  <option value="0.2">20%</option>
                </select>
              </label>
            </div>
            <small id="funnel-volume-hint">
              {es
                ? "Ingresa un número entero de 1 a 1000. Este escenario no autoriza ni recomienda contacto."
                : "Enter a whole number from 1 to 1000. This scenario does not authorize or recommend outreach."}
            </small>
            {valid ? (
              <p aria-live="polite">
                <strong>
                  {es
                    ? "Probabilidad hipotética de ≥1 resultado:"
                    : "Hypothetical chance of ≥1 outcome:"}{" "}
                  {pct(probability)}
                </strong>
                <br />
                P(≥1) = 1 − (1 − p)<sup>n</sup> · p = {pct(p)}, n = {n}
              </p>
            ) : (
              <p role="alert">
                {es
                  ? "Usa un volumen entero entre 1 y 1000."
                  : "Use a whole-number volume from 1 to 1000."}
              </p>
            )}
          </details>
          <details className="acq-funnel-evidence">
            <summary>
              {es ? "Definiciones y evidencia" : "Definitions and evidence"}
            </summary>
            <p>
              {es
                ? "Contacto único = empresa con evento de envío aceptado por el proveedor. Esto no confirma entrega a bandeja. Conversación = empresa con respuesta atribuida a ese intento; positiva = empresa con interpretación positiva. Eventos aceptados por proveedor: "
                : "Unique contact = company with a provider accepted send event. This does not confirm inbox delivery. Conversation = company with a reply attributed to that attempt; positive = company with a positive interpretation. Provider accepted send events: "}
              {count(
                data.provider_accepted_send_events,
                data.delivery_evidence === "UNKNOWN" ? "UNKNOWN" : "OBSERVED",
              )}
              .
            </p>
            <p>
              {es
                ? "Respuestas observadas / interpretadas: "
                : "Replies observed / interpreted: "}
              {count(
                data.replies_observed,
                data.replies_evidence === "UNKNOWN" ? "UNKNOWN" : "OBSERVED",
              )}
              {" / "}
              {count(
                data.interpreted_replies,
                data.replies_evidence === "UNKNOWN" ? "UNKNOWN" : "OBSERVED",
              )}
              .
            </p>
            <p>
              {es
                ? "Los datos de presencia y las confirmaciones humanas se excluyen de esta atribución."
                : "Presence data and human attestations are excluded from this attribution."}
            </p>
          </details>
        </>
      )}
      <section className="acq-panel acq-commercial-traces" aria-labelledby="commercial-traces-title">
        <h2 id="commercial-traces-title">{es ? "Seguimiento por empresa" : "Company-level follow-through"}</h2>
        <p className="acq-muted">{es
          ? "Conversaciones basadas en respuestas registradas. La calificación solo aparece cuando el mapeo de CRM está confirmado. Ventas y cobros se muestran únicamente con constancia humana y evidencia."
          : "Conversations come from recorded replies. Qualification appears only when the CRM mapping is confirmed. Won deals and collections require a human attestation with evidence."}</p>
        {traceProblem && <p role="alert">{traceProblem}</p>}
        {traces.length===0 && !traceProblem && <p className="acq-muted">{es?"Aún no hay respuestas registradas para este ciclo.":"No recorded replies are available for this cycle yet."}</p>}
        {traces.map((trace)=> <article className="acq-commercial-trace" key={`${trace.companyId}:${trace.replyId}`}>
          <h3>{trace.companyName}</h3>
          <p>{trace.contactChannels.join(", ")} · {trace.outboundAttemptCount} {es?"intentos confirmados":"confirmed attempts"}
            {trace.receivedAt ? ` · ${new Date(trace.receivedAt).toLocaleString(es?"es-MX":"en-US")}` : ` · ${es?"respuesta no observada; cobertura sin confirmar":"reply not observed; coverage unverified"}`}</p>
          <p>{es?"Referencias de envío":"Send references"}: {[...trace.intentRefs,...trace.providerReceiptRefs].join(" · ")}</p>
          {trace.contactEvidenceUrls.length>0 && <p>{es?"Evidencia de contacto":"Contact evidence"}: {trace.contactEvidenceUrls.map((url,index)=>{
            const hostname=httpsHostname(url)
            return hostname ? <span key={url}>{index>0?" · ":""}<a href={url} target="_blank" rel="noreferrer">{hostname} ↗</a></span> : null
          })}</p>}
          <p>{trace.interestSummary || (trace.replyClassification ? (es?`Respuesta: ${trace.replyClassification}`:`Reply: ${trace.replyClassification}`) : trace.replyId ? (es?"Respuesta registrada; clasificación pendiente":"Reply recorded; classification pending") : (es?"Desconocido; no hay respuesta en el registro del Engine":"Unknown; no reply in Engine ledger"))}</p>
          <ol>
            <li>{es?"Conversación":"Conversation"}: {trace.replyId ?? (es?"Desconocido · sin respuesta registrada":"Unknown · no reply recorded")}</li>
            <li>{es?"Calificación CRM":"CRM qualification"}: {trace.qualifiedProviderCompanyId
              ? (es?`Confirmada · empresa CRM ${trace.qualifiedProviderCompanyId}`:`Confirmed · CRM company ${trace.qualifiedProviderCompanyId}`)
              : (es?"Desconocida; no hay mapeo de calificación confirmado":"Unknown; no confirmed qualification mapping")}</li>
            <li>{es?"Venta ganada":"Won deal"}: {trace.wonAttestationId
              ? `${trace.wonAmount} ${trace.wonCurrency} · ${es?"constancia humana":"human attestation"}`
              : (es?"Desconocido · sin constancia de venta":"Unknown · no won attestation")}</li>
            <li>{es?"Cobrado":"Collected"}: {trace.wonAttestationId
              ? trace.collectionStage === "NOT_COLLECTED"
                ? collectionLabel(trace.collectionStage)
                : `${trace.collectedAmount} ${trace.wonCurrency} · ${collectionLabel(trace.collectionStage)}`
              : (es?"Desconocido hasta confirmar una venta ganada":"Unknown until a won deal is attested")}</li>
          </ol>
          {trace.wonEvidenceUrl && <p><a href={trace.wonEvidenceUrl} target="_blank" rel="noreferrer">{es?"Evidencia de venta":"Won evidence"} ↗</a>{trace.wonEvidenceNote?` · ${trace.wonEvidenceNote}`:""}</p>}
          {trace.receiptRefs.map((ref,index)=><p key={ref}>{es?"Comprobante":"Receipt"} {ref}{trace.receiptEvidenceUrls[index]&&<> · <a href={trace.receiptEvidenceUrls[index]} target="_blank" rel="noreferrer">{es?"Ver evidencia":"View evidence"} ↗</a></>}</p>)}
          {canAttestRevenue && trace.qualifiedProviderCompanyId && trace.replyId && !trace.wonAttestationId && <details><summary>{es?"Registrar venta ganada verificada":"Record verified won deal"}</summary>
            <form onSubmit={(event)=>void attest(event,"confirmed-win",{cycleId,companyId:trace.companyId,replyId:trace.replyId!})}>
              <label>{es?"Importe confirmado":"Confirmed amount"}<input name="amount" type="number" min="0.01" step="0.01" required/></label>
              <label>{es?"Moneda":"Currency"}<input name="currency" defaultValue="MXN" pattern="[A-Z]{3}" maxLength={3} required/></label>
              <label>{es?"Enlace HTTPS a evidencia":"HTTPS evidence link"}<input name="evidenceUrl" type="url" pattern="https://.*" required/></label>
              <label>{es?"Qué verificaste":"What you verified"}<textarea name="evidenceAttestation" minLength={10} maxLength={2000} required/></label>
              <button disabled={traceBusy}>{es?"Guardar constancia":"Save attestation"}</button>
            </form></details>}
          {canAttestRevenue && trace.wonAttestationId && trace.collectionStage!=="COLLECTED" && <details><summary>{es?"Registrar comprobante de cobro":"Record collection receipt"}</summary>
            <form onSubmit={(event)=>void attest(event,"verified-receipt",{wonAttestationId:trace.wonAttestationId!})}>
              <label>{es?"Referencia única del comprobante":"Unique receipt reference"}<input name="receiptRef" maxLength={300} required/></label>
              <label>{es?"Importe recibido":"Amount received"}<input name="amount" type="number" min="0.01" step="0.01" required/></label>
              <label>{es?"Moneda":"Currency"}<input name="currency" value={trace.wonCurrency||""} readOnly required/></label>
              <label>{es?"Enlace HTTPS al comprobante":"HTTPS receipt evidence link"}<input name="evidenceUrl" type="url" pattern="https://.*" required/></label>
              <label>{es?"Qué verificaste":"What you verified"}<textarea name="evidenceAttestation" minLength={10} maxLength={2000} required/></label>
              <button disabled={traceBusy}>{es?"Guardar cobro verificado":"Save verified collection"}</button>
            </form></details>}
        </article>)}
      </section>
    </section>
  )
}
