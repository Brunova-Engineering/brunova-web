// @vitest-environment node
import { randomUUID } from "node:crypto"
import { createClient } from "redis"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { createEditorialMemoryStore } from "@/lib/editorial-memory"

const url = process.env.PRESENCE_TEST_REDIS_URL
describe.skipIf(!url)(
  "shared editorial memory against real local Redis",
  () => {
    const prefix = `brunova:presence:test:${randomUUID()}`
    const first = createClient({ url }),
      second = createClient({ url })
    const store = (client: typeof first) =>
      createEditorialMemoryStore(
        {
          get: (key) => client.get(key),
          eval: (script, options) => client.eval(script, options),
        },
        prefix,
      )
    const jorge = store(first),
      nat = store(second)
    const field = (
      name: "offer" | "objective",
      value: string,
      expectedValue = "",
    ) => ({
      commandId: randomUUID(),
      section: "Rumbo",
      channel: "LinkedIn" as const,
      operation: "field" as const,
      field: name,
      value,
      expectedValue,
    })
    beforeAll(async () => {
      await Promise.all([first.connect(), second.connect()])
    })
    afterAll(async () => {
      const keys = await first.keys(prefix + ":*")
      if (keys.length) await first.del(keys)
      await Promise.all([first.quit(), second.quit()])
    })
    it("makes an accepted decision visible to another independent client with attribution", async () => {
      await jorge.mutate(field("offer", "Una oferta concreta"), "Jorge")
      const memory = await nat.read("Rumbo", "LinkedIn")
      expect(memory.fields.offer).toBe("Una oferta concreta")
      expect(memory.decisions.at(-1)?.actor).toBe("Jorge")
    })
    it("merges simultaneous edits to different definitions", async () => {
      await Promise.all([
        jorge.mutate(
          field("offer", "Oferta actualizada", "Una oferta concreta"),
          "Jorge",
        ),
        nat.mutate(field("objective", "Conversaciones útiles"), "Nat"),
      ])
      expect((await jorge.read("Rumbo", "LinkedIn")).fields).toEqual({
        offer: "Oferta actualizada",
        objective: "Conversaciones útiles",
      })
    })
    it("rejects one competing edit rather than silently losing human work", async () => {
      const results = await Promise.allSettled([
        jorge.mutate(
          field("offer", "Decisión A", "Oferta actualizada"),
          "Jorge",
        ),
        nat.mutate(field("offer", "Decisión B", "Oferta actualizada"), "Nat"),
      ])
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1)
      const failed = results.find(
        (r) => r.status === "rejected",
      ) as PromiseRejectedResult
      expect(failed.reason.message).toBe("MEMORY_CONFLICT")
    })
    it("replays an uncertain request without duplicating its conversation", async () => {
      const command = {
        commandId: randomUUID(),
        section: "Rumbo",
        channel: "Instagram" as const,
        operation: "append" as const,
        turns: [
          { role: "user" as const, content: "Una idea" },
          { role: "assistant" as const, content: "La trabajamos" },
        ],
      }
      await Promise.all([
        jorge.mutate(command, "Jorge"),
        nat.mutate(command, "Jorge"),
      ])
      expect((await nat.read("Rumbo", "Instagram")).turns).toHaveLength(2)
    })
    it("never replaces existing shared decisions with a legacy browser import", async () => {
      const before = await nat.read("Rumbo", "LinkedIn")
      await nat.mutate(
        {
          commandId: randomUUID(),
          section: "Rumbo",
          channel: "LinkedIn",
          operation: "import",
          seedFields: { offer: "Texto antiguo" },
        },
        "Nat",
      )
      expect(await jorge.read("Rumbo", "LinkedIn")).toEqual(before)
    })
    it("isolates channels, sections and prefixes and supports undoing an initially empty field", async () => {
      expect((await nat.read("Investigación", "LinkedIn")).version).toBe(0)
      expect((await nat.read("Rumbo", "Facebook")).fields).toEqual({})
      const other = createEditorialMemoryStore(
        {
          get: (key) => first.get(key),
          eval: (script, options) => first.eval(script, options),
        },
        prefix + ":other",
      )
      expect((await other.read("Rumbo", "LinkedIn")).version).toBe(0)
      await nat.mutate(field("objective", "", "Conversaciones útiles"), "Nat")
      expect((await jorge.read("Rumbo", "LinkedIn")).fields.objective).toBe("")
    })
  },
)
