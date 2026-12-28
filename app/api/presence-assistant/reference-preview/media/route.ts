import { z } from "zod"
import { editorialAccess } from "@/lib/editorial-access"
import { editorialMemory } from "@/lib/editorial-memory"
import { publicInstagramPlayback } from "@/lib/presence-public-playback"
export const runtime = "nodejs"
export const dynamic = "force-dynamic"
const limit = 50_000_000
const privateHeaders = {
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff",
  "x-robots-tag": "noindex, nofollow",
}
function fail(code: string, status: number) {
  return Response.json({ code }, { status, headers: privateHeaders })
}
export async function GET(request: Request) {
  const access = await editorialAccess(request)
  if (access instanceof Response) return access
  const id = z
    .string()
    .uuid()
    .safeParse(new URL(request.url).searchParams.get("referenceId"))
  if (!id.success) return fail("INVALID_INPUT", 400)
  const range = request.headers.get("range")
  if (
    range &&
    (!/^bytes=\d*-\d*$/.test(range) || range === "bytes=-" || range.length > 50)
  )
    return fail("INVALID_RANGE", 416)
  try {
    const memory = await (await editorialMemory()).read("Rumbo", "Instagram")
    const reference = memory.references?.find((item) => item.id === id.data)
    if (!reference) return fail("REFERENCE_NOT_FOUND", 404)
    const playback = await publicInstagramPlayback(reference.url)
    if (!playback) return fail("PLAYBACK_UNAVAILABLE", 502)
    const controller = new AbortController()
    const cancel = () => controller.abort()
    request.signal.addEventListener("abort", cancel, { once: true })
    const timer = setTimeout(cancel, 60000)
    let upstream: Response
    try {
      upstream = await fetch(playback.src, {
        headers: range ? { Range: range } : {},
        redirect: "manual",
        signal: controller.signal,
        cache: "no-store",
      })
    } catch {
      clearTimeout(timer)
      request.signal.removeEventListener("abort", cancel)
      return fail("PLAYBACK_UNAVAILABLE", 502)
    }
    if (
      ![200, 206].includes(upstream.status) ||
      !upstream.headers.get("content-type")?.startsWith("video/") ||
      Number(upstream.headers.get("content-length") || 0) > limit ||
      !upstream.body
    ) {
      await upstream.body?.cancel()
      clearTimeout(timer)
      request.signal.removeEventListener("abort", cancel)
      return fail("PLAYBACK_UNAVAILABLE", 502)
    }
    const headers = new Headers(privateHeaders)
    for (const name of [
      "content-type",
      "content-length",
      "content-range",
      "accept-ranges",
    ]) {
      const value = upstream.headers.get(name)
      if (value) headers.set(name, value)
    }
    const reader = upstream.body.getReader()
    let sent = 0,
      closed = false
    function cleanup() {
      if (closed) return
      closed = true
      clearTimeout(timer)
      request.signal.removeEventListener("abort", cancel)
      reader.releaseLock()
    }
    const body = new ReadableStream<Uint8Array>({
      async pull(output) {
        try {
          const chunk = await reader.read()
          if (chunk.done) {
            cleanup()
            output.close()
            return
          }
          sent += chunk.value.byteLength
          if (sent > limit) {
            await reader.cancel()
            cleanup()
            output.error(Error("MEDIA_TOO_LARGE"))
            return
          }
          output.enqueue(chunk.value)
        } catch (error) {
          cleanup()
          output.error(error)
        }
      },
      async cancel() {
        try {
          controller.abort()
          await reader.cancel()
        } finally {
          cleanup()
        }
      },
    })
    return new Response(body, { status: upstream.status, headers })
  } catch {
    return fail("PLAYBACK_UNAVAILABLE", 502)
  }
}
