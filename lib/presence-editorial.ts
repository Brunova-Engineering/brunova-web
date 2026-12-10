import { z } from "zod"
import { editorialHeaders } from "./editorial-client-access"

export const fieldKeys = [
  "audience",
  "pain",
  "offer",
  "differentiator",
  "objective",
  "priority",
  "role",
  "topics",
  "voice",
  "formats",
  "language",
  "cadence",
  "cta",
  "success",
  "boundaries",
] as const
export type DirectionField = (typeof fieldKeys)[number]
export type DirectionFields = Record<DirectionField, string>
export const fieldNames: Record<DirectionField, string> = {
  audience: "Público",
  offer: "Oferta",
  objective: "Objetivo",
  pain: "Problema que resolvemos",
  differentiator: "Por qué elegirnos",
  priority: "Prioridad",
  role: "Papel de esta red",
  topics: "Temas que queremos trabajar",
  voice: "Cómo queremos sonar",
  formats: "Formatos",
  language: "Idioma y región",
  cadence: "Ritmo sostenible",
  cta: "Acción que invitamos a dar",
  success: "Qué cuenta como éxito",
  boundaries: "Lo que evitamos",
}
export const emptyDirection = () =>
  Object.fromEntries(fieldKeys.map((key) => [key, ""])) as DirectionFields
export const suggestionSchema = z.object({
  field: z.enum([...fieldKeys, "none"]),
  text: z.string().max(1200),
  reason: z.string().max(400),
})
export type EditorialSuggestion = z.infer<typeof suggestionSchema>
export const answerSchema = z.object({
  reply: z.string().trim().min(1).max(6000),
  suggestion: suggestionSchema,
  baseline: z.string().max(1200).optional(),
})
export const turnSchema = z.object({
  id: z.string().optional(),
  actor: z.string().optional(),
  createdAt: z.string().optional(),
  role: z.enum(["user", "assistant"]),
  content: z.string().max(6000),
  suggestion: suggestionSchema.optional(),
  baseline: z.string().max(1200).optional(),
  accepted: z.boolean().optional(),
  dismissed: z.boolean().optional(),
})
export type EditorialTurn = z.infer<typeof turnSchema>
export function readHistory(raw: string | null): EditorialTurn[] {
  try {
    const parsed = z.array(turnSchema).safeParse(JSON.parse(raw || "[]"))
    return parsed.success ? parsed.data.slice(-40) : []
  } catch {
    return []
  }
}
export function readDirections(
  raw: string | null,
): Record<string, DirectionFields> {
  try {
    const parsed = z
      .record(
        z.string(),
        z.object({
          audience: z.string().max(1200),
          offer: z.string().max(1200),
          objective: z.string().max(1200),
          ...Object.fromEntries(
            fieldKeys
              .filter(
                (key) => !["audience", "offer", "objective"].includes(key),
              )
              .map((key) => [key, z.string().max(1200).default("")]),
          ),
        }),
      )
      .safeParse(JSON.parse(raw || "{}"))
    return parsed.success
      ? Object.fromEntries(
          Object.entries(parsed.data).map(([key, value]) => [
            key,
            { ...emptyDirection(), ...value },
          ]),
        )
      : {}
  } catch {
    return {}
  }
}
export function conversationWindow(turns: EditorialTurn[]) {
  return turns
    .slice(-12)
    .map(({ role, content }) => ({ role, content: content.slice(0, 3000) }))
}
export function suggestionIsCurrent(baseline: string, current: string) {
  return baseline === current
}
export function errorMessage(code: string) {
  return (
    (
      {
        KEY_REQUIRED: "La conexión aún no está lista. Tu idea sigue aquí.",
        KEY_INVALID: "La conexión necesita revisarse. Conservé tu mensaje.",
        RATE_LIMITED:
          "Hay otra respuesta en camino. Espera un momento y vuelve a intentar.",
        TIMEOUT:
          "La respuesta tardó más de lo esperado. Puedes reintentar sin perder tu idea.",
        INVALID_INPUT: "Acorta un poco el mensaje para continuar.",
        INPUT_TOO_LARGE: "Esta conversación necesita un mensaje más breve.",
        INVALID_RESPONSE:
          "La propuesta no llegó completa. Tu texto está intacto; vuelve a intentar.",
        MEMORY_UNAVAILABLE:
          "No se pudo conectar con la memoria compartida. Conservamos tu idea para volver a intentar.",
      } as Record<string, string>
    )[code] || "No pude conectar. Tu texto sigue aquí; vuelve a intentar."
  )
}
const pendingEditorial = new Map<string, string>()
export async function requestEditorial(
  body: Record<string, unknown>,
  signal: AbortSignal,
) {
  const fingerprint = JSON.stringify(body),
    commandId = pendingEditorial.get(fingerprint) || crypto.randomUUID()
  pendingEditorial.set(fingerprint, commandId)
  if (pendingEditorial.size > 40)
    pendingEditorial.delete(pendingEditorial.keys().next().value!)
  const response = await fetch("/api/local-assistant", {
    method: "POST",
    headers: editorialHeaders(),
    body: JSON.stringify({ ...body, commandId }),
    signal,
  })
  let data
  try {
    data = await response.json()
  } catch {
    throw Error(errorMessage("INVALID_RESPONSE"))
  }
  if (!response.ok) {
    if (response.status < 500) pendingEditorial.delete(fingerprint)
    throw Error(errorMessage(data.code))
  }
  const parsed = answerSchema.safeParse(data)
  if (!parsed.success) throw Error(errorMessage("INVALID_RESPONSE"))
  pendingEditorial.delete(fingerprint)
  return parsed.data
}
