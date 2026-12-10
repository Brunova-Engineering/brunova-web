// @vitest-environment node
import { randomUUID } from "node:crypto"
import { createClient } from "redis"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { createEditorialMemoryStore } from "@/lib/editorial-memory"
import {
  normalizeReferenceUrl,
  referenceEmbedUrl,
} from "@/lib/presence-references"
it("rejects unsafe and wrong-network URLs while preserving useful post identifiers", () => {
  for (const url of [
    "javascript:alert(1)",
    "http://linkedin.com/posts/one",
    "https://linkedin.com.evil.test/p",
    "https://secret@linkedin.com/posts/one",
    "https://127.0.0.1/p",
    "https://linkedin.com:444/p",
  ])
    expect(() => normalizeReferenceUrl(url, "LinkedIn")).toThrow()
  expect(() =>
    normalizeReferenceUrl("https://instagram.com/p/one", "LinkedIn"),
  ).toThrow("REFERENCE_WRONG_CHANNEL")
  expect(
    normalizeReferenceUrl(
      "https://www.facebook.com/story.php?story_fbid=123&id=4&utm_source=test#top",
      "Facebook",
    ),
  ).toBe("https://www.facebook.com/story.php?id=4&story_fbid=123")
  expect(
    normalizeReferenceUrl(
      "https://www.linkedin.com/posts/test-activity-123/?utm_source=test",
      "LinkedIn",
    ),
  ).toBe("https://www.linkedin.com/posts/test-activity-123/")
})
it("previews only recognized post shapes and never runs pasted HTML", () => {
  expect(
    referenceEmbedUrl(
      "https://www.tiktok.com/@scout2015/video/6718335390845095173",
      "TikTok",
    ),
  ).toContain("/player/v1/6718335390845095173?autoplay=0")
  expect(
    referenceEmbedUrl("https://instagram.com/reel/abc/", "Instagram"),
  ).toBe("https://www.instagram.com/reel/abc/embed/")
  expect(
    referenceEmbedUrl("https://linkedin.com/in/jorgeaveraf/", "LinkedIn"),
  ).toBe(null)
  expect(referenceEmbedUrl("https://evil.test/embed", "Instagram")).toBeNull()
})
const url = process.env.PRESENCE_TEST_REDIS_URL
describe.skipIf(!url)("references persisted in real local Redis", () => {
  const prefix = `brunova:presence:references-test:${randomUUID()}`
  const one = createClient({ url }),
    two = createClient({ url })
  const store = (client: typeof one) =>
    createEditorialMemoryStore(
      { get: (k) => client.get(k), eval: (s, o) => client.eval(s, o) },
      prefix,
    )
  const jorge = store(one),
    nat = store(two)
  const make = (n: string) => ({
    commandId: randomUUID(),
    section: "Rumbo",
    channel: "LinkedIn" as const,
    operation: "reference-upsert" as const,
    reference: {
      id: randomUUID(),
      url: `https://www.linkedin.com/in/${n}/`,
      note: "Un ejemplo concreto",
      aspects: ["Gancho" as const],
    },
    expectedUpdatedAt: null,
  })
  beforeAll(async () => {
    await Promise.all([one.connect(), two.connect()])
  })
  afterAll(async () => {
    const keys = await one.keys(prefix + ":*")
    if (keys.length) await one.del(keys)
    await Promise.all([one.quit(), two.quit()])
  })
  it("merges independent concurrent links, attributes authors and deduplicates retries", async () => {
    const a = make("first"),
      b = make("second")
    await Promise.all([jorge.mutate(a, "Jorge"), nat.mutate(b, "Nat")])
    await jorge.mutate(a, "Jorge")
    const saved = await nat.read("Rumbo", "LinkedIn")
    expect(saved.references).toHaveLength(2)
    expect(saved.references?.map((r) => r.actor).sort()).toEqual([
      "Jorge",
      "Nat",
    ])
    expect((await nat.read("Rumbo", "Instagram")).references).toEqual([])
  })
  it("does not overwrite a newer note, rejects duplicates and deletes with an exact revision", async () => {
    const before = (await jorge.read("Rumbo", "LinkedIn")).references![0]!
    const edit = {
      commandId: randomUUID(),
      section: "Rumbo",
      channel: "LinkedIn" as const,
      operation: "reference-upsert" as const,
      reference: {
        id: before.id,
        url: before.url,
        note: "Nota revisada",
        aspects: before.aspects,
      },
      expectedUpdatedAt: before.updatedAt,
    }
    await jorge.mutate(edit, "Jorge")
    await expect(
      nat.mutate(
        {
          ...edit,
          commandId: randomUUID(),
          reference: { ...edit.reference, note: "Nota antigua" },
        },
        "Nat",
      ),
    ).rejects.toThrow("MEMORY_CONFLICT")
    await expect(
      nat.mutate(
        {
          ...make("duplicate"),
          reference: {
            ...make("dup").reference,
            url: before.url + "?utm_source=x",
          },
        },
        "Nat",
      ),
    ).rejects.toThrow("REFERENCE_EXISTS")
    const current = (await nat.read("Rumbo", "LinkedIn")).references!.find(
      (r) => r.id === before.id,
    )!
    await nat.mutate(
      {
        commandId: randomUUID(),
        section: "Rumbo",
        channel: "LinkedIn",
        operation: "reference-remove",
        referenceId: current.id,
        expectedUpdatedAt: current.updatedAt,
      },
      "Nat",
    )
    expect(
      (await jorge.read("Rumbo", "LinkedIn")).references?.find(
        (r) => r.id === current.id,
      ),
    ).toBeUndefined()
    await jorge.mutate(
      { ...edit, commandId: randomUUID(), expectedUpdatedAt: null },
      "Jorge",
    )
    expect(
      (await nat.read("Rumbo", "LinkedIn")).references?.find(
        (r) => r.id === current.id,
      )?.note,
    ).toBe("Nota revisada")
  })
  it("rejects references in another section without changing its memory", async () => {
    await expect(
      jorge.mutate({ ...make("bad"), section: "Adaptación" }, "Jorge"),
    ).rejects.toThrow("INVALID_INPUT")
    expect((await jorge.read("Adaptación", "LinkedIn")).version).toBe(0)
  })
})
it("an unavailable or mismatched preview cannot crash a channel render", () => {
  expect(
    referenceEmbedUrl("https://www.instagram.com/reel/test/", "LinkedIn"),
  ).toBeNull()
  expect(referenceEmbedUrl("bad-url", "Instagram")).toBeNull()
})
