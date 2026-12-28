import { normalizeReferenceUrl } from "./presence-references"
export type PublicPlayback = {
  kind: "video"
  src: string
  poster: string | null
  width: number
  height: number
  author: string
}
function cdnUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 6000) return null
  try {
    const url = new URL(value)
    return url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      ["cdninstagram.com", "fbcdn.net"].some(
        (host) => url.hostname === host || url.hostname.endsWith("." + host),
      )
      ? url.toString()
      : null
  } catch {
    return null
  }
}
export function parsePublicPlayback(
  html: string,
  shortcode: string,
): PublicPlayback | null {
  if (html.length > 2_000_000) return null
  try {
    const encoded = html.match(/"contextJSON":("(?:\\.|[^"\\])*")/)
    if (!encoded) return null
    const data = JSON.parse(JSON.parse(encoded[1]!))
    const media = data.gql_data?.shortcode_media
    if (
      data.context?.shortcode !== shortcode ||
      data.context?.copyright_blocked !== false ||
      media?.shortcode !== shortcode ||
      media?.is_video !== true
    )
      return null
    const src = cdnUrl(media.video_url)
    const width = media.dimensions?.width,
      height = media.dimensions?.height
    if (
      !src ||
      !Number.isFinite(width) ||
      !Number.isFinite(height) ||
      width < 1 ||
      height < 1 ||
      width > 10000 ||
      height > 10000
    )
      return null
    return {
      kind: "video",
      src,
      poster: cdnUrl(media.display_url),
      width,
      height,
      author:
        typeof media.owner?.username === "string"
          ? media.owner.username.slice(0, 80)
          : "Instagram",
    }
  } catch {
    return null
  }
}
const cache = new Map<string, { value: PublicPlayback | null; until: number }>()
export async function publicInstagramPlayback(
  input: string,
): Promise<PublicPlayback | null> {
  const url = new URL(normalizeReferenceUrl(input, "Instagram"))
  const code = url.pathname.match(/^\/(?:p|reel|reels|tv)\/([\w-]+)\/?$/)?.[1]
  if (!code) return null
  const cached = cache.get(code)
  if (cached && cached.until > Date.now()) return cached.value
  let value: PublicPlayback | null = null
  try {
    const response = await fetch(`https://www.instagram.com/p/${code}/embed/`, {
      signal: AbortSignal.timeout(6000),
      redirect: "manual",
      cache: "no-store",
    })
    if (
      response.ok &&
      response.headers.get("content-type")?.includes("text/html") &&
      Number(response.headers.get("content-length") || 0) <= 2_000_000 &&
      response.body
    ) {
      const reader = response.body.getReader(),
        chunks: Uint8Array[] = []
      let size = 0
      try {
        while (true) {
          const { done, value: chunk } = await reader.read()
          if (done) break
          size += chunk.byteLength
          if (size > 2_000_000) {
            await reader.cancel()
            break
          }
          chunks.push(chunk)
        }
        if (size <= 2_000_000)
          value = parsePublicPlayback(
            Buffer.concat(chunks).toString("utf8"),
            code,
          )
      } finally {
        reader.releaseLock()
      }
    }
  } catch {
    /* Public metadata is optional: preserve the platform embed on failure. */
  }
  if (cache.size >= 50) cache.delete(cache.keys().next().value!)
  cache.set(code, { value, until: Date.now() + (value ? 120_000 : 15_000) })
  return value
}
