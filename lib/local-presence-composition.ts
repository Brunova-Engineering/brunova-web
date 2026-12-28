import { mkdir, readFile, writeFile, rename } from "node:fs/promises"
import { join } from "node:path"
import { createHash, randomUUID } from "node:crypto"
import { z } from "zod"
import {
  blockers,
  compositionStatus,
  scriptSchema,
  validateScript,
  type Brief,
  type Composition,
  type Script,
} from "./presence-composition"
const uuid = z.string().uuid()
const revision = z.number().int().positive()
const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("archive"), id: uuid, version: revision }),
  z.object({ action: z.literal("restore"), id: uuid, version: revision }),
  z.object({ action: z.literal("accept"), id: uuid, version: revision }),
  z.object({
    action: z.literal("save"),
    id: uuid,
    version: revision,
    script: scriptSchema,
  }),
  z.object({
    action: z.literal("request"),
    id: uuid,
    version: revision,
    requestId: z.string().max(10),
    status: z.enum(["DONE", "UNAVAILABLE", "PENDING"]),
    text: z.string().max(3000),
  }),
  z.object({
    action: z.literal("ready"),
    id: uuid,
    version: revision,
    scriptApproved: z.literal(true),
    narrationApproved: z.boolean(),
  }),
])
type State = {
  items: Composition[]
  receipts: Record<string, { hash: string; item: Composition }>
}
export function createCompositionStore(root: string) {
  const directory = join(root, ".qa-artifacts", "compositions"),
    file = join(directory, "index.json")
  let queue: Promise<unknown> = Promise.resolve()
  async function read(): Promise<State> {
    try {
      return JSON.parse(await readFile(file, "utf8"))
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT")
        return { items: [], receipts: {} }
      throw e
    }
  }
  async function persist(state: State) {
    await mkdir(directory, { recursive: true, mode: 0o700 })
    const temp = file + randomUUID() + ".tmp"
    await writeFile(temp, JSON.stringify(state), { mode: 0o600 })
    await rename(temp, file)
  }
  function lock<T>(fn: () => Promise<T>) {
    const task = queue.then(fn)
    queue = task.catch(() => {})
    return task
  }
  function replay(state: State, commandId: string, hash: string) {
    const old = state.receipts[commandId]
    if (old && old.hash !== hash) throw Error("COMMAND_REUSED")
    return old?.item
  }
  function receipt(
    state: State,
    commandId: string,
    hash: string,
    item: Composition,
  ) {
    state.receipts[commandId] = { hash, item }
    return item
  }
  function hash(data: unknown) {
    return createHash("sha256").update(JSON.stringify(data)).digest("hex")
  }
  function current(state: State, id: string, version: number) {
    const item = state.items.find((i) => i.id === id)
    if (!item) throw Error("NOT_FOUND")
    if (item.version !== version) throw Error("REVISION_CONFLICT")
    return item
  }
  function changed(item: Composition) {
    item.version++
    item.updatedAt = new Date().toISOString()
    item.bundle = null
    item.scriptApproved = false
    item.narrationApproved = false
    item.status = item.status === "PROPOSAL" ? "PROPOSAL" : "DRAFT"
    item.status = compositionStatus(item)
  }
  async function proposal(
    commandId: string,
    brief: Brief,
    generate: () => Promise<{ script: Script; model: string }>,
  ) {
    return lock(async () => {
      const state = await read(),
        fingerprint = hash(["generate", brief]),
        prior = replay(state, commandId, fingerprint)
      if (prior) return prior
      const { script, model } = await generate()
      validateScript(script, brief)
      const at = new Date().toISOString()
      const item: Composition = {
        id: randomUUID(),
        version: 1,
        createdAt: at,
        updatedAt: at,
        status: "PROPOSAL",
        script,
        brief,
        model,
        answers: {},
        attachments: [],
        scriptApproved: false,
        narrationApproved: false,
        bundle: null,
      }
      state.items.unshift(item)
      receipt(state, commandId, fingerprint, item)
      await persist(state)
      return item
    })
  }
  async function mutate(commandId: string, input: unknown) {
    return lock(async () => {
      const p = actionSchema.parse(input),
        state = await read(),
        fingerprint = hash(p),
        prior = replay(state, commandId, fingerprint)
      if (prior) return prior
      const item = current(state, p.id, p.version)
      if (p.action === "archive" || p.action === "restore") {
        item.archived = p.action === "archive"
        item.version++
        item.updatedAt = new Date().toISOString()
        receipt(state, commandId, fingerprint, item)
        await persist(state)
        return item
      }
      if (item.archived) throw Error("STORY_ARCHIVED")
      if (p.action !== "accept" && item.status === "PROPOSAL")
        throw Error("ACCEPT_PROPOSAL_FIRST")
      if (p.action === "accept") {
        if (item.status !== "PROPOSAL") throw Error("ALREADY_ACCEPTED")
        item.status = "DRAFT"
        changed(item)
      }
      if (p.action === "save") {
        validateScript(p.script, item.brief)
        item.script = p.script
        // A changed brief or shot may change the material required: do not carry stale approvals.
        item.answers = {}
        changed(item)
      }
      if (p.action === "request") {
        const r = item.script.requests.find((r) => r.id === p.requestId)
        if (!r) throw Error("REQUEST_NOT_FOUND")
        if (
          p.status === "DONE" &&
          r.kind === "CONFIRMATION" &&
          p.text.trim().length < 10
        )
          throw Error("CONFIRMATION_REQUIRED")
        if (
          p.status === "DONE" &&
          r.kind !== "CONFIRMATION" &&
          !item.attachments.some((a) => a.requestId === r.id)
        )
          throw Error("MATERIAL_REQUIRED")
        item.answers[r.id] = { status: p.status, text: p.text.trim() }
        changed(item)
      }
      if (p.action === "ready") {
        item.scriptApproved = true
        item.narrationApproved = p.narrationApproved
        if (blockers(item).length) throw Error("HUMAN_INPUT_REQUIRED")
        item.version++
        item.updatedAt = new Date().toISOString()
        item.status = "READY"
        const bundle = {
          schemaVersion: 1,
          compositionId: item.id,
          version: item.version,
          platform: item.brief.platform,
          script: item.script,
          direction: item.brief.direction,
          sources: item.brief.sources,
          humanAnswers: item.answers,
          assets: item.attachments.map((a) => ({
            id: a.id,
            requestId: a.requestId,
            name: a.name,
            mime: a.mime,
            size: a.size,
            downloadUrl: "/api/presence-composition?asset=" + a.id,
          })),
          narration: {
            mode: "LOCAL_VOICE_MODEL",
            approvedText: item.script.scenes
              .filter((s) => s.voice === "VOICE_MODEL")
              .map((s) => ({ sceneId: s.id, text: s.spoken })),
            approved: item.narrationApproved,
            generated: false,
          },
          approvedAt: item.updatedAt,
          approvalScope: "SCRIPT_AND_MATERIALS_ONLY",
          publicationAuthorized: false,
        }
        await mkdir(directory, { recursive: true, mode: 0o700 })
        item.bundle = item.id + "-v" + item.version + ".json"
        await writeFile(
          join(directory, item.bundle),
          JSON.stringify(bundle, null, 2),
          { mode: 0o600 },
        )
      }
      receipt(state, commandId, fingerprint, item)
      await persist(state)
      return item
    })
  }
  async function attach(input: {
    id: string
    version: number
    requestId: string
    name: string
    bytes: Buffer
    commandId: string
  }) {
    return lock(async () => {
      const state = await read(),
        fingerprint = hash({
          id: input.id,
          version: input.version,
          requestId: input.requestId,
          digest: createHash("sha256").update(input.bytes).digest("hex"),
        }),
        prior = replay(state, input.commandId, fingerprint)
      if (prior) return prior
      const item = current(state, uuid.parse(input.id), input.version),
        r = item.script.requests.find((r) => r.id === input.requestId)
      if (item.status === "PROPOSAL") throw Error("ACCEPT_PROPOSAL_FIRST")
      if (!r || r.kind === "CONFIRMATION") throw Error("REQUEST_NOT_FOUND")
      if (input.bytes.length === 0 || input.bytes.length > 32 * 1024 * 1024)
        throw Error("FILE_TOO_LARGE")
      const b = input.bytes,
        mime = b
          .subarray(0, 8)
          .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
          ? "image/png"
          : b[0] === 255 && b[1] === 216 && b[2] === 255
            ? "image/jpeg"
            : b.subarray(4, 8).toString() === "ftyp" &&
                /^(isom|iso[0-9]|mp4[0-9]|avc1|M4V |qt  )$/.test(
                  b.subarray(8, 12).toString(),
                )
              ? b.subarray(8, 12).toString() === "qt  "
                ? "video/quicktime"
                : "video/mp4"
              : b.subarray(0, 4).equals(Buffer.from([26, 69, 223, 163]))
                ? "video/webm"
                : null
      if (!mime) throw Error("FILE_TYPE_UNSUPPORTED")
      const id = randomUUID()
      await mkdir(directory, { recursive: true, mode: 0o700 })
      await writeFile(join(directory, id + ".bin"), b, { mode: 0o600 })
      item.attachments.push({
        id,
        requestId: r.id,
        name:
          input.name.replace(/[^\p{L}\p{N} ._-]/gu, "_").slice(0, 150) ||
          "Material",
        file: id + ".bin",
        mime,
        size: b.length,
      })
      item.answers[r.id] = { status: "DONE", text: "Material adjunto" }
      changed(item)
      receipt(state, input.commandId, fingerprint, item)
      await persist(state)
      return item
    })
  }
  async function asset(id: string) {
    uuid.parse(id)
    const state = await read(),
      a = state.items.flatMap((i) => i.attachments).find((a) => a.id === id)
    if (!a) throw Error("NOT_FOUND")
    return { ...a, bytes: await readFile(join(directory, a.file)) }
  }
  async function bundle(id: string) {
    const i = (await read()).items.find((i) => i.id === uuid.parse(id))
    if (!i?.bundle || i.status !== "READY" || i.archived)
      throw Error("NOT_READY")
    return readFile(join(directory, i.bundle), "utf8")
  }
  return {
    list: async () => (await read()).items,
    proposal,
    mutate,
    attach,
    asset,
    bundle,
  }
}
export const compositionStore = createCompositionStore(process.cwd())
