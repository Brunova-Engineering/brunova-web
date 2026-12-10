import { readFile } from "node:fs/promises"
import { localEditorialPreview } from "@/lib/editorial-access"
export const dynamic = "force-dynamic"
export async function GET(
  request: Request,
  ctx: { params: Promise<{ path: string[] }> },
) {
  if (!localEditorialPreview()) return new Response(null, { status: 404 })
  const data = JSON.parse(
    await readFile(process.cwd() + "/local-preview-data.json", "utf8"),
  )
  const { path } = await ctx.params
  const key = path[0] || ""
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
export async function POST() {
  return Response.json(
    {
      code: "LOCAL_PREVIEW_ONLY",
      message: "Vista local: no se modifica producción.",
    },
    { status: 409 },
  )
}
export const PATCH = POST
export const DELETE = POST
