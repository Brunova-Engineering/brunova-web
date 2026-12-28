// @vitest-environment node
import { afterEach, describe, it, expect } from "vitest"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createCompositionStore } from "@/lib/local-presence-composition"
import {
  blockers,
  type Brief,
  type Script,
  validateScript,
} from "@/lib/presence-composition"
const roots: string[] = []
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((p) => rm(p, { recursive: true, force: true })),
  )
})
const brief: Brief = {
  platform: "INSTAGRAM",
  idea: "",
  direction: {
    audience: "Responsables de operaciones",
    objective: "Explicar el trabajo invisible",
  },
  directionVersion: 3,
  references: [],
  sources: [
    {
      id: "project-one",
      title: "Proyecto real",
      track: "PROJECT",
      platform: null,
      evidence: "Coteja registros con revisión humana.",
      url: "https://example.test/source",
      observedAt: null,
      classification: "SOURCE_CHECKED",
      scope: "BRUNOVA",
    },
  ],
}
const script: Script = {
  title: "El dato estaba; faltaba encontrarlo",
  premise: "Una búsqueda cotidiana revela trabajo invisible.",
  aha: "El costo estaba en perseguirlo.",
  ending: "Mira el recorrido, no sólo la pantalla.",
  relationship: {
    project: "Cotejo documentado",
    topic: "No hay tendencia demostrada",
    format: "Pregunta de apertura",
  },
  scenes: [
    {
      id: "s1",
      title: "La pregunta",
      visual: "POV del escritorio",
      spoken: "¿Dónde quedó ese dato?",
      onScreen: "Una pregunta",
      seconds: 8,
      shot: "SCREEN",
      voice: "VOICE_MODEL",
      requestId: "r2",
      sourceId: "project-one",
    },
    {
      id: "s2",
      title: "El recorrido",
      visual: "Diagrama de tres archivos",
      spoken: "El dato estaba disperso.",
      onScreen: "El recorrido",
      seconds: 8,
      shot: "GRAPHIC",
      voice: "VOICE_MODEL",
      requestId: null,
      sourceId: null,
    },
    {
      id: "s3",
      title: "El clic",
      visual: "Diagrama unificado",
      spoken: "Había que seguir el recorrido.",
      onScreen: "Menos búsquedas",
      seconds: 8,
      shot: "GRAPHIC",
      voice: "VOICE_MODEL",
      requestId: null,
      sourceId: null,
    },
  ],
  requests: [
    {
      id: "r1",
      kind: "CONFIRMATION",
      title: "¿Qué ocurrió realmente?",
      why: "No inventar vivencias",
      instructions: "Confirma o corrige la situación.",
      location: "",
      equipment: "",
      framing: "",
      seconds: 0,
      alternative: "Cambiar la historia",
    },
    {
      id: "r2",
      kind: "RECORDING",
      title: "Graba la pantalla",
      why: "Hacer visible el recorrido",
      instructions: "Usa datos de demostración.",
      location: "Escritorio",
      equipment: "Mac",
      framing: "Sólo la ventana",
      seconds: 10,
      alternative: "Captura explicada",
    },
  ],
}
async function setup() {
  const root = await mkdtemp(join(tmpdir(), "composition-test-"))
  roots.push(root)
  const store = createCompositionStore(root)
  const item = await store.proposal("generate-test", brief, async () => ({
    script: structuredClone(script),
    model: "fixture",
  }))
  return { root, store, item }
}
describe("local Composition lifecycle", () => {
  it("keeps generated proposals separate, rejects unknown facts and requires personal confirmation", async () => {
    const { store, item } = await setup()
    expect(item.status).toBe("PROPOSAL")
    expect(blockers(item)).toContain("Acepta primero la propuesta de historia.")
    await expect(
      store.mutate("ready-no-accept", {
        action: "ready",
        id: item.id,
        version: 1,
        scriptApproved: true,
        narrationApproved: true,
      }),
    ).rejects.toThrow("ACCEPT_PROPOSAL_FIRST")
    expect(() =>
      validateScript({ ...script, requests: script.requests.slice(1) }, brief),
    ).toThrow("EXPERIENCE_CONFIRMATION_REQUIRED")
    expect(() =>
      validateScript(
        {
          ...script,
          scenes: script.scenes.map((s) => ({ ...s, sourceId: "made-up" })),
        },
        brief,
      ),
    ).toThrow("UNKNOWN_SOURCE")
  })
  it("is idempotent and detects two-tab conflicts without overwriting", async () => {
    const { store, item } = await setup()
    const again = await store.proposal("generate-test", brief, async () => {
      throw Error("must not invoke model twice")
    })
    expect(again.id).toBe(item.id)
    const accepted = await store.mutate("accept-test", {
      action: "accept",
      id: item.id,
      version: 1,
    })
    expect(accepted.version).toBe(2)
    await expect(
      store.mutate("stale-edit", {
        action: "save",
        id: item.id,
        version: 1,
        script,
      }),
    ).rejects.toThrow("REVISION_CONFLICT")
    expect((await store.list())[0]?.version).toBe(2)
  })
  it("blocks missing recordings and unapproved synthetic narration, then creates a traceable package", async () => {
    const { store, item } = await setup()
    let i = await store.mutate("accept-test", {
      action: "accept",
      id: item.id,
      version: 1,
    })
    await expect(
      store.mutate("missing-all", {
        action: "ready",
        id: i.id,
        version: i.version,
        scriptApproved: true,
        narrationApproved: true,
      }),
    ).rejects.toThrow("HUMAN_INPUT_REQUIRED")
    await expect(
      store.mutate("pretend-material", {
        action: "request",
        id: i.id,
        version: i.version,
        requestId: "r2",
        status: "DONE",
        text: "ya",
      }),
    ).rejects.toThrow("MATERIAL_REQUIRED")
    i = await store.mutate("confirm-context", {
      action: "request",
      id: i.id,
      version: i.version,
      requestId: "r1",
      status: "DONE",
      text: "Confirmo la situación y su explicación.",
    })
    i = await store.attach({
      id: i.id,
      version: i.version,
      requestId: "r2",
      name: "screen.png",
      bytes: Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        Buffer.alloc(32),
      ]),
      commandId: "attach-test",
    })
    await expect(
      store.mutate("voice-not-approved", {
        action: "ready",
        id: i.id,
        version: i.version,
        scriptApproved: true,
        narrationApproved: false,
      }),
    ).rejects.toThrow("HUMAN_INPUT_REQUIRED")
    i = await store.mutate("ready-approved", {
      action: "ready",
      id: i.id,
      version: i.version,
      scriptApproved: true,
      narrationApproved: true,
    })
    const bundle = JSON.parse(await store.bundle(i.id))
    expect(i.status).toBe("READY")
    expect(bundle.sources[0].id).toBe("project-one")
    expect(bundle.humanAnswers.r1.text).toContain("Confirmo")
    expect(bundle.narration.generated).toBe(false)
    expect(bundle.publicationAuthorized).toBe(false)
    expect(bundle.assets[0].file).toBeUndefined()
  })
  it("keeps existing files after edits, invalidates readiness and survives a server restart", async () => {
    const { store, root, item } = await setup()
    let i = await store.mutate("accept-test", {
      action: "accept",
      id: item.id,
      version: 1,
    })
    i = await store.attach({
      id: i.id,
      version: i.version,
      requestId: "r2",
      name: "screen.png",
      bytes: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      commandId: "attach-test",
    })
    const asset = i.attachments[0]!
    i = await store.mutate("edit-story", {
      action: "save",
      id: i.id,
      version: i.version,
      script: { ...script, title: "Una historia revisada" },
    })
    expect(i.attachments).toHaveLength(1)
    expect(i.narrationApproved).toBe(false)
    expect(blockers(i)).toContain("Graba la pantalla")
    const restarted = createCompositionStore(root)
    expect((await restarted.list())[0]?.script.title).toBe(
      "Una historia revisada",
    )
    expect((await restarted.asset(asset.id)).bytes.length).toBe(8)
    await expect(restarted.bundle(i.id)).rejects.toThrow("NOT_READY")
  })
  it("rejects files with an untrusted type and never treats unavailable input as done", async () => {
    const { store, item } = await setup()
    let i = await store.mutate("accept-test", {
      action: "accept",
      id: item.id,
      version: 1,
    })
    await expect(
      store.attach({
        id: i.id,
        version: i.version,
        requestId: "r2",
        name: "looks-like.mp4",
        bytes: Buffer.from("<script>evil()</script>"),
        commandId: "bad-file",
      }),
    ).rejects.toThrow("FILE_TYPE_UNSUPPORTED")
    i = await store.mutate("not-available", {
      action: "request",
      id: i.id,
      version: i.version,
      requestId: "r2",
      status: "UNAVAILABLE",
      text: "No puedo grabarlo",
    })
    expect(blockers(i)).toContain("Graba la pantalla")
    expect(i.status).toBe("NEEDS_HUMAN")
  })
})

