import { compositionStore } from "@/lib/local-presence-composition"
import { withCompositionUsages } from "@/lib/presence-composition"
import { readFile } from "node:fs/promises"
import {
  readLocalRadar,
  readLocalPresenceRuntime,
} from "@/lib/local-presence-radar"
import {
  explorationPreview,
  radarPreview,
} from "@/lib/local-presence-exploration"
import { editorialAccess } from "@/lib/editorial-access"
import { localEditorialPreview } from "@/lib/editorial-access"
export const dynamic = "force-dynamic"
export async function GET(
  request: Request,
  ctx: { params: Promise<{ path: string[] }> },
) {
  if (!localEditorialPreview()) return new Response(null, { status: 404 })
  if (
    !["localhost", "127.0.0.1", "[::1]"].includes(new URL(request.url).hostname)
  )
    return new Response(null, { status: 404 })
  const { path } = await ctx.params
  if (path[0] === "radar") {
    if (
      !["localhost", "127.0.0.1", "[::1]"].includes(
        new URL(request.url).hostname,
      )
    )
      return new Response(null, { status: 404 })
    try {
      const radar = await readLocalRadar()
      return Response.json({
        ...radar,
        items: withCompositionUsages(
          await radarPreview.list(radar.items),
          await compositionStore.list(),
        ),
        adaptations: [
          ...(radar.adaptations || []),
          ...(await radarPreview.adaptations()),
        ],
      })
    } catch {
      return Response.json({ code: "RADAR_UNAVAILABLE" }, { status: 503 })
    }
  }
  const data = JSON.parse(
    await readFile(process.cwd() + "/local-preview-data.json", "utf8"),
  )
  const key = path[0] || ""
  if (key === "dashboard" && data.dashboard) {
    const runtime = await readLocalPresenceRuntime()
    if (runtime) {
      data.dashboard.localRuntime = { available: runtime.available }
      data.dashboard.latestRuns = [
        ...(runtime.run ? [runtime.run] : []),
        ...(data.dashboard.latestRuns || []).filter(
          (run: { status: string }) => run.status !== "RUNNING",
        ),
      ]
    }
    const localDrafts = await radarPreview.adaptedDrafts(),
      localIdeas = await radarPreview.adaptedIdeas()
    data.dashboard.ideas += localIdeas.length
    data.dashboard.drafts += localDrafts.length
    data.dashboard.awaitingReview += localDrafts.filter(
      (d) => d.status === "IN_REVIEW",
    ).length
    data.dashboard.activeAwaitingReview += localDrafts.filter(
      (d) =>
        d.status === "IN_REVIEW" &&
        data.dashboard.activePlatforms.includes(d.platform),
    ).length
  }
  if (key === "ideas" && data.ideas?.items)
    data.ideas.items = [
      ...(await explorationPreview.list(data.ideas.items)),
      ...(await radarPreview.adaptedIdeas()),
    ]
  if (key === "drafts" && data.drafts?.items)
    data.drafts.items = [
      ...data.drafts.items,
      ...(await radarPreview.adaptedDrafts()),
    ]
  type PreviewResource = {
    items?: { id?: string; status?: string }[]
    [key: string]: unknown
  }
  const db = data as Record<string, PreviewResource> & {
    dashboard: { workPlan: unknown }
  }
  if (key === "publishing") return Response.json({ channels: [], jobs: [] })
  if (key === "learning")
    return Response.json({
      summary: {
        attributed_interactions: 0,
        human_attested_won: 0,
        human_attested_collected: 0,
      },
      items: [],
    })
  if (key === "work_plan") return Response.json(db.dashboard.workPlan)
  if (path.length > 1)
    return Response.json({
      item: db[key]?.items?.find((x) => x.id === path[1]),
    })
  const value = db[key] ?? { items: [] }
  const status = new URL(request.url).searchParams.get("status")
  return Response.json(
    status && value.items
      ? { ...value, items: value.items.filter((x) => x.status === status) }
      : value,
  )
}
export async function POST(
  request: Request,
  ctx: { params: Promise<{ path: string[] }> },
) {
  if (!localEditorialPreview()) return new Response(null, { status: 404 })
  if (
    !["localhost", "127.0.0.1", "[::1]"].includes(new URL(request.url).hostname)
  )
    return new Response(null, { status: 404 })
  const access = await editorialAccess(request, true)
  if (access instanceof Response) return access
  if (request.headers.get("x-csrf-token") !== "local-preview")
    return Response.json({ code: "CSRF_REQUIRED" }, { status: 403 })
  const { path } = await ctx.params
  if (
    path[0] === "radar" &&
    path.length === 3 &&
    ["priority", "archive", "restore", "exhaust", "reopen", "adapt"].includes(
      path[2] || "",
    )
  ) {
    try {
      const radar = await readLocalRadar()
      const result = await radarPreview.mutate(
        path,
        await request.json().catch(() => null),
        radar.items,
      )
      return Response.json(result.body, { status: result.status })
    } catch {
      return Response.json({ code: "RADAR_UNAVAILABLE" }, { status: 503 })
    }
  }
  if (path.length === 1 && path[0] === "drafts") {
    const result = await radarPreview.createDraft(
      await request.json().catch(() => null),
    )
    return Response.json(result.body, { status: result.status })
  }
  if (
    path[0] === "ideas" &&
    ((path.length === 2 && path[1] === "intake") ||
      (path.length === 3 &&
        ["priority", "archive", "restore"].includes(path[2] || "")))
  ) {
    const base = JSON.parse(
      await readFile(process.cwd() + "/local-preview-data.json", "utf8"),
    )
    const result = await explorationPreview.mutate(
      path,
      await request.json().catch(() => null),
      base.ideas?.items || [],
    )
    return Response.json(result.body, { status: result.status })
  }
  return Response.json(
    {
      code: "LOCAL_PREVIEW_ONLY",
      message: "Vista local: no se modifica producción.",
    },
    { status: 409 },
  )
}
export async function PATCH() {
  return Response.json({ code: "LOCAL_PREVIEW_ONLY" }, { status: 409 })
}
export const DELETE = PATCH
