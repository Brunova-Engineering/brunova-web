import type { DirectionField } from "./presence-editorial"

export const guidedFields = [
  "priority",
  "language",
  "formats",
  "cadence",
  "voice",
  "topics",
  "success",
  "cta",
] as const
export function isGuidedField(field: DirectionField) {
  return (guidedFields as readonly string[]).includes(field)
}
export const choiceSeparator = " · "
export const splitChoices = (value: string) =>
  value
    .split(choiceSeparator)
    .map((part) => part.trim())
    .filter(Boolean)
export const formatChoices: Record<string, string[]> = {
  LINKEDIN: [
    "Carrusel",
    "Publicación con imagen",
    "Video explicativo",
    "Texto corto",
    "Encuesta",
  ],
  INSTAGRAM: ["Reel", "Carrusel", "Historia", "Imagen"],
  TIKTOK: [
    "Demostración",
    "Comparación visual",
    "Historia en primera persona",
    "Respuesta en video",
  ],
  FACEBOOK: [
    "Video breve",
    "Imagen con contexto",
    "Guía visual",
    "Pregunta a la comunidad",
  ],
}
export const topicChoices = [
  "Trabajo manual repetido",
  "Sistemas desconectados",
  "Datos confiables",
  "IA con revisión humana",
  "Finanzas y documentos",
  "Recuperación ante fallos",
  "Demostraciones prácticas",
]
export const voiceChoices = [
  "Directo",
  "Cercano",
  "Preciso",
  "Visual",
  "Ágil",
  "Ingenioso",
  "Didáctico",
  "Conversacional",
]
export const cadenceChoices = [
  "1 publicación por semana",
  "2 publicaciones por semana",
  "3 publicaciones por semana",
  "Sólo cuando haya una buena pieza",
]
export const successChoices = [
  "Conversaciones de diagnóstico",
  "Consultas relevantes",
  "Mensajes con intención",
  "Visitas al sitio",
  "Visitas al perfil",
  "Comentarios útiles",
  "Guardados",
  "Compartidos",
  "Retención del video",
]
export const ctaChoices = [
  "Cuéntanos tu caso",
  "Conversemos sobre un diagnóstico",
  "Guárdalo para después",
  "Compártelo con tu equipo",
  "Conoce Brunova desde el perfil",
  "Responde una pregunta",
]

export function choicesFor(field: DirectionField, channel: string) {
  switch (field) {
    case "priority":
      return ["Alta", "Normal", "Baja"]
    case "formats":
      return formatChoices[channel.toUpperCase()] || formatChoices.LINKEDIN!
    case "cadence":
      return cadenceChoices
    case "voice":
      return voiceChoices
    case "topics":
      return topicChoices
    case "success":
      return successChoices
    case "cta":
      return ctaChoices
    default:
      return []
  }
}

export function sameDirectionValue(
  field: DirectionField,
  first: string,
  second: string,
) {
  if (["formats", "voice", "topics", "success"].includes(field))
    return (
      JSON.stringify([...new Set(splitChoices(first))].sort()) ===
      JSON.stringify([...new Set(splitChoices(second))].sort())
    )
  return first.trim() === second.trim()
}