it("tracks several compositions from one Radar source without exhausting it or counting previews", async () => {
  const { withCompositionUsages } = await import("@/lib/presence-composition")
  const { store, item } = await setup()
  const rows = [{ id: "project-one", usage_count: 2, usage_state: "AVAILABLE" }]
  expect(withCompositionUsages(rows, [item])[0]).toEqual(rows[0])
  const accepted = await store.mutate("accept-source", {
    action: "accept",
    id: item.id,
    version: 1,
  })
  const second = { ...accepted, id: "another-story" }
  const result = withCompositionUsages(rows, [accepted, second])[0]!
  expect(result.usage_count).toBe(4)
  expect(result.usage_state).toBe("IN_USE")
  expect(result.adaptations).toHaveLength(2)
  expect(
    withCompositionUsages(
      [{ ...rows[0]!, usage_state: "EXHAUSTED" }],
      [accepted],
    )[0]?.usage_state,
  ).toBe("EXHAUSTED")
})

it("constrains model source aliases to the actual inventory and restores original IDs", async () => {
  const { compositionModelContext } = await import("@/lib/presence-composition")
  const context = compositionModelContext(brief)
  expect(context.input.sources[0]?.id).toBe("source_1")
  const generated = {
    ...script,
    captures: {
      capture1: { ...script.requests[1]!, owner: "HUMAN" },
      capture2: null,
    },
    scenes: script.scenes.map((s) => ({
      ...s,
      sourceId: s.sourceId ? "source_1" : null,
      requestId: s.requestId ? "capture1" : null,
    })),
  }
  expect(context.parse(generated).script.scenes[0]?.sourceId).toBe(
    "project-one",
  )
  expect(() =>
    context.parse({
      ...generated,
      scenes: generated.scenes.map((s) => ({ ...s, sourceId: "source_fake" })),
    }),
  ).toThrow()
  expect(
    context
      .parse(generated)
      .script.requests.some((r) => r.kind === "CONFIRMATION"),
  ).toBe(true)
  expect(brief.sources[0]?.id).toBe("project-one")
})

