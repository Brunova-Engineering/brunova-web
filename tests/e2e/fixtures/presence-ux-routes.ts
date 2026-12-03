import type { Page } from "@playwright/test"
import { presenceFixture, editorialImage, videoBase64 } from "./presence-data"

type Row = Record<string, unknown> & { id: string }
export type Mutation = {
  path: string
  body: Record<string, unknown>
  csrf?: string
}
const date = "2026-12-03T17:00:00.000Z"

export async function uxRoutes(
  page: Page,
  options: {
    long?: boolean
    empty?: boolean
    failOnce?: string
    conflictOnce?: string
    failReadOnce?: string
    holdRead?: string
  } = {},
) {
  const original = presenceFixture()
  const data: Record<string, Row[]> = {}
  for (const [key, rows] of Object.entries(original))
    if (Array.isArray(rows)) data[key] = structuredClone(rows) as Row[]
  for (const table of ["ideas", "drafts", "assets"])
    data[table] = data[table]!.map((item) => ({
      ...item,
      updated_at: date,
      priority: "NORMAL",
      effective_priority: "NORMAL",
    }))
  data.ideas![0]!.status = "BACKLOG"
  data.ideas!.push({
    ...data.ideas![0]!,
    id: "idea-inbox",
    title: "Una idea propia por investigar",
    angle: "Explicar un proceso con palabras sencillas",
    status: "RESEARCH_REQUIRED",
    source_url: "",
    source_note: "",
    priority: "HIGH",
  })
  data.ideas!.push({
    ...data.ideas![0]!,
    id: "idea-archived",
    title: "Idea que puedo recuperar",
    status: "ARCHIVED",
  })
  data.drafts!.push({
    ...data.drafts![0]!,
    id: "draft-discarded",
    body: "Una pieza que descarté por accidente.",
    status: "DISCARDED",
  })
  data.assets!.push({
    ...data.assets![0]!,
    id: "22222222-2222-4222-8222-222222222222",
    draft_id: "draft-discarded",
    status: "DISCARDED",
  })
  data.metric_snapshots = [
    {
      id: "metric-published",
      draft_id: "draft-published",
      observed_at: date,
      source_url: "https://www.facebook.com/brunova/posts/fixture",
      impressions: 100,
      views: 100,
      comments: 3,
      shares: 2,
      saves: 1,
      clicks: 4,
    },
  ]
  data.channel_snapshots = [
    {
      id: "channel-1",
      platform: "LINKEDIN",
      observed_at: date,
      source_url: "https://www.linkedin.com/company/brunova/",
      followers: 10,
      published_posts: 1,
      source_note: "Cuenta de prueba con observación visible",
    },
  ]
  data.ad_proposals = [
    {
      id: "ad-1",
      draft_id: "draft-published",
      hypothesis: "Una hipótesis clara para evaluar con evidencia",
      audience: "Responsables de operaciones",
      budget_cents: 1000,
      status: "IN_REVIEW",
      created_at: date,
    },
  ]
  if (options.long) {
    const long = "PalabraLargaSinEspacios".repeat(38)
    data.ideas![0]!.source_note = long
    data.ideas![0]!.source_url = `https://example.invalid/${"fuente".repeat(150)}`
    data.ideas![0]!.angle = `Una explicación legible. ${long}`
    data.assets![0]!.rights_note = long
    data.interactions![0]!.summary = long
    data.ad_proposals![0]!.hypothesis = long
  }
  if (options.empty) for (const key of Object.keys(data)) data[key] = []
  const dashboard = structuredClone(original.dashboard) as Record<
    string,
    unknown
  >
  const mutations: Mutation[] = []
  const reads: string[] = []
  const idempotent = new Map<string, unknown>()
  let version = 1
  let failed = false
  let conflicted = false
  let failedRead = false
  let held = false
  let releaseRead!: () => void
  const readGate = new Promise<void>((resolve) => {
    releaseRead = resolve
  })
  function currentDashboard() {
    const active = new Set(dashboard.activePlatforms as string[])
    return {
      ...dashboard,
      ideas: data.ideas!.filter((i) => i.status !== "ARCHIVED").length,
      drafts: data.drafts!.length,
      activeAwaitingReview: data.drafts!.filter(
        (d) => active.has(String(d.platform)) && d.status === "IN_REVIEW",
      ).length,
      activeAssetsAwaitingReview: data.assets!.filter(
        (a) => a.status === "IN_REVIEW",
      ).length,
      approved: data.drafts!.filter((d) => d.status === "APPROVED").length,
      published: data.drafts!.filter((d) => d.status === "PUBLISHED").length,
    }
  }
  await page.route("**/api/presence/v1/**", async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace(
      "/api/presence/v1/",
      "",
    )
    if (request.method() === "GET") {
      reads.push(path)
      if (options.holdRead === path && !held) {
        held = true
        await readGate
      }
      if (options.failReadOnce === path && !failedRead) {
        failedRead = true
        await route.fulfill({
          status: 503,
          json: { code: "PRESENCE_UNAVAILABLE" },
        })
        return
      }
      const specific = path.match(/^(ideas|drafts)\/([^/]+)$/)
      if (specific) {
        await route.fulfill({
          json: {
            item: data[specific[1]!]!.find((item) => item.id === specific[2]),
          },
        })
        return
      }
      const url = new URL(request.url())
      const status = url.searchParams.get("status")
      if (status && ["ideas", "drafts"].includes(path)) {
        const filtered = data[path]!.filter((item) => item.status === status)
        const offset = Number(url.searchParams.get("cursor") || "0")
        const limit = Number(url.searchParams.get("limit") || "50")
        await route.fulfill({
          json: {
            items: filtered.slice(offset, offset + limit),
            limit,
            hasMore: offset + limit < filtered.length,
            nextCursor:
              offset + limit < filtered.length ? String(offset + limit) : null,
          },
        })
        return
      }
      await route.fulfill({
        json:
          path === "dashboard"
            ? currentDashboard()
            : { items: data[path] ?? [] },
      })
      return
    }
    const body = request.postDataJSON() as Record<string, unknown>
    mutations.push({ path, body, csrf: request.headers()["x-csrf-token"] })
    if (options.failOnce === path && !failed) {
      failed = true
      await route.abort("connectionfailed")
      return
    }
    if (options.conflictOnce === path && !conflicted) {
      conflicted = true
      await route.fulfill({
        status: 409,
        json: { code: "EDITORIAL_VERSION_CONFLICT" },
      })
      return
    }
    const command = String(body.commandId)
    if (idempotent.has(command)) {
      await route.fulfill({ json: idempotent.get(command) })
      return
    }
    const match = path.match(
      /^(ideas|drafts)\/([^/]+)\/(archive|discard|restore|priority|review|package-review|revision)$/,
    )
    if (match) {
      const [_, kind, itemId, action] = match
      void _
      const item = data[kind!]!.find((row) => row.id === itemId)
      if (!item) {
        await route.fulfill({
          status: 404,
          json: { code: "EDITORIAL_ITEM_NOT_FOUND" },
        })
        return
      }
      if (
        body.expectedUpdatedAt &&
        body.expectedUpdatedAt !== item.updated_at
      ) {
        await route.fulfill({
          status: 409,
          json: { code: "EDITORIAL_VERSION_CONFLICT" },
        })
        return
      }
      if (action === "archive" || action === "discard") {
        item.previous_status = item.status
        item.status = kind === "ideas" ? "ARCHIVED" : "DISCARDED"
      }
      if (action === "restore")
        item.status =
          item.previous_status ?? (kind === "ideas" ? "BACKLOG" : "IN_REVIEW")
      if (action === "priority") item.priority = body.priority
      if (action === "review" || action === "package-review")
        item.status = body.decision
      if (action === "revision") item.body = body.body
      item.updated_at = `2026-12-03T17:01:${String(version++).padStart(2, "0")}.000Z`
      const receipt = {
        item,
        draft: item,
        event: { id: `event-${version}`, item_id: item.id },
        revision: { id: `revision-${version}` },
      }
      idempotent.set(command, structuredClone(receipt))
      await route.fulfill({ json: receipt })
      return
    }
    const kind = path === "ideas/intake" ? "ideas" : path
    if (data[kind]) {
      const item: Row = {
        id: `${kind}-created-${mutations.length}`,
        ...body,
        created_at: date,
        updated_at: date,
        status: path === "ideas/intake" ? "RESEARCH_REQUIRED" : "IN_REVIEW",
        angle: body.brief ?? body.angle,
        idea_id: body.ideaId,
        draft_id: body.draftId,
        interaction_id: body.interactionId,
        observed_at: body.observedAt,
        proposed_for: body.proposedFor,
        published_posts: body.publishedPosts ?? null,
        explicit_interest: body.explicitInterest ? 1 : 0,
        asset_url: body.assetUrl,
        rights_basis: body.rightsBasis,
        rights_note: body.rightsNote,
        visual_brief: body.visualBrief ?? null,
        budget_cents: body.budgetCents,
        source_url: body.sourceUrl ?? "",
        source_note: body.sourceNote ?? "",
        priority: body.priority ?? "NORMAL",
      }
      data[kind]!.push(item)
      const receipt = { ...item, item, event: { id: `event-${version++}` } }
      idempotent.set(command, receipt)
      await route.fulfill({ json: receipt })
      return
    }
    await route.fulfill({ json: { ok: true } })
  })
  await page.route("**/api/presence-media/**", (route) =>
    route.fulfill({ contentType: "image/svg+xml", body: editorialImage }),
  )
  await page.route("https://media.example.test/**", (route) =>
    route.fulfill(
      route.request().url().endsWith(".mp4")
        ? { contentType: "video/mp4", body: Buffer.from(videoBase64, "base64") }
        : { contentType: "image/svg+xml", body: editorialImage },
    ),
  )
  await page.route("https://drive.google.com/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><html><body>Material de prueba</body></html>",
    }),
  )
  return { data, reads, mutations, dashboard, releaseRead }
}
