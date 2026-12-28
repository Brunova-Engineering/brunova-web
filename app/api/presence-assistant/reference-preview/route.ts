import { z } from "zod"
import { editorialAccess } from "@/lib/editorial-access"
import { editorialMemory } from "@/lib/editorial-memory"
import { publicInstagramPlayback } from "@/lib/presence-public-playback"
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
const headers = {
  "cache-control": "private, no-store",
  "x-robots-tag": "noindex, nofollow",
}
export async function GET(request: Request) {
  const access = await editorialAccess(request)
  if (access instanceof Response) return access
  const params = new URL(request.url).searchParams
  const id = z.string().uuid().safeParse(params.get("referenceId"))
  if (!id.success || params.get("channel") !== "Instagram")
    return Response.json({ code: "INVALID_INPUT" }, { status: 400, headers })
  try {
    const store = await editorialMemory()
    const memory = await store.read("Rumbo", "Instagram")
    const reference = memory.references?.find((item) => item.id === id.data)
    if (!reference)
      return Response.json(
        { code: "REFERENCE_NOT_FOUND" },
        { status: 404, headers },
      )
    const playback = await publicInstagramPlayback(reference.url)
    return Response.json({ playback }, { headers })
  } catch {
    return Response.json(
      { code: "MEMORY_UNAVAILABLE" },
      { status: 503, headers },
    )
  }
}
