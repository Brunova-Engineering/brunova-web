import { writeFile } from "node:fs/promises"
import { z } from "zod"
import { editorialAccess, localEditorialPreview } from "@/lib/editorial-access"
import { editorialMemory } from "@/lib/editorial-memory"
import {
  directionPreset,
  populatedFields,
} from "@/lib/presence-direction-presets"
import { readLocalRadar } from "@/lib/local-presence-radar"
import { radarPreview } from "@/lib/local-presence-exploration"
import { compositionStore } from "@/lib/local-presence-composition"
import {
  compositionInstructions,
  compositionModelContext,
  networks,
  networkSchema,
  sourceFromFinding,
  type Brief,
} from "@/lib/presence-composition"
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
const headers = {
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
}
const send = (body: unknown, status = 200) =>
  Response.json(body, { status, headers })
async function access(request: Request, write = false) {
  if (
    !localEditorialPreview() ||
    !["localhost", "127.0.0.1", "[::1]"].includes(new URL(request.url).hostname)
  )
    return send({ code: "NOT_FOUND" }, 404)
  const a = await editorialAccess(request, write)
  if (a instanceof Response) return a
  if (write && request.headers.get("x-csrf-token") !== "local-preview")
    return send({ code: "CSRF_REQUIRED" }, 403)
  return a
}
async function inventory() {
  const radar = await readLocalRadar()
  const items = await radarPreview.list(radar.items)
  return items
    .filter(
      (r: Record<string, unknown>) =>
        !["ARCHIVED", "DISCARDED"].includes(String(r.status)) &&
        r.usage_state !== "EXHAUSTED",
    )
    .map((r: Record<string, unknown>) => ({
      ...sourceFromFinding(r),
      priority: r.priority || "NORMAL",
    }))
}
export async function GET(request: Request) {
  const a = await access(request)
  if (a instanceof Response) return a
  try {
    const url = new URL(request.url),
      assetId = url.searchParams.get("asset"),
      bundleId = url.searchParams.get("bundle")
    if (assetId) {
      const asset = await compositionStore.asset(assetId)
      return new Response(new Uint8Array(asset.bytes), {
        headers: {
          ...headers,
          "content-type": asset.mime,
          "content-disposition":
            'attachment; filename="material-' + asset.id + '"',
          "content-security-policy": "default-src 'none'; sandbox",
        },
      })
    }
    if (bundleId)
      return new Response(await compositionStore.bundle(bundleId), {
        headers: {
          ...headers,
          "content-type": "application/json",
          "content-disposition":
            'attachment; filename="composicion-' +
            z.string().uuid().parse(bundleId) +
            '.json"',
        },
      })
    return send({
      items: await compositionStore.list(),
      sources: await inventory(),
      configured: Boolean(process.env.OPENAI_API_KEY?.trim()),
      csrfToken: "local-preview",
    })
  } catch (e) {
    return failure(e)
  }
}
async function bounded(request: Request, max: number) {
  const reader = request.body?.getReader()
  const chunks: Uint8Array[] = []
  let n = 0
  if (reader)
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      n += value.byteLength
      if (n > max) {
        await reader.cancel()
        throw Error("INPUT_TOO_LARGE")
      }
      chunks.push(value)
    }
  return Buffer.concat(chunks)
}
const generation = z.object({
  action: z.literal("generate"),
  commandId: z.string().min(8).max(100),
  platform: networkSchema,
  projectId: z.string().uuid().nullable(),
  topicId: z.string().uuid().nullable(),
  formatId: z.string().uuid().nullable(),
  idea: z.string().trim().max(2000),
  autoConnect: z.boolean().default(true),
})
let generating = false
export async function POST(request: Request) {
  const a = await access(request, true)
  if (a instanceof Response) return a
  try {
    if (
      request.headers.get("content-type")?.startsWith("multipart/form-data")
    ) {
      const bytes = await bounded(request, 33 * 1024 * 1024),
        form = await new Request(request.url, {
          method: "POST",
          headers: { "content-type": request.headers.get("content-type")! },
          body: new Uint8Array(bytes),
        }).formData(),
        file = form.get("file")
      if (!(file instanceof File)) throw Error("MATERIAL_REQUIRED")
      const id = z.string().uuid().parse(form.get("id")),
        version = z.coerce.number().int().positive().parse(form.get("version")),
        requestId = z.string().max(10).parse(form.get("requestId")),
        commandId = z.string().min(8).max(100).parse(form.get("commandId"))
      return send({
        item: await compositionStore.attach({
          id,
          version,
          requestId,
          commandId,
          name: file.name,
          bytes: Buffer.from(await file.arrayBuffer()),
        }),
      })
    }
    if (!request.headers.get("content-type")?.startsWith("application/json"))
      throw Error("INVALID_INPUT")
    const body = JSON.parse((await bounded(request, 65000)).toString("utf8"))
    const commandId = z.string().min(8).max(100).parse(body.commandId)
    if (body.action !== "generate")
      return send({ item: await compositionStore.mutate(commandId, body) })
    const p = generation.parse(body),
      sources = await inventory(),
      selection = [p.projectId, p.topicId, p.formatId].filter(Boolean)
    if (!p.projectId && p.idea.length < 10)
      throw Error("PROJECT_OR_IDEA_REQUIRED")
    const selected = selection.map((id) => {
      const s = sources.find((s: { id: string }) => s.id === id)
      if (!s) throw Error("SOURCE_UNAVAILABLE")
      return s
    })
    const tracks = ["PROJECT", "SERVICE_TREND", "CHANNEL_TREND"]
    for (const [n, id] of [p.projectId, p.topicId, p.formatId].entries()) {
      if (!id) continue
      const s = selected.find((s) => s.id === id)
      if (!s || s.track !== tracks[n] || (n > 0 && s.platform !== p.platform))
        throw Error("SOURCE_CHANNEL_MISMATCH")
    }
    if (p.autoConnect)
      for (const source of sources) {
        if (
          source.platform === p.platform &&
          ["SERVICE_TREND", "CHANNEL_TREND"].includes(source.track) &&
          !selected.some((s) => s.id === source.id) &&
          !(source.track === "SERVICE_TREND" && p.topicId) &&
          !(source.track === "CHANNEL_TREND" && p.formatId)
        )
          selected.push(source)
      }
    const store = await editorialMemory(),
      rumbo = await store.read("Rumbo", networks[p.platform])
    const brief: Brief = {
      platform: p.platform,
      idea: p.idea,
      direction: {
        ...directionPreset(networks[p.platform]),
        ...populatedFields(rumbo.fields),
      },
      directionVersion: rumbo.version,
      references: (rumbo.references || []).map((r) => ({
        url: r.url,
        note: r.note || "",
      })),
      sources: selected,
    }
    if (generating) throw Error("GENERATION_BUSY")
    const key = process.env.OPENAI_API_KEY?.trim()
    if (!key) throw Error("KEY_REQUIRED")
    generating = true
    try {
      return send({
        item: await compositionStore.proposal(commandId, brief, async () => {
          const model =
              process.env.OPENAI_COMPOSITION_MODEL ||
              (process.env.OPENAI_MODEL !== "gpt-5-mini"
                ? process.env.OPENAI_MODEL
                : undefined) ||
              "gpt-5.4-mini",
            modelContext = compositionModelContext(brief),
            schema = modelContext.schema
          const response = await fetch("https://api.openai.com/v1/responses", {
            method: "POST",
            headers: {
              authorization: `Bearer ${key}`,
              "content-type": "application/json",
            },
            body: JSON.stringify({
              model,
              store: false,
              max_output_tokens: 6500,
              ...(model.startsWith("gpt-5-mini")
                ? { reasoning: { effort: "minimal" } }
                : {}),
              instructions:
                compositionInstructions +
                " Revisa los candidatos reales de Radar y usa temas o formatos sólo si ayudan a esta historia. No fuerces relación. Cuando una escena se apoya en una fuente, referencia su alias source_N en sourceId. Los aliases son las únicas fuentes permitidas. Explica si un tema o formato no aporta. No atribuyas resultados de otro creador a Brunova. Usa captures.capture1 y captures.capture2, cada uno puede ser null. Declara owner HUMAN o PRODUCTION. Las escenas usan requestId capture1/capture2 o null; no inventes IDs. Una escena FACE/HANDS/SCREEN/PLACE debe referenciar una captura HUMAN existente. Pide como máximo dos tomas humanas; diagramas, textos y gráficos son owner PRODUCTION y escenas GRAPHIC. No pidas al humano crear una diapositiva que el sistema puede generar. Agrupa tomas en la ubicación Escritorio cuando sea posible. Fija instrucciones concretas de iPhone: vertical, cámara 1x, ángulo y duración. No ofrezcas vertical u horizontal sin decidir. Usa una pequeña situación concreta, tensión y giro; evita un discurso general sobre las ventajas de la IA.",
              text: {
                format: {
                  type: "json_schema",
                  name: "composition_script",
                  strict: true,
                  schema,
                },
              },
              input: [
                { role: "user", content: JSON.stringify(modelContext.input) },
              ],
            }),
            signal: AbortSignal.any([
              request.signal,
              AbortSignal.timeout(100000),
            ]),
          })
          if (!response.ok) {
            const diagnostic = await response.json().catch(() => null)
            console.warn("composition_provider_rejected", {
              status: response.status,
              code: diagnostic?.error?.code,
              param: diagnostic?.error?.param,
            })
            throw Error(
              response.status === 429 ? "RATE_LIMITED" : "PROVIDER_UNAVAILABLE",
            )
          }
          const data = await response.json(),
            text = (data.output || [])
              .filter((p: { type: string }) => p.type === "message")
              .flatMap(
                (p: { content?: { type: string; text?: string }[] }) =>
                  p.content || [],
              )
              .filter((p: { type: string }) => p.type === "output_text")
              .map((p: { text: string }) => p.text)
              .join("\n")
          let result
          try {
            result = modelContext.parse(JSON.parse(text))
          } catch (error) {
            await writeFile(
              process.cwd() +
                "/.qa-artifacts/composition-model-validation.json",
              JSON.stringify({
                at: new Date().toISOString(),
                model,
                output: text,
                issues:
                  error instanceof z.ZodError
                    ? error.issues.map((i) => ({
                        path: i.path,
                        code: i.code,
                        message: i.message,
                      }))
                    : String(error),
              }),
              { mode: 0o600 },
            )
            throw Error("INVALID_SCRIPT")
          }
          brief.sources = result.sources
          return { script: result.script, model }
        }),
      })
    } finally {
      generating = false
    }
  } catch (e) {
    return failure(e)
  }
}
function failure(error: unknown) {
  const code =
    error instanceof z.ZodError
      ? "INVALID_INPUT"
      : error instanceof Error
        ? error.message
        : "UNAVAILABLE"
  const known = [
    "NOT_FOUND",
    "NOT_READY",
    "STORY_ARCHIVED",
    "COMMAND_REUSED",
    "REVISION_CONFLICT",
    "ACCEPT_PROPOSAL_FIRST",
    "ALREADY_ACCEPTED",
    "REQUEST_NOT_FOUND",
    "CONFIRMATION_REQUIRED",
    "MATERIAL_REQUIRED",
    "FILE_TOO_LARGE",
    "FILE_TYPE_UNSUPPORTED",
    "HUMAN_INPUT_REQUIRED",
    "INVALID_INPUT",
    "INVALID_SCRIPT",
    "EXPERIENCE_CONFIRMATION_REQUIRED",
    "UNKNOWN_SOURCE",
    "CAPTURE_REQUEST_REQUIRED",
    "INPUT_TOO_LARGE",
    "PROJECT_OR_IDEA_REQUIRED",
    "SOURCE_UNAVAILABLE",
    "SOURCE_CHANNEL_MISMATCH",
    "GENERATION_BUSY",
    "KEY_REQUIRED",
    "RATE_LIMITED",
    "PROVIDER_UNAVAILABLE",
  ]
  const safe = known.includes(code)
    ? code
    : error instanceof Error &&
        ["TimeoutError", "AbortError"].includes(error.name)
      ? "TIMEOUT"
      : "UNAVAILABLE"
  console.warn("composition_request_failed", {
    code: safe,
    ...(error instanceof z.ZodError
      ? { issues: error.issues.map((i) => ({ path: i.path, code: i.code })) }
      : {}),
  })
  return send(
    { code: safe },
    ["NOT_FOUND", "NOT_READY"].includes(safe)
      ? 404
      : [
            "COMMAND_REUSED",
            "REVISION_CONFLICT",
            "HUMAN_INPUT_REQUIRED",
            "ACCEPT_PROPOSAL_FIRST",
            "ALREADY_ACCEPTED",
          ].includes(safe)
        ? 409
        : ["KEY_REQUIRED", "UNAVAILABLE"].includes(safe)
          ? 503
          : ["GENERATION_BUSY", "RATE_LIMITED"].includes(safe)
            ? 429
            : ["FILE_TOO_LARGE", "INPUT_TOO_LARGE"].includes(safe)
              ? 413
              : ["PROVIDER_UNAVAILABLE", "TIMEOUT"].includes(safe)
                ? 502
                : 400,
  )
}
