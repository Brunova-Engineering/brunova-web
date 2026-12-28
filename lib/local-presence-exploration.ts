import { readFile, mkdir, writeFile, rename } from "node:fs/promises"
import { join } from "node:path"
import { createHash, randomUUID } from "node:crypto"
import { z } from "zod"
const command = z.object({
  commandId: z.string().min(8).max(100),
  expectedUpdatedAt: z.string().optional(),
  priority: z.enum(["NORMAL", "HIGH"]).optional(),
  title: z.string().trim().min(1).max(160).optional(),
  brief: z.string().trim().min(10).max(1000).optional(),
  sourceUrl: z
    .url()
    .refine((v) => new URL(v).protocol === "https:")
    .optional(),
  sourceNote: z.string().max(1000).optional(),
  reason: z.string().max(1200).optional(),
  platform: z.enum(["LINKEDIN", "INSTAGRAM", "TIKTOK", "FACEBOOK"]).optional(),
  angle: z.string().trim().min(10).max(1000).optional(),
})
type Row = {
  id: string
  status: string
  updated_at?: string
  [key: string]: unknown
}
type Receipt = {
  fingerprint: string
  item: Row
  body?: Record<string, unknown>
}
type State = {
  items: Record<string, Row>
  receipts: Record<string, Receipt>
  adaptations?: Record<string, Row>
  ideas?: Record<string, Row>
  drafts?: Record<string, Row>
}
export function localExplorationStore(
  root: string,
  name = "presence-exploration-state.json",
) {
  const filename = join(root, ".qa-artifacts", name)
  let queue: Promise<unknown> = Promise.resolve()
  async function read(): Promise<State> {
    try {
      return JSON.parse(await readFile(filename, "utf8"))
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT")
        return { items: {}, receipts: {} }
      throw e
    }
  }
  function merged(base: Row[], state: State): Row[] {
    return [
      ...base.map((row) => {
        const local = state.items[row.id]
        const choices = local
          ? Object.fromEntries(
              [
                "status",
                "priority",
                "updated_at",
                "preview_previous_status",
                "preview_exhausted",
              ]
                .filter((k) => k in local)
                .map((k) => [k, local[k]]),
            )
          : {}
        const uses = Object.values(state.adaptations || {})
          .filter((a) => a.findingId === row.id)
          .map((a) => {
            const drafts = Object.values(state.drafts || {}).filter(
              (d) => d.idea_id === a.ideaId,
            )
            return {
              ...a,
              drafts,
              status: drafts.length ? "IN_REVIEW" : "IN_ADAPTATION",
            }
          })
        return {
          ...row,
          ...choices,
          adaptations: [
            ...(Array.isArray(row.adaptations) ? row.adaptations : []),
            ...uses,
          ],
          usage_count: uses.length + Number(row.usage_count || 0),
          usage_state: local?.preview_exhausted
            ? "EXHAUSTED"
            : local?.preview_exhausted === false
              ? uses.length + Number(row.usage_count || 0)
                ? "IN_USE"
                : "AVAILABLE"
              : uses.length
                ? "IN_USE"
                : row.usage_state || "AVAILABLE",
        }
      }),
      ...Object.values(state.items).filter(
        (row) => !base.some((old) => old.id === row.id),
      ),
    ]
  }
  async function list(base: Row[]) {
    return merged(base, await read())
  }
  async function persist(state: State) {
    await mkdir(join(root, ".qa-artifacts"), { recursive: true, mode: 0o700 })
    const temp = filename + "." + randomUUID() + ".tmp"
    await writeFile(temp, JSON.stringify(state), { mode: 0o600 })
    await rename(temp, filename)
  }
  function serialized<T>(execute: () => Promise<T>) {
    const task = queue.then(execute)
    queue = task.catch(() => {})
    return task
  }
  async function adaptedIdeas() {
    return Object.values((await read()).ideas || {})
  }
  async function adaptedDrafts() {
    return Object.values((await read()).drafts || {})
  }
  async function adaptations() {
    return Object.values((await read()).adaptations || {})
  }
  async function mutate(path: string[], input: unknown, base: Row[]) {
    const execute = async () => {
      const parsed = command.safeParse(input)
      if (!parsed.success)
        return { status: 400, body: { code: "INVALID_COMMAND" } }
      const payload = parsed.data,
        action = path.at(-1),
        state = await read()
      const fingerprint = createHash("sha256")
        .update(JSON.stringify([path, payload]))
        .digest("hex")
      const prior = state.receipts[payload.commandId]
      if (prior)
        return prior.fingerprint === fingerprint
          ? { status: 200, body: prior.body || { item: prior.item } }
          : { status: 409, body: { code: "COMMAND_REUSED" } }
      let timestamp = new Date().toISOString()
      let item: Row
      let extra: Record<string, unknown> = {}
      if (path.length === 2 && action === "intake") {
        if (!payload.title || !payload.brief)
          return { status: 400, body: { code: "INVALID_INTAKE" } }
        item = {
          id: randomUUID(),
          title: payload.title,
          angle: payload.brief,
          status: "RESEARCH_REQUIRED",
          origin: "JORGE",
          priority: payload.priority || "NORMAL",
          source_url: payload.sourceUrl || "",
          source_note: payload.sourceNote || "",
          created_at: timestamp,
          updated_at: timestamp,
        }
      } else {
        const current = merged(base, state).find((row) => row.id === path[1])
        if (!current) return { status: 404, body: { code: "NOT_FOUND" } }
        if (current.updated_at !== payload.expectedUpdatedAt)
          return { status: 409, body: { code: "REVISION_CONFLICT" } }
        if (action === "priority" && !payload.priority)
          return { status: 400, body: { code: "PRIORITY_REQUIRED" } }
        timestamp = new Date(
          Math.max(
            Date.now(),
            Date.parse(current.updated_at || "1970-01-01") + 1,
          ),
        ).toISOString()
        item = { ...current, updated_at: timestamp }
        if (action === "priority") item.priority = payload.priority
        else if (action === "archive") {
          item.preview_previous_status = current.status
          item.status = "ARCHIVED"
        } else if (action === "restore")
          item.status = String(current.preview_previous_status || "BACKLOG")
        else if (action === "exhaust" || action === "reopen")
          item.preview_exhausted = action === "exhaust"
        else if (action === "adapt") {
          if (
            current.status === "ARCHIVED" ||
            current.usage_state === "EXHAUSTED" ||
            !payload.platform
          )
            return { status: 409, body: { code: "RADAR_FINDING_UNAVAILABLE" } }
          const ideaId = randomUUID(),
            pieceId = randomUUID(),
            title = payload.title || String(current.title).slice(0, 160),
            angle =
              payload.angle ||
              "Desarrollar una pieza a partir del hallazgo verificado; precisar el enfoque antes de enviarla a revisión."
          const idea: Row = {
            id: ideaId,
            title,
            angle,
            source_url: current.source_url,
            source_note:
              current.source_note ||
              current.evidence ||
              "Fuente identificada en Radar.",
            status: "BACKLOG",
            created_at: timestamp,
            updated_at: timestamp,
            priority: current.priority || "NORMAL",
            origin: current.project_scope === "BRUNOVA" ? "DEV01_HQ" : "JORGE",
            claim_type: "EXTENSION",
            evidence: current.evidence || current.source_note,
            radar_finding_id: current.id,
          }
          const adaptation: Row = {
            id: pieceId,
            findingId: current.id,
            ideaId,
            platform: payload.platform,
            title,
            status: "IN_ADAPTATION",
            createdAt: timestamp,
            drafts: [],
          }
          state.ideas ||= {}
          state.adaptations ||= {}
          state.ideas[ideaId] = idea
          state.adaptations[pieceId] = adaptation
          extra = { idea, adaptation }
        } else return { status: 409, body: { code: "LOCAL_PREVIEW_ONLY" } }
      }
      state.items[item.id] = item
      item = merged(base, state).find((row) => row.id === item.id) || item
      const body = { item, ...extra }
      state.receipts[payload.commandId] = { fingerprint, item, body }
      await persist(state)
      return { status: 200, body }
    }
    return serialized(execute)
  }
  async function createDraft(input: unknown) {
    return serialized(async () => {
      const parsed = z
        .object({
          commandId: z.string().min(8).max(100),
          ideaId: z.string(),
          platform: z.enum(["LINKEDIN", "INSTAGRAM", "TIKTOK", "FACEBOOK"]),
          body: z.string().trim().min(20).max(6000),
          visualBrief: z.string().max(1000).optional(),
          risk: z.enum(["LOW", "MEDIUM", "HIGH"]),
          priority: z.enum(["NORMAL", "HIGH"]).optional(),
        })
        .safeParse(input)
      if (!parsed.success)
        return { status: 400, body: { code: "INVALID_DRAFT" } }
      const p = parsed.data,
        state = await read()
      const fingerprint = createHash("sha256")
          .update(JSON.stringify(["draft", p]))
          .digest("hex"),
        prior = state.receipts[p.commandId]
      if (prior)
        return prior.fingerprint === fingerprint
          ? { status: 200, body: prior.body || { item: prior.item } }
          : { status: 409, body: { code: "COMMAND_REUSED" } }
      if (!state.ideas?.[p.ideaId])
        return { status: 409, body: { code: "LOCAL_ADAPTATION_REQUIRED" } }
      const at = new Date().toISOString()
      const item: Row = {
        id: randomUUID(),
        idea_id: p.ideaId,
        platform: p.platform,
        body: p.body,
        visual_brief: p.visualBrief || null,
        risk: p.risk,
        status: "IN_REVIEW",
        priority: p.priority || "NORMAL",
        review_note: null,
        published_url: null,
        created_at: at,
        updated_at: at,
      }
      state.drafts ||= {}
      state.drafts[item.id] = item
      for (const a of Object.values(state.adaptations || {})) {
        if (a.ideaId === p.ideaId) {
          a.status = "IN_REVIEW"
          a.drafts = Object.values(state.drafts).filter(
            (d) => d.idea_id === p.ideaId,
          )
        }
      }
      state.receipts[p.commandId] = { fingerprint, item, body: { item } }
      await persist(state)
      return { status: 200, body: { item } }
    })
  }
  return { list, mutate, adaptedIdeas, adaptedDrafts, adaptations, createDraft }
}
export const explorationPreview = localExplorationStore(process.cwd())

export const radarPreview = localExplorationStore(
  process.cwd(),
  "presence-radar-state.json",
)
