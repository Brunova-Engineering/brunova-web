"use client"
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react"
import type { PortalSession } from "@/lib/acquisition-api"

type Piece = {
  id: string
  platform: string
  body: string
  published_url: string | null
  status: string
}
type Signal = {
  id: string
  platform: string
  summary: string
  external_url: string
  explicit_interest: number
}
type Option = { cycleId: string; accountId: string; displayName: string }
type Trace = {
  attributionId: string
  draftId: string
  interactionId: string
  accountId: string
  displayName?: string
  dealAttestationId: string | null
  dealCurrency: string | null
  dealAmount: string | null
  collectedAmount: string | null
  collectedCurrency: string | null
  nextAction: string
}
const base = "/api/acquisition/v1/presence"

type OptionRow = { cycle_id: string; account_id: string; display_name: string }
function optionRow(row: OptionRow): Option {
  return {
    cycleId: row.cycle_id,
    accountId: row.account_id,
    displayName: row.display_name,
  }
}
type TraceRow = {
  attribution_id: string
  draft_id: string
  interaction_id: string
  account_id: string
  display_name?: string
  deal_attestation_id: string | null
  deal_currency: string | null
  deal_amount: string | null
  collected_amount: string | null
  collected_currency: string | null
  next_action: string
}
function traceRow(row: TraceRow): Trace {
  return {
    attributionId: row.attribution_id,
    draftId: row.draft_id,
    interactionId: row.interaction_id,
    accountId: row.account_id,
    displayName: row.display_name,
    dealAttestationId: row.deal_attestation_id,
    dealCurrency: row.deal_currency,
    dealAmount: row.deal_amount,
    collectedAmount: row.collected_amount,
    collectedCurrency: row.collected_currency,
    nextAction: row.next_action,
  }
}
export function CommercialResults({
  session,
  drafts,
  interactions,
  es,
}: {
  session: PortalSession
  drafts: Piece[]
  interactions: Signal[]
  es: boolean
}) {
  const commands = useRef(
    new WeakMap<HTMLFormElement, { key: string; id: string }>(),
  )
  const [summary, setSummary] = useState<{
    attributed_interactions: number
    human_attested_won: number
    attested_collected_by_currency: Record<string, number>
  } | null>(null)
  const [ready, setReady] = useState(false)
  const [rows, setRows] = useState<Trace[]>([])
  const [options, setOptions] = useState<Option[]>([])
  const [more, setMore] = useState<string | null>(null)
  const [piece, setPiece] = useState("")
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [busy, setBusy] = useState(false)
  const paid = Object.entries(summary?.attested_collected_by_currency ?? {})
  const money = (value: number, currency: string) =>
    new Intl.NumberFormat(es ? "es-MX" : "en-US", {
      style: "currency",
      currency,
      currencyDisplay: "code",
    }).format(value)
  const published = drafts.filter((d) => d.status === "PUBLISHED")
  const chosen = published.find((p) => p.id === piece)
  const signals = interactions.filter(
    (i) =>
      i.explicit_interest &&
      i.platform === chosen?.platform &&
      !rows.some((r) => r.interactionId === i.id),
  )
  const canEdit = session.actor.capabilities.includes("MANAGE_PRESENCE")
  const read = useCallback(
    async (path: string) => {
      const r = await fetch(base + path, { cache: "no-store" })
      if (!r.ok)
        throw Error(
          es
            ? "No se pudo consultar Adquisición."
            : "Acquisition could not be loaded.",
        )
      return r.json()
    },
    [es],
  )
  const refresh = useCallback(async () => {
    const [history, available, totals] = await Promise.all([
      read("/attributions"),
      read("/opportunities"),
      read("/learning-summary"),
    ])
    setRows(history.items.map(traceRow))
    setOptions(available.items.map(optionRow))
    setMore(available.nextCursor ?? null)
    setSummary(totals.summary)
    setReady(true)
  }, [read])
  useEffect(() => {
    const timer = setTimeout(() => {
      void refresh().catch((e) => setError(e.message))
    }, 0)
    return () => clearTimeout(timer)
  }, [refresh])
  async function submit(
    e: FormEvent<HTMLFormElement>,
    path: string,
    extra: Record<string, unknown>,
  ) {
    e.preventDefault()
    const form = e.currentTarget
    if (busy) return
    setError("")
    setNotice("")
    setBusy(true)
    const fields = Object.fromEntries(new FormData(form))
    const option = options.find((o) => o.accountId === fields.accountId)
    const payload = {
      ...fields,
      ...extra,
      ...(option ? { cycleId: option.cycleId } : {}),
    }
    const key = JSON.stringify([path, payload])
    const previous = commands.current.get(form)
    const commandId = previous?.key === key ? previous.id : crypto.randomUUID()
    commands.current.set(form, { key, id: commandId })
    try {
      const r = await fetch(base + path, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-csrf-token": session.csrfToken,
        },
        body: JSON.stringify({ ...payload, commandId }),
      })
      if (!r.ok) {
        const data = await r.json().catch(() => ({}))
        throw Error(
          es
            ? `No se guardó el cambio. Revisa los datos y el comprobante. (${data.code || r.status})`
            : `Could not save. (${data.code || r.status})`,
        )
      }
      commands.current.delete(form)
      form.reset()
      setNotice(es ? "Registro guardado." : "Record saved.")
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error")
    } finally {
      setBusy(false)
    }
  }
  const traces = [...new Map(rows.map((r) => [r.attributionId, r])).values()]
  return (
    <section className="presence__panel presence__panel--full">
      <h2>{es ? "Del contenido al cobro" : "From content to collection"}</h2>
      {error && (
        <p role="alert">
          {error}{" "}
          <button
            onClick={() =>
              void refresh()
                .then(() => setError(""))
                .catch((e) => setError(e.message))
            }
          >
            {es ? "Reintentar" : "Retry"}
          </button>
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {ready && (
        <>
          <p>
            {es ? "Conversaciones vinculadas" : "Linked conversations"} ·{" "}
            {summary?.attributed_interactions ?? 0}　
            {es ? "Ventas confirmadas" : "Confirmed deals"} ·{" "}
            {summary?.human_attested_won ?? 0}
          </p>
          <strong>
            {paid.length
              ? paid.map(([c, v]) => money(v, c)).join(" · ")
              : es
                ? "Aún no hay cobros con comprobante"
                : "No collections with receipts yet"}
          </strong>
        </>
      )}
      {ready &&
        canEdit &&
        published.length > 0 &&
        interactions.some((i) => i.explicit_interest) && (
          <details>
            <summary>
              {es ? "Vincular una conversación" : "Link a conversation"}
            </summary>
            <form
              onSubmit={(e) =>
                void submit(e, "/intent-to-opportunity", {
                  draftId: piece,
                  explicitInterest: true,
                })
              }
            >
              <label>
                {es ? "Publicación" : "Publication"}
                <select
                  required
                  value={piece}
                  onChange={(e) => setPiece(e.target.value)}
                >
                  <option value="">
                    {es ? "Elige una pieza" : "Select a piece"}
                  </option>
                  {published.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.platform} · {d.body.slice(0, 85)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {es
                  ? "Conversación con interés explícito"
                  : "Conversation with explicit interest"}
                <select
                  required
                  name="interactionId"
                  defaultValue=""
                  key={piece}
                >
                  <option value="">—</option>
                  {signals.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.summary}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {es ? "Oportunidad en Adquisición" : "Acquisition opportunity"}
                <select required name="accountId" defaultValue="">
                  <option value="">—</option>
                  {options.map((o) => (
                    <option key={o.accountId} value={o.accountId}>
                      {o.displayName}
                    </option>
                  ))}
                </select>
              </label>
              {more && (
                <button
                  type="button"
                  onClick={() =>
                    void read(
                      "/opportunities?after=" + encodeURIComponent(more),
                    )
                      .then((next) => {
                        setOptions([...options, ...next.items.map(optionRow)])
                        setMore(next.nextCursor ?? null)
                      })
                      .catch((e) => setError(e.message))
                  }
                >
                  {es ? "Ver más oportunidades" : "More opportunities"}
                </button>
              )}
              {!options.length && (
                <p>
                  {es
                    ? "Adquisición aún no tiene una oportunidad calificada disponible."
                    : "Acquisition has no qualified opportunity available."}
                </p>
              )}
              <label>
                {es
                  ? "¿Cómo verificaste que corresponde a esta publicación?"
                  : "How did you verify the link?"}
                <textarea
                  name="relationAttestation"
                  required
                  minLength={10}
                  maxLength={1000}
                />
              </label>
              <button disabled={busy || !signals.length || !options.length}>
                {es ? "Vincular oportunidad" : "Link opportunity"}
              </button>
            </form>
          </details>
        )}
      {!published.length && (
        <p>
          {es
            ? "El seguimiento empieza al registrar el enlace de una publicación y una conversación con interés."
            : "Tracking starts with a published link and a conversation showing interest."}
        </p>
      )}
      {traces.map((row) => (
        <article key={row.attributionId} className="presence__row">
          <h3>
            {row.displayName ||
              options.find((o) => o.accountId === row.accountId)?.displayName ||
              (es ? "Oportunidad vinculada" : "Linked opportunity")}
          </h3>
          <p>
            {row.dealAttestationId
              ? es
                ? "Venta confirmada"
                : "Confirmed deal"
              : es
                ? "Conversación vinculada"
                : "Conversation linked"}
            {row.dealCurrency &&
              " · " + money(Number(row.dealAmount), row.dealCurrency)}
          </p>
          {drafts.find((d) => d.id === row.draftId)?.published_url && (
            <a
              href={drafts.find((d) => d.id === row.draftId)!.published_url!}
              target="_blank"
              rel="noreferrer"
            >
              {es ? "Ver publicación de origen" : "View attributed post"} ↗
            </a>
          )}
          {row.collectedCurrency && (
            <p>
              {es ? "Cobrado con comprobante" : "Collected with receipt"} ·{" "}
              {money(Number(row.collectedAmount), row.collectedCurrency)}
            </p>
          )}
          {canEdit && row.nextAction !== "ATTRIBUTION_COMPLETE" && (
            <details>
              <summary>
                {row.dealAttestationId
                  ? es
                    ? "Registrar cobro recibido"
                    : "Record collection"
                  : es
                    ? "Confirmar venta ganada"
                    : "Confirm won deal"}
              </summary>
              <form
                onSubmit={(e) =>
                  void submit(
                    e,
                    row.dealAttestationId
                      ? "/verified-receipt"
                      : "/confirmed-win",
                    row.dealAttestationId
                      ? { dealAttestationId: row.dealAttestationId }
                      : { attributionId: row.attributionId },
                  )
                }
              >
                {row.dealAttestationId && (
                  <label>
                    {es
                      ? "Folio único del comprobante"
                      : "Unique receipt reference"}
                    <input name="receiptRef" required maxLength={180} />
                  </label>
                )}
                <label>
                  {es ? "Importe" : "Amount"}
                  <input
                    type="number"
                    name="amount"
                    min="0.01"
                    step="0.01"
                    required
                  />
                </label>
                <label>
                  {es ? "Moneda" : "Currency"}
                  <input
                    name="currency"
                    defaultValue={row.dealCurrency || "MXN"}
                    readOnly={!!row.dealCurrency}
                    pattern="[A-Z]{3}"
                    maxLength={3}
                    required
                  />
                </label>
                <label>
                  {es ? "Enlace al comprobante" : "Evidence link"}
                  <input
                    type="url"
                    pattern="https://.*"
                    name="evidenceUrl"
                    required
                  />
                </label>
                <label>
                  {es ? "Qué verificaste" : "What you verified"}
                  <textarea
                    name="evidenceAttestation"
                    minLength={10}
                    maxLength={1000}
                    required
                  />
                </label>
                <button disabled={busy}>
                  {es ? "Guardar verificación" : "Save verification"}
                </button>
              </form>
            </details>
          )}
        </article>
      ))}
    </section>
  )
}
