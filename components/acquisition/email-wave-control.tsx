"use client"

import { useEffect, useState } from "react"
import { acquisitionApi, type PortalSession } from "@/lib/acquisition-api"
import type { Locale } from "@/lib/i18n"

type Wave = Awaited<ReturnType<typeof acquisitionApi.emailWaves>>["policy"]

export function EmailWaveControl({cycleId, locale, session}: {cycleId:string; locale:Locale; session:PortalSession}) {
  const es = locale === "es"
  const [policy, setPolicy] = useState<Wave | undefined>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [revision, setRevision] = useState(0)
  const canManage = session.actor.capabilities.includes("MANAGE_CYCLE")
  useEffect(() => {
    let current = true
    async function refresh() {
      try {
        const value = await acquisitionApi.emailWaves(cycleId)
        if (current) {setPolicy(value.policy); setError("")}
      } catch {
        if (current) {setPolicy(undefined); setError(es ? "No se pudo verificar el permiso." : "Could not verify permission.")}
      }
    }
    void refresh()
    const timer = setInterval(refresh, 30_000)
    return () => {current = false; clearInterval(timer)}
  }, [cycleId, es, revision])
  async function change() {
    if (!canManage || saving || policy === undefined) return
    setSaving(true); setError("")
    try {
      if (policy?.current) {
        await acquisitionApi.stopEmailWaves(policy.id,"Management paused automated first-touch email batches.",session.csrfToken)
      } else {
        const {baseline} = await acquisitionApi.candidateContactChannelPolicy(cycleId)
        if (!baseline?.current) throw Error("mandate")
        await acquisitionApi.enableEmailWaves({
          commandId:crypto.randomUUID(),cycleId,expectedMandateId:baseline.mandateId,
          expectedPolicyHash:baseline.policyHash,expiresAt:new Date(Date.now()+30*86400000).toISOString(),
          reason:"Management authorizes governed first-touch email waves for qualified companies in this cycle.",
        },session.csrfToken)
      }
      setPolicy(undefined); setRevision(value=>value+1)
    } catch {setError(es ? "No se pudo confirmar el cambio. Actualiza y revisa el permiso vigente." : "Could not confirm the change. Refresh to check the permission.")}
    finally {setSaving(false)}
  }
  const localizedState:Record<string,string> = {
    OBSERVATION:es?"Observando respuestas de la tanda anterior":"Watching for replies from the last batch",
    WINDOW_CLOSED:es?"Fuera del horario de envío":"Outside sending hours",
    CAP_REACHED:es?"Se alcanzó el límite del ciclo":"Cycle limit reached",
    READY:es?"Lista para enviar cuando haya un borrador elegible":"Ready when an eligible draft is available",
    REVOKED:es?"Permiso revocado":"Permission revoked",
    AUTHORIZATION_EXPIRED:es?"Permiso vencido":"Permission expired",
    MANDATE_NOT_CURRENT:es?"Cambió la política del ciclo":"Cycle policy changed",
  }
  const nextSlot = policy?.nextEligibleAt && ["OBSERVATION","WINDOW_CLOSED"].includes(policy.state)
    ? new Intl.DateTimeFormat(es?"es-MX":"en-US",{timeZone:"America/Mexico_City",dateStyle:"medium",timeStyle:"short"}).format(new Date(policy.nextEligibleAt))
    : null
  return <section className="acq-panel" aria-labelledby="email-wave-title">
    <h3 id="email-wave-title">{es?"Tandas de correo":"Email batches"}</h3>
    <p>{es?"Primer contacto por correo a empresas seleccionadas, de 17:00 a 19:00 CDMX. Hasta 4 por tanda y 12 por ciclo, con 48 horas de observación entre tandas.":"First-touch email to selected companies from 17:00 to 19:00 Mexico City time. Up to 4 per batch and 12 per cycle, with 48 hours of observation between batches."}</p>
    <p role="status">{policy === undefined ? (error || (es?"Consultando permiso…":"Checking permission…"))
      : policy?.current ? (es?`Autorizadas hasta ${new Date(policy.expiresAt).toLocaleDateString("es-MX",{timeZone:"America/Mexico_City"})} · ${policy.remaining} lugares disponibles en el ciclo.`:`Authorized until ${new Date(policy.expiresAt).toLocaleDateString("en-US",{timeZone:"America/Mexico_City"})} · ${policy.remaining} cycle slots available.`)
      : (es?"Envío por tandas desactivado":"Batch sending disabled")}</p>
    {policy && localizedState[policy.state] && <p>{localizedState[policy.state]}
      {nextSlot && <> · {es?"Disponible desde":"Eligible from"} {nextSlot} CDMX</>}</p>}
    {canManage && <button type="button" disabled={saving || policy === undefined}
      onClick={()=>void change()}>{policy?.current ? (es?"Pausar envíos por tandas":"Pause batches")
        : (es?"Autorizar tandas por 30 días":"Authorize batches for 30 days")}</button>}
    {error && policy !== undefined && <p role="alert">{error}</p>}
  </section>
}
