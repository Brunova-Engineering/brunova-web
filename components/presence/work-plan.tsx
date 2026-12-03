"use client"

import { useEffect, useId, useRef, useState } from "react"
import type { Locale } from "@/lib/i18n"
import { useDraftMemory } from "./manual-entry"

export const workSteps = [
  {
    key: "RESEARCH",
    es: "Investigar",
    en: "Research",
    esDetail: "Buscar temas útiles y comprobar las fuentes.",
    enDetail: "Find useful topics and verify sources.",
  },
  {
    key: "ADAPT",
    es: "Crear para cada red",
    en: "Create for each channel",
    esDetail: "Preparar textos y archivos propios para cada formato.",
    enDetail: "Prepare original copy and assets for each format.",
  },
  {
    key: "REVIEW",
    es: "Revisar",
    en: "Review",
    esDetail: "Poner las piezas ante Natalia para que apruebe o pida cambios.",
    enDetail: "Put work before Natalia to approve or request changes.",
  },
  {
    key: "PUBLISH",
    es: "Publicar",
    en: "Publish",
    esDetail: "Coordinar la publicación autorizada y guardar el enlace real.",
    enDetail: "Coordinate authorized publication and record its real link.",
  },
  {
    key: "LEARN",
    es: "Aprender",
    en: "Learn",
    esDetail: "Observar resultados y conversaciones para decidir qué sigue.",
    enDetail: "Observe results and conversations to decide what follows.",
  },
] as const
export type WorkStep = (typeof workSteps)[number]["key"]
export type Brief = {
  audience: string
  offer: string
  objective: string
  channels: string[]
  weeklyTarget: number
  requireVisual: boolean
}
export type WorkPlan = {
  brief?: Brief
  version: number
  order: WorkStep[]
  updatedAt: string | null
  actor: string | null
}
const defaults = workSteps.map((step) => step.key)

type PlanEdit = { base: WorkPlan; order: WorkStep[]; brief?: Brief }
type SaveAttempt = { key: string; commandId: string }
type PlanDraft = {
  edit: PlanEdit
  attempt: SaveAttempt | null
  conflicted: boolean
  readback?: WorkPlan
}
class WorkPlanSaveError extends Error {}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const copyBrief = (brief?: Brief) =>
  brief ? { ...brief, channels: [...brief.channels] } : undefined
const startEdit = (plan: WorkPlan): PlanEdit => ({
  base: { ...plan, order: [...plan.order], brief: copyBrief(plan.brief) },
  order: [...plan.order],
  brief: copyBrief(plan.brief),
})

/** Rebase only fields the person changed; retain other people's newer fields. */
export function mergeWorkPlanEdit(edit: PlanEdit, latest: WorkPlan): PlanEdit {
  const brief = copyBrief(latest.brief)
  if (brief && edit.brief && edit.base.brief) {
    const local = edit.brief
    const base = edit.base.brief
    for (const key of ["audience", "offer", "objective"] as const)
      if (local[key] !== base[key]) brief[key] = local[key]
    if (!same(local.channels, base.channels))
      brief.channels = [...local.channels]
    if (local.weeklyTarget !== base.weeklyTarget)
      brief.weeklyTarget = local.weeklyTarget
    if (local.requireVisual !== base.requireVisual)
      brief.requireVisual = local.requireVisual
  }
  return {
    base: startEdit(latest).base,
    order: same(edit.order, edit.base.order)
      ? [...latest.order]
      : [...edit.order],
    brief: edit.brief && !edit.base.brief ? copyBrief(edit.brief) : brief,
  }
}

function validPlan(value: unknown): value is WorkPlan {
  if (!value || typeof value !== "object") return false
  const plan = value as WorkPlan
  const brief = plan.brief
  return (
    Number.isInteger(plan.version) &&
    plan.version >= 0 &&
    Array.isArray(plan.order) &&
    plan.order.length === defaults.length &&
    new Set(plan.order).size === defaults.length &&
    plan.order.every((step) => defaults.includes(step)) &&
    (!brief ||
      (typeof brief.audience === "string" &&
        typeof brief.offer === "string" &&
        typeof brief.objective === "string" &&
        Array.isArray(brief.channels) &&
        brief.channels.every((channel) => typeof channel === "string") &&
        Number.isInteger(brief.weeklyTarget) &&
        typeof brief.requireVisual === "boolean"))
  )
}

