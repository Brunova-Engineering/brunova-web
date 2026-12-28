import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { localExplorationStore } from "@/lib/local-presence-exploration"
let root: string
const base = [{ id: "one", status: "BACKLOG", title: "Existing finding" }]
afterEach(async () => {
  if (root) await rm(root, { recursive: true, force: true })
})
describe("isolated local exploration decisions", () => {
  it("persists priority across instances and enforces revisions and command replay", async () => {
    root = await mkdtemp(join(tmpdir(), "presence-local-test-"))
    const store = localExplorationStore(root)
    const payload = { commandId: "priority-one", priority: "HIGH" }
    const first = await store.mutate(
      ["ideas", "one", "priority"],
      payload,
      base,
    )
    expect(first.status).toBe(200)
    expect((await localExplorationStore(root).list(base))[0]!.priority).toBe(
      "HIGH",
    )
    expect(
      await store.mutate(["ideas", "one", "priority"], payload, base),
    ).toEqual(first)
    expect(
      (
        await store.mutate(
          ["ideas", "one", "priority"],
          { ...payload, priority: "NORMAL" },
          base,
        )
      ).status,
    ).toBe(409)
    expect(
      (
        await store.mutate(
          ["ideas", "one", "priority"],
          { commandId: "stale-update", priority: "NORMAL" },
          base,
        )
      ).status,
    ).toBe(409)
    expect(base[0]).not.toHaveProperty("priority")
  })
  it("serializes competing revisions and allows reversible archive", async () => {
    root = await mkdtemp(join(tmpdir(), "presence-local-test-"))
    const store = localExplorationStore(root)
    const results = await Promise.all(
      ["a", "b"].map((id) =>
        store.mutate(
          ["ideas", "one", "archive"],
          { commandId: "archive-" + id },
          base,
        ),
      ),
    )
    expect(results.map((r) => r.status).sort()).toEqual([200, 409])
    const saved = (await store.list(base))[0]!
    expect(saved.status).toBe("ARCHIVED")
    expect(
      (
        await store.mutate(
          ["ideas", "one", "restore"],
          { commandId: "restore-one", expectedUpdatedAt: saved.updated_at },
          base,
        )
      ).status,
    ).toBe(200)
    expect((await store.list(base))[0]!.status).toBe("BACKLOG")
  })
  it("validates intake and never fabricates evidence", async () => {
    root = await mkdtemp(join(tmpdir(), "presence-local-test-"))
    const store = localExplorationStore(root)
    expect(
      (
        await store.mutate(
          ["ideas", "intake"],
          { commandId: "bad-intake" },
          base,
        )
      ).status,
    ).toBe(400)
    const result = await store.mutate(
      ["ideas", "intake"],
      {
        commandId: "good-intake",
        title: "Source to investigate",
        brief: "A useful research question",
      },
      base,
    )
    expect(result.status).toBe(200)
    const row = (await store.list(base))[1]!
    expect(row.status).toBe("RESEARCH_REQUIRED")
    expect(row).not.toHaveProperty("evidence")
  })
})

it("keeps multiple adaptations and review drafts linked without exhausting or losing the source on reload", async () => {
  root = await mkdtemp(join(tmpdir(), "presence-local-workflow-"))
  let store = localExplorationStore(root)
  const original = [
    {
      ...base[0]!,
      source_url: "https://example.com/original",
      source_note: "Actual source",
      usage_state: "AVAILABLE",
      priority: "NORMAL",
    },
  ]
  const one = await store.mutate(
    ["radar", "one", "adapt"],
    { commandId: "piece-one", platform: "INSTAGRAM" },
    original,
  )
  expect(one.status).toBe(200)
  expect(
    await store.mutate(
      ["radar", "one", "adapt"],
      { commandId: "piece-one", platform: "INSTAGRAM" },
      original,
    ),
  ).toEqual(one)
  let row = (await store.list(original))[0]!
  expect(row.usage_state).toBe("IN_USE")
  expect(row.usage_count).toBe(1)
  const two = await store.mutate(
    ["radar", "one", "adapt"],
    {
      commandId: "piece-two",
      platform: "LINKEDIN",
      expectedUpdatedAt: row.updated_at,
    },
    original,
  )
  expect(two.status).toBe(200)
  const ideas = await store.adaptedIdeas()
  expect(ideas).toHaveLength(2)
  const draft = await store.createDraft({
    commandId: "draft-one",
    ideaId: ideas[0]!.id,
    platform: "INSTAGRAM",
    risk: "LOW",
    body: "Una pieza de prueba privada pendiente de revisión humana.",
  })
  expect(draft.status).toBe(200)
  store = localExplorationStore(root)
  row = (await store.list(original))[0]!
  expect(row.usage_count).toBe(2)
  expect(row.usage_state).toBe("IN_USE")
  expect((row.adaptations as { drafts: unknown[] }[])[0]!.drafts).toHaveLength(
    1,
  )
  const exhausted = await store.mutate(
    ["radar", "one", "exhaust"],
    { commandId: "exhaust-one", expectedUpdatedAt: row.updated_at },
    original,
  )
  expect(exhausted.status).toBe(200)
  row = (await store.list(original))[0]!
  expect(row.usage_state).toBe("EXHAUSTED")
  await store.mutate(
    ["radar", "one", "reopen"],
    { commandId: "reopen-one", expectedUpdatedAt: row.updated_at },
    original,
  )
  expect((await store.list(original))[0]!.usage_state).toBe("IN_USE")
  expect(await store.adaptedDrafts()).toHaveLength(1)
})
it("preserves fresh worker evidence when local decisions overlay a project", async () => {
  root = await mkdtemp(join(tmpdir(), "presence-local-evidence-"))
  const store = localExplorationStore(root)
  await store.mutate(
    ["radar", "one", "priority"],
    { commandId: "keep-priority", priority: "HIGH" },
    base,
  )
  const current = (
    await store.list([
      {
        ...base[0]!,
        title: "New verified milestone",
        source_note: "Current evidence",
      },
    ])
  )[0]!
  expect(current.title).toBe("New verified milestone")
  expect(current.source_note).toBe("Current evidence")
  expect(current.priority).toBe("HIGH")
})
