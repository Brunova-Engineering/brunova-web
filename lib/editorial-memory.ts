import { createHash } from "node:crypto"
import { createClient } from "redis"
import { z } from "zod"
import {
  fieldKeys,
  turnSchema,
  type EditorialTurn,
} from "@/lib/presence-editorial"
import {
  referenceInputSchema,
  normalizeReferenceUrl,
  type CreativeReference,
} from "@/lib/presence-references"
const fieldsSchema = z.partialRecord(z.enum(fieldKeys), z.string().max(1200))
export const memoryCommandSchema = z.object({
  commandId: z.string().min(8).max(100),
  section: z.string().min(1).max(80),
  channel: z.enum(["LinkedIn", "Instagram", "TikTok", "Facebook", "General"]),
  operation: z.enum([
    "field",
    "append",
    "mark",
    "import",
    "reference-upsert",
    "reference-remove",
  ]),
  field: z.enum(fieldKeys).optional(),
  value: z.string().max(1200).optional(),
  expectedValue: z.string().max(1200).optional(),
  seedFields: fieldsSchema.optional(),
  reference: referenceInputSchema.optional(),
  referenceId: z.string().uuid().optional(),
  expectedUpdatedAt: z.string().datetime().nullable().optional(),
  turns: z.array(turnSchema).max(40).optional(),
  turnId: z.string().max(100).optional(),
  disposition: z.enum(["accepted", "dismissed"]).optional(),
})
type StoredTurn = EditorialTurn & {
  id: string
  actor: string
  createdAt: string
}
export type EditorialMemory = {
  version: number
  references?: CreativeReference[]
  fields: Partial<Record<(typeof fieldKeys)[number], string>>
  turns: StoredTurn[]
  decisions: {
    field: string
    before: string
    after: string
    actor: string
    at: string
  }[]
  commands: string[]
  updatedAt: string | null
}
type RedisCommands = {
  get: (key: string) => Promise<string | null>
  eval: (
    script: string,
    options: { keys: string[]; arguments: string[] },
  ) => Promise<unknown>
}
const empty = (): EditorialMemory => ({
  version: 0,
  references: [],
  fields: {},
  turns: [],
  decisions: [],
  commands: [],
  updatedAt: null,
})
const casScript =
  "local old=redis.call('GET',KEYS[1]);if (old or '')~=ARGV[1] then return 0 end;redis.call('SET',KEYS[1],ARGV[2]);return 1"