export function moveWorkStep(
  order: WorkStep[],
  moving: WorkStep,
  before: WorkStep,
) {
  if (moving === before || !order.includes(moving) || !order.includes(before))
    return order
  const next = order.filter((key) => key !== moving)
  next.splice(next.indexOf(before), 0, moving)
  return next
}

export function PresenceWorkPlan({
  locale,
  plan,
  canManage,
  csrf,
  onSaved,
  onEditingChange,
}: {
  locale: Locale
  plan?: WorkPlan
  canManage: boolean
  csrf: string
  onSaved: () => Promise<void>
  onEditingChange?: (editing: boolean) => void
}) {
  const es = locale === "es"
  const titleId = useId()
  const title = useRef<HTMLHeadingElement>(null)
  const memory = useDraftMemory<PlanDraft>("work-plan")
  const [initial] = useState(() => memory.read())
  const [edit, setEdit] = useState<PlanEdit | null>(initial?.edit ?? null)
  const [readback, setReadback] = useState<WorkPlan | undefined>(
    initial?.readback,
  )
  const [dragged, setDragged] = useState<WorkStep | null>(null)
  const [saving, setSaving] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const [conflicted, setConflicted] = useState(initial?.conflicted ?? false)
  const inFlight = useRef(false)
  const mounted = useRef(true)
  const attempt = useRef<SaveAttempt | null>(initial?.attempt ?? null)
  const current =
    readback && readback.version > (plan?.version ?? -1) ? readback : plan
  const order = edit?.order ?? current?.order ?? defaults
  const brief = edit ? edit.brief : current?.brief
  const base = edit?.base ?? current
  const changed =
    !!edit && (!same(brief, base?.brief) || !same(order, base?.order))
  const conflict =
    !!edit && (conflicted || current?.version !== edit.base.version)
  const editing = edit !== null || saving
  useEffect(() => {
    onEditingChange?.(editing)
  }, [editing, onEditingChange])
  useEffect(() => {
    if (edit)
      memory.write({ edit, readback, conflicted, attempt: attempt.current })
  }, [edit, readback, conflicted, saving, memory])
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      onEditingChange?.(false)
    }
  }, [onEditingChange])

  function update(changes: Partial<Pick<PlanEdit, "order" | "brief">>) {
    if (!current || !canManage || saving) return
    setEdit((previous) => ({ ...(previous ?? startEdit(current)), ...changes }))
    setMessage("")
    setError("")
  }
  function cancel() {
    if (inFlight.current) return
    memory.clear()
    setEdit(null)
    setConflicted(false)
    setError("")
    setMessage("")
    setDragged(null)
    attempt.current = null
    title.current?.focus()
  }
  async function refresh() {
    setRefreshing(true)
    setError("")
    try {
      const response = await fetch("/api/presence/v1/work_plan", {
        cache: "no-store",
      })
      const latest: unknown = await response.json()
      if (!response.ok || !validPlan(latest)) throw Error()
      setReadback(latest)
    } catch {
      setError(
        es
          ? "No pudimos consultar la versión guardada. Tus ajustes siguen aquí; vuelve a intentarlo."
          : "We could not load the saved version. Your changes are still here; please retry.",
      )
    } finally {
      setRefreshing(false)
    }
  }
  async function publish() {
    if (!base || !changed || conflict || inFlight.current || !canManage) return
    inFlight.current = true
    setSaving(true)
    setMessage("")
    setError("")
    const submittedBrief = brief
      ? {
          ...brief,
          audience: brief.audience.trim(),
          offer: brief.offer.trim(),
          objective: brief.objective.trim(),
        }
      : undefined
    const payload = {
      expectedVersion: base.version,
      order,
      brief: submittedBrief,
    }
    const key = JSON.stringify(payload)
    if (attempt.current?.key !== key)
      attempt.current = { key, commandId: crypto.randomUUID() }
    const submittedEdit = edit!
    const submittedAttempt = attempt.current
    // Store the exact retry before yielding, including a tab left mid-request.
    memory.write({
      edit: submittedEdit,
      readback,
      conflicted,
      attempt: submittedAttempt,
    })
    try {
      const response = await fetch("/api/presence/v1/work_plan", {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({
          ...payload,
          commandId: submittedAttempt.commandId,
        }),
      })
      const receipt = await response.json().catch(() => null)
      if (!response.ok) {
        if (
          response.status === 409 ||
          receipt?.code === "WORK_PLAN_VERSION_CONFLICT"
        ) {
          setConflicted(true)
          await refresh()
          return
        }
        throw new WorkPlanSaveError(
          response.status === 401 || response.status === 403
            ? es
              ? "Tu sesión o permiso cambió. Vuelve a entrar antes de guardar; tus ajustes siguen aquí."
              : "Your session or permission changed. Sign in again before saving; your changes are still here."
            : response.status === 400
              ? es
                ? "Revisa el público, la oferta, los canales y el número de piezas. No se guardó el cambio."
                : "Check the audience, offer, channels and number of pieces. Nothing was saved."
              : es
                ? "No pudimos confirmar el guardado. Tus ajustes siguen aquí; vuelve a intentarlo."
                : "We could not confirm the save. Your changes are still here; please retry.",
        )
      }
      if (
        !Number.isInteger(receipt?.version) ||
        receipt.version !== base.version + 1
      )
        throw new WorkPlanSaveError(
          es
            ? "No pudimos confirmar el guardado. Tus ajustes siguen aquí; vuelve a intentarlo."
            : "We could not confirm the save. Your changes are still here; please retry.",
        )
      const retained = memory.read()
      if (
        !retained ||
        (same(retained.edit, submittedEdit) &&
          retained.attempt?.commandId === submittedAttempt.commandId)
      )
        memory.clear()
      if (mounted.current) {
        setReadback({
          ...base,
          ...receipt,
          order: [...order],
          brief: copyBrief(submittedBrief),
        })
        setEdit(null)
        setConflicted(false)
        attempt.current = null
        setMessage(
          es
            ? "Dirección creativa guardada para la siguiente sesión."
            : "Creative direction saved for the next session.",
        )
      }
      try {
        await onSaved()
      } catch {
        if (mounted.current)
          setError(
            es
              ? "La dirección creativa sí se guardó. No pudimos actualizar el resto de la vista."
              : "Creative direction was saved. We could not refresh the rest of the view.",
          )
      }
    } catch (error) {
      if (mounted.current)
        setError(
          error instanceof WorkPlanSaveError
            ? error.message
            : es
              ? "No pudimos confirmar el guardado. Tus ajustes siguen aquí; vuelve a intentarlo."
              : "We could not confirm the save. Your changes are still here; please retry.",
        )
    } finally {
      inFlight.current = false
      if (mounted.current) setSaving(false)
    }
  }
  return (
    <section
      className="presence__panel presence__panel--full presence__plan"
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key === "Escape" && edit && !saving) {
          event.stopPropagation()
          cancel()
        }
      }}
    >
      <div className="presence__plan-heading">
        <div>
          <p className="presence__eyebrow">
            {es ? "PLAN DE TRABAJO" : "WORK PLAN"}
          </p>
          <h2 id={titleId} ref={title} tabIndex={-1}>
            {es ? "Público y oferta" : "Choose what comes first"}
          </h2>
          <p className="presence__muted">
            {es
              ? "Estos ajustes guían las ideas que recibirás en la próxima sesión."
              : "Reorder the five priorities. The Engine uses this order on its next run; Natalia keeps review and publication decisions."}
          </p>
        </div>
        <span className="presence__plan-version">
          {base?.version
            ? `${es ? "Versión" : "Version"} ${base.version}`
            : es
              ? "Orden inicial"
              : "Initial order"}
        </span>
      </div>
      {brief && (
        <fieldset
          disabled={!canManage || saving}
          className="presence__strategy"
        >
          <label>
            {es ? "¿A quién queremos llegar?" : "Who are we trying to reach?"}
            <textarea
              value={brief.audience}
              maxLength={400}
              onChange={(e) =>
                update({ brief: { ...brief, audience: e.target.value } })
              }
            />
          </label>
          <label>
            {es ? "¿Qué ofrecemos?" : "What can we offer?"}
            <textarea
              value={brief.offer}
              maxLength={400}
              onChange={(e) =>
                update({ brief: { ...brief, offer: e.target.value } })
              }
            />
          </label>
          <label>
            {es
              ? "¿Qué queremos que haga esa persona?"
              : "What should the reader do?"}
            <input
              value={brief.objective}
              maxLength={250}
              onChange={(e) =>
                update({ brief: { ...brief, objective: e.target.value } })
              }
            />
          </label>
          <details>
            <summary>
              {es
                ? "Canales, ritmo y requisitos"
                : "Channels, pace and requirements"}
            </summary>
            {["LINKEDIN", "INSTAGRAM", "FACEBOOK", "TIKTOK"].map((channel) => (
              <label key={channel}>
                <input
                  type="checkbox"
                  checked={brief.channels.includes(channel)}
                  onChange={(e) =>
                    update({
                      brief: {
                        ...brief,
                        channels: e.target.checked
                          ? [...brief.channels, channel]
                          : brief.channels.filter((c) => c !== channel),
                      },
                    })
                  }
                />
                {channel}
              </label>
            ))}
            <label>
              {es
                ? "Máximo de piezas nuevas cada siete días"
                : "Maximum new pieces per seven days"}
              <input
                type="number"
                min={1}
                max={14}
                value={brief.weeklyTarget}
                onChange={(e) =>
                  update({
                    brief: { ...brief, weeklyTarget: Number(e.target.value) },
                  })
                }
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={brief.requireVisual}
                onChange={(e) =>
                  update({
                    brief: { ...brief, requireVisual: e.target.checked },
                  })
                }
              />
              {es
                ? "Exigir material visual para publicar"
                : "Require visual assets for publication"}
            </label>
          </details>
        </fieldset>
      )}
      <details>
        <summary>
          {es ? "Orden de trabajo del equipo" : "Team work order"}
        </summary>
        <ol className="presence__steps presence__steps--editable">
          {order.map((key, index) => {
            const step = workSteps.find((item) => item.key === key)!
            return (
              <li
                key={key}
                draggable={canManage && !!current && !saving}
                onDragStart={() => setDragged(key)}
                onDragEnd={() => setDragged(null)}
                onDragOver={(event) => {
                  if (canManage && !saving) event.preventDefault()
                }}
                onDrop={(event) => {
                  event.preventDefault()
                  if (dragged)
                    update({ order: moveWorkStep(order, dragged, key) })
                  setDragged(null)
                }}
              >
                <span className="presence__step-number">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <strong>{es ? step.es : step.en}</strong>
                <p>{es ? step.esDetail : step.enDetail}</p>
                {canManage && (
                  <div className="presence__step-controls">
                    <button
                      type="button"
                      disabled={saving || !current || index === 0}
                      onClick={() =>
                        update({
                          order: moveWorkStep(order, key, order[index - 1]!),
                        })
                      }
                      aria-label={`${es ? "Subir" : "Move up"} ${es ? step.es : step.en}`}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={
                        saving || !current || index === order.length - 1
                      }
                      onClick={() =>
                        update({
                          order: moveWorkStep(order, order[index + 1]!, key),
                        })
                      }
                      aria-label={`${es ? "Bajar" : "Move down"} ${es ? step.es : step.en}`}
                    >
                      ↓
                    </button>
                  </div>
                )}
              </li>
            )
          })}
        </ol>
      </details>
      {conflict && (
        <div className="presence__error" role="alert">
          <strong>
            {es
              ? "La dirección creativa cambió en otra ventana."
              : "Creative direction changed in another window."}
          </strong>
          <p>
            {es
              ? "Tus ajustes siguen aquí. Compara la versión guardada antes de continuar."
              : "Your changes are still here. Compare the saved version before continuing."}
          </p>
          {current && current.version !== base?.version ? (
            <>
              <h3>
                {es
                  ? `Versión guardada ${current.version}`
                  : `Saved version ${current.version}`}
              </h3>
              {current.brief && (
                <dl>
                  <dt>{es ? "Público" : "Audience"}</dt>
                  <dd>{current.brief.audience}</dd>
                  <dt>{es ? "Oferta" : "Offer"}</dt>
                  <dd>{current.brief.offer}</dd>
                  <dt>{es ? "Objetivo" : "Objective"}</dt>
                  <dd>{current.brief.objective}</dd>
                  <dt>{es ? "Canales" : "Channels"}</dt>
                  <dd>{current.brief.channels.join(" · ")}</dd>
                  <dt>
                    {es ? "Piezas por siete días" : "Pieces per seven days"}
                  </dt>
                  <dd>{current.brief.weeklyTarget}</dd>
                  <dt>{es ? "Requiere material visual" : "Visual required"}</dt>
                  <dd>
                    {current.brief.requireVisual ? (es ? "Sí" : "Yes") : "No"}
                  </dd>
                </dl>
              )}
              <p>
                {current.order
                  .map((key) => {
                    const step = workSteps.find((item) => item.key === key)!
                    return es ? step.es : step.en
                  })
                  .join(" → ")}
              </p>
              <p>
                {es
                  ? "Al combinar, tus campos modificados prevalecen. Los demás conservan la versión guardada."
                  : "When combining, your edited fields take priority. Other fields keep the saved version."}
              </p>
              <button
                type="button"
                disabled={saving || !canManage}
                onClick={() => {
                  if (edit) setEdit(mergeWorkPlanEdit(edit, current))
                  setConflicted(false)
                  setError("")
                  attempt.current = null
                }}
              >
                {es
                  ? "Combinar mis cambios y continuar"
                  : "Combine my changes and continue"}
              </button>
              <button type="button" disabled={saving} onClick={cancel}>
                {es ? "Usar la versión guardada" : "Use the saved version"}
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void refresh()}
            >
              {refreshing
                ? es
                  ? "Consultando…"
                  : "Loading…"
                : es
                  ? "Ver versión guardada"
                  : "See saved version"}
            </button>
          )}
        </div>
      )}
      {canManage && (
        <div className="presence__plan-footer">
          <p className="presence__muted">
            {es
              ? "Los cambios guiarán la siguiente sesión. No publican contenido en redes."
              : "Drag the cards or use the arrows. Save the order with Save creative direction."}
          </p>
          <button
            type="button"
            onClick={() => void publish()}
            disabled={
              !changed ||
              saving ||
              conflict ||
              !base ||
              (!!brief &&
                (!brief.audience.trim() ||
                  !brief.offer.trim() ||
                  !brief.objective.trim() ||
                  !brief.channels.length ||
                  !Number.isInteger(brief.weeklyTarget) ||
                  brief.weeklyTarget < 1 ||
                  brief.weeklyTarget > 14))
            }
          >
            {saving
              ? es
                ? "Guardando…"
                : "Saving…"
              : es
                ? "Guardar dirección creativa"
                : "Save creative direction"}
          </button>
          {edit && (
            <button type="button" disabled={saving} onClick={cancel}>
              {es ? "Cancelar cambios" : "Cancel changes"}
            </button>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="presence__plan-message">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="presence__plan-message">
          {message}
        </p>
      )}
    </section>
  )
}
