"use client"

import { useState } from "react"
import type { Locale } from "@/lib/i18n"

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
}: {
  locale: Locale
  plan?: WorkPlan
  canManage: boolean
  csrf: string
  onSaved: () => Promise<void>
}) {
  const es = locale === "es"
  const [order, setOrder] = useState<WorkStep[]>(plan?.order ?? defaults)
  const [brief, setBrief] = useState(plan?.brief)
  const [dragged, setDragged] = useState<WorkStep | null>(null)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState("")
  const changed =
    JSON.stringify(brief) !== JSON.stringify(plan?.brief) ||
    order.some((key, index) => key !== (plan?.order ?? defaults)[index])
  async function publish() {
    if (!plan || !changed || saving) return
    setSaving(true)
    setMessage("")
    try {
      const response = await fetch("/api/presence/v1/work_plan", {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({
          commandId: crypto.randomUUID(),
          expectedVersion: plan.version,
          order,
          brief,
        }),
      })
      if (!response.ok)
        throw Error(
          response.status === 400 || response.status === 409
            ? es
              ? "El plan cambió en otra ventana. Actualiza la página y vuelve a ordenarlo."
              : "The plan changed elsewhere. Refresh and reorder it."
            : es
              ? "No se pudo publicar el plan. Intenta de nuevo."
              : "Could not publish the plan. Please retry.",
        )
      await onSaved()
      setMessage(
        es
          ? "Dirección creativa guardada para la siguiente sesión."
          : "Creative direction saved for the next session.",
      )
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Error")
    } finally {
      setSaving(false)
    }
  }
  return (
    <section
      className="presence__panel presence__panel--full presence__plan"
      aria-labelledby="presence-plan-title"
    >
      <div className="presence__plan-heading">
        <div>
          <p className="presence__eyebrow">
            {es ? "PLAN DE TRABAJO" : "WORK PLAN"}
          </p>
          <h2 id="presence-plan-title">
            {es ? "Público y oferta" : "Choose what comes first"}
          </h2>
          <p className="presence__muted">
            {es
              ? "Estos ajustes guían las ideas que recibirás en la próxima sesión."
              : "Reorder the five priorities. The Engine uses this order on its next run; Natalia keeps review and publication decisions."}
          </p>
        </div>
        <span className="presence__plan-version">
          {plan?.version
            ? `${es ? "Versión" : "Version"} ${plan.version}`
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
              onChange={(e) => setBrief({ ...brief, audience: e.target.value })}
            />
          </label>
          <label>
            {es ? "¿Qué ofrecemos?" : "What can we offer?"}
            <textarea
              value={brief.offer}
              maxLength={400}
              onChange={(e) => setBrief({ ...brief, offer: e.target.value })}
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
                setBrief({ ...brief, objective: e.target.value })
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
                    setBrief({
                      ...brief,
                      channels: e.target.checked
                        ? [...brief.channels, channel]
                        : brief.channels.filter((c) => c !== channel),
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
                  setBrief({ ...brief, weeklyTarget: Number(e.target.value) })
                }
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={brief.requireVisual}
                onChange={(e) =>
                  setBrief({ ...brief, requireVisual: e.target.checked })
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
                draggable={canManage}
                onDragStart={() => setDragged(key)}
                onDragEnd={() => setDragged(null)}
                onDragOver={(event) => {
                  if (canManage) event.preventDefault()
                }}
                onDrop={(event) => {
                  event.preventDefault()
                  if (dragged) setOrder(moveWorkStep(order, dragged, key))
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
                      disabled={index === 0}
                      onClick={() =>
                        setOrder(moveWorkStep(order, key, order[index - 1]!))
                      }
                      aria-label={`${es ? "Subir" : "Move up"} ${es ? step.es : step.en}`}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={index === order.length - 1}
                      onClick={() =>
                        setOrder(moveWorkStep(order, order[index + 1]!, key))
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
              !plan ||
              (!!brief &&
                (!brief.audience.trim() ||
                  !brief.offer.trim() ||
                  !brief.objective.trim() ||
                  !brief.channels.length ||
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
        </div>
      )}
      {message && (
        <p role="status" className="presence__plan-message">
          {message}
        </p>
      )}
    </section>
  )
}
