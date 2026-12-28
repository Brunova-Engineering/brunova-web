import { editorialAccess } from "@/lib/editorial-access"
import { editorialMemory, memoryCommandSchema } from "@/lib/editorial-memory"
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
function fail(code: string, status: number) {
  return Response.json(
    { code },
    { status, headers: { "cache-control": "no-store" } },
  )
}
export async function GET(request: Request) {
  const access = await editorialAccess(request)
  if (access instanceof Response) return access
  const url = new URL(request.url),
    section = url.searchParams.get("section"),
    channel = url.searchParams.get("channel")
  if (
    !section ||
    section.length > 80 ||
    !["LinkedIn", "Instagram", "TikTok", "Facebook", "General"].includes(
      channel || "",
    )
  )
    return fail("INVALID_INPUT", 400)
  try {
    const store = await editorialMemory()
    const memory = await store.read(section, channel!)
    return Response.json(
      {
        memory,
        actor: access.actor,
        csrfToken: access.csrfToken,
        shared: true,
      },
      { headers: { "cache-control": "no-store" } },
    )
  } catch {
    return fail("MEMORY_UNAVAILABLE", 503)
  }
}
export async function POST(request: Request) {
  const access = await editorialAccess(request, true)
  if (access instanceof Response) return access
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return fail("INVALID_INPUT", 400)
  if (Number(request.headers.get("content-length")) > 40000)
    return fail("INPUT_TOO_LARGE", 413)
  let parsed
  try {
    const raw = await request.text()
    if (Buffer.byteLength(raw) > 40000) return fail("INPUT_TOO_LARGE", 413)
    parsed = memoryCommandSchema.safeParse(JSON.parse(raw))
  } catch {
    return fail("INVALID_INPUT", 400)
  }
  if (!parsed.success) return fail("INVALID_INPUT", 400)
  try {
    const store = await editorialMemory()
    return Response.json(
      { memory: await store.mutate(parsed.data, access.actor), shared: true },
      { headers: { "cache-control": "no-store" } },
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : ""
    if (message === "MEMORY_CONFLICT") return fail("MEMORY_CONFLICT", 409)
    if (
      message === "INVALID_INPUT" ||
      message === "MEMORY_TURN_NOT_FOUND" ||
      message.startsWith("REFERENCE_")
    )
      return fail(
        message.startsWith("REFERENCE_") ? message : "INVALID_INPUT",
        400,
      )
    return fail("MEMORY_UNAVAILABLE", 503)
  }
}