export function createEditorialMemoryStore(
  redis: RedisCommands,
  prefix: string,
) {
  if (!/^[a-zA-Z0-9:_-]{1,120}$/.test(prefix))
    throw Error("MEMORY_CONFIGURATION_INVALID")
  const key = (section: string, channel: string) =>
    prefix +
    ":thread:" +
    createHash("sha256")
      .update(JSON.stringify([section.normalize("NFC"), channel]))
      .digest("hex")
  async function read(section: string, channel: string) {
    const raw = await redis.get(key(section, channel))
    const state = raw ? (JSON.parse(raw) as EditorialMemory) : empty()
    return { ...state, references: state.references || [] }
  }
  async function mutate(
    input: z.infer<typeof memoryCommandSchema>,
    actor: string,
  ) {
    const parsed = memoryCommandSchema.parse(input)
    const thread = key(parsed.section, parsed.channel)
    for (let attempt = 0; attempt < 8; attempt++) {
      const raw = await redis.get(thread),
        state: EditorialMemory = raw ? JSON.parse(raw) : empty()
      if (state.commands.includes(parsed.commandId)) return state
      const now = new Date().toISOString()
      if (
        parsed.operation === "reference-upsert" ||
        parsed.operation === "reference-remove"
      ) {
        if (
          parsed.section !== "Rumbo" ||
          parsed.channel === "General" ||
          parsed.expectedUpdatedAt === undefined
        )
          throw Error("INVALID_INPUT")
        const items = state.references || []
        const id =
          parsed.operation === "reference-upsert"
            ? parsed.reference?.id
            : parsed.referenceId
        if (!id) throw Error("INVALID_INPUT")
        const previous = items.find((item) => item.id === id)
        if ((previous?.updatedAt ?? null) !== parsed.expectedUpdatedAt)
          throw Error("MEMORY_CONFLICT")
        if (parsed.operation === "reference-remove") {
          if (!previous) throw Error("MEMORY_CONFLICT")
          state.references = items.filter((item) => item.id !== id)
        } else {
          if (!parsed.reference) throw Error("INVALID_INPUT")
          const url = normalizeReferenceUrl(
            parsed.reference.url,
            parsed.channel,
          )
          if (items.some((item) => item.id !== id && item.url === url))
            throw Error("REFERENCE_EXISTS")
          if (!previous && items.length >= 30) throw Error("REFERENCE_LIMIT")
          const item = {
            ...parsed.reference,
            url,
            aspects: [...new Set(parsed.reference.aspects)],
            actor,
            updatedAt: new Date(
              Math.max(
                Date.now(),
                previous ? Date.parse(previous.updatedAt) + 1 : 0,
              ),
            ).toISOString(),
          }
          state.references = previous
            ? items.map((old) => (old.id === id ? item : old))
            : [...items, item]
        }
      } else if (parsed.operation === "import") {
        if (state.version > 0) return state
        state.fields = parsed.seedFields || {}
        state.turns = (parsed.turns || []).map((turn, index) => ({
          ...turn,
          id: parsed.commandId + ":" + index,
          actor,
          createdAt: now,
        }))
      } else if (parsed.operation === "field") {
        if (
          !parsed.field ||
          parsed.value === undefined ||
          parsed.expectedValue === undefined
        )
          throw Error("INVALID_INPUT")
        const before =
          state.fields[parsed.field] || parsed.seedFields?.[parsed.field] || ""
        if (before !== parsed.expectedValue) throw Error("MEMORY_CONFLICT")
        state.fields[parsed.field] = parsed.value
        state.decisions.push({
          field: parsed.field,
          before,
          after: parsed.value,
          actor,
          at: now,
        })
        state.decisions = state.decisions.slice(-20)
      } else if (parsed.operation === "append") {
        if (!parsed.turns?.length || parsed.turns.length > 2)
          throw Error("INVALID_INPUT")
        state.turns.push(
          ...parsed.turns.map((turn, index) => ({
            ...turn,
            id: parsed.commandId + ":" + index,
            actor,
            createdAt: now,
          })),
        )
        state.turns = state.turns.slice(-100)
      } else {
        const turn = state.turns.find((turn) => turn.id === parsed.turnId)
        if (!turn || !parsed.disposition) throw Error("MEMORY_TURN_NOT_FOUND")
        turn[parsed.disposition] = true
      }
      state.commands = [...state.commands, parsed.commandId].slice(-100)
      state.version++
      state.updatedAt = now
      if (
        Number(
          await redis.eval(casScript, {
            keys: [thread],
            arguments: [raw || "", JSON.stringify(state)],
          }),
        ) === 1
      )
        return state
    }
    throw Error("MEMORY_CONFLICT")
  }
  return { read, mutate }
}
let connection: ReturnType<typeof createClient> | undefined
let connecting: Promise<unknown> | undefined
export async function editorialMemory() {
  if (!process.env.PRESENCE_REDIS_URL) throw Error("MEMORY_UNAVAILABLE")
  if (connection && !connection.isOpen) {
    connection = undefined
    connecting = undefined
  }
  if (!connection) {
    connection = createClient({
      url: process.env.PRESENCE_REDIS_URL,
      socket: { connectTimeout: 3000, reconnectStrategy: false },
      disableOfflineQueue: true,
    })
    connection.on("error", () => {})
    connecting = connection.connect().catch(() => {
      connection = undefined
      connecting = undefined
      throw Error("MEMORY_UNAVAILABLE")
    })
  }
  await connecting
  const client = connection!
  return createEditorialMemoryStore(
    {
      get: (key) => client.get(key),
      eval: (script, options) => client.eval(script, options),
    },
    process.env.PRESENCE_REDIS_PREFIX || "brunova:presence:editorial:v1",
  )
}