it("keeps generated graphics out of human requests and makes discarded stories recoverable", async () => {
  const { compositionModelContext } = await import("@/lib/presence-composition")
  const context = compositionModelContext(brief)
  const generated = {
    ...script,
    captures: {
      capture1: { ...script.requests[1]!, owner: "PRODUCTION" },
      capture2: null,
    },
    scenes: script.scenes.map((s) => ({
      ...s,
      sourceId: s.sourceId ? "source_1" : null,
      requestId: s.requestId ? "capture1" : null,
    })),
  }
  const result = context.parse(generated)
  expect(result.script.requests.map((r) => r.kind)).toEqual(["CONFIRMATION"])
  expect(result.script.scenes[0]?.shot).toBe("GRAPHIC")
  expect(result.script.scenes[0]?.requestId).toBe(null)
  const { store, item } = await setup()
  const hidden = await store.mutate("hide-qa", {
    action: "archive",
    id: item.id,
    version: 1,
  })
  expect(hidden.archived).toBe(true)
  await expect(
    store.mutate("edit-hidden", {
      action: "save",
      id: hidden.id,
      version: hidden.version,
      script,
    }),
  ).rejects.toThrow("STORY_ARCHIVED")
  const restored = await store.mutate("restore-qa", {
    action: "restore",
    id: hidden.id,
    version: hidden.version,
  })
  expect(restored.archived).toBe(false)
  expect(restored.script.title).toBe(item.script.title)
})
