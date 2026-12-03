import { constants } from "node:fs"
import { lstat, open, realpath, type FileHandle } from "node:fs/promises"
import { isAbsolute, join, resolve } from "node:path"
import { Readable } from "node:stream"

/**
 * GET/HEAD /api/presence-media/:assetId is a private file cache, never a URL proxy.
 * Call only after a verified VIEW_PRESENCE session. The UUID selects one fixed
 * filename in a read-only mount; URL/path inputs cannot select another source.
 * Whole-file 200, single byte range 206, invalid range 416. Missing 404,
 * unsafe/unavailable root 503, oversized registered file 413. Never public-cache.
 */
const maximumMediaBytes = 100 * 1024 * 1024
const assetIdPattern =
  /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i
const mediaTypes = [
  ["png", "image/png"],
  ["jpg", "image/jpeg"],
  ["jpeg", "image/jpeg"],
  ["webp", "image/webp"],
  ["mp4", "video/mp4"],
  ["webm", "video/webm"],
] as const

export function privateMediaHeaders(): Headers {
  return new Headers({
    "Cache-Control": "private, no-store, max-age=0",
    Vary: "Cookie",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Referrer-Policy": "no-referrer",
  })
}

export function mediaFailure(
  status: number,
  code: string,
  additional?: Record<string, string>,
): Response {
  const headers = privateMediaHeaders()
  headers.set("Content-Type", "application/json")
  for (const [key, value] of Object.entries(additional ?? {}))
    headers.set(key, value)
  return new Response(JSON.stringify({ error: code }), { status, headers })
}

export function mediaByteRange(
  value: string | null,
  size: number,
): { start: number; end: number } | null | false {
  if (!value) return null
  const match = /^bytes=(\d*)-(\d*)$/.exec(value)
  if (!match || (!match[1] && !match[2])) return false
  let start: number, end: number
  if (!match[1]) {
    const suffix = Number(match[2])
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return false
    start = Math.max(0, size - suffix)
    end = size - 1
  } else {
    start = Number(match[1])
    end = match[2] ? Number(match[2]) : size - 1
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) return false
    end = Math.min(end, size - 1)
  }
  return start >= 0 && start < size && end >= start ? { start, end } : false
}

function signatureMatches(bytes: Buffer, extension: string): boolean {
  if (extension === "png")
    return bytes
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  if (extension === "jpg" || extension === "jpeg")
    return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
  if (extension === "webp")
    return (
      bytes.toString("ascii", 0, 4) === "RIFF" &&
      bytes.toString("ascii", 8, 12) === "WEBP"
    )
  if (extension === "mp4") return bytes.toString("ascii", 4, 8) === "ftyp"
  return bytes.subarray(0, 4).equals(Buffer.from([26, 69, 223, 163]))
}

function missingFile(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    ["ENOENT", "ELOOP", "ENOTDIR"].includes(String(error.code))
  )
}

export async function readPresenceMedia(
  request: Request,
  assetId: string,
  directory = process.env.PRESENCE_MEDIA_ROOT ??
    "/var/lib/brunova-presence/media",
): Promise<Response> {
  if (!assetIdPattern.test(assetId)) return mediaFailure(404, "media_not_found")
  if (!isAbsolute(directory)) return mediaFailure(503, "media_unavailable")
  try {
    const rootInfo = await lstat(directory)
    if (
      rootInfo.isSymbolicLink() ||
      !rootInfo.isDirectory() ||
      (await realpath(directory)) !== resolve(directory)
    )
      return mediaFailure(503, "media_unavailable")
  } catch {
    return mediaFailure(503, "media_unavailable")
  }

  for (const [extension, mime] of mediaTypes) {
    let handle: FileHandle | undefined
    try {
      const path = join(directory, `${assetId.toLowerCase()}.${extension}`)
      const beforeOpen = await lstat(path)
      if (!beforeOpen.isFile() || beforeOpen.isSymbolicLink()) continue
      handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW)
      const info = await handle.stat()
      if (
        !info.isFile() ||
        info.dev !== beforeOpen.dev ||
        info.ino !== beforeOpen.ino
      ) {
        await handle.close()
        handle = undefined
        return mediaFailure(404, "media_not_found")
      }
      if (info.size > maximumMediaBytes) {
        await handle.close()
        handle = undefined
        return mediaFailure(413, "media_too_large")
      }
      const signature = Buffer.alloc(16)
      const { bytesRead } = await handle.read(signature, 0, signature.length, 0)
      if (
        !info.size ||
        !signatureMatches(signature.subarray(0, bytesRead), extension)
      ) {
        await handle.close()
        handle = undefined
        continue
      }
      const range = mediaByteRange(request.headers.get("Range"), info.size)
      if (range === false) {
        await handle.close()
        handle = undefined
        return mediaFailure(416, "invalid_media_range", {
          "Content-Range": `bytes */${info.size}`,
        })
      }
      const headers = privateMediaHeaders()
      headers.set("Content-Type", mime)
      headers.set("Accept-Ranges", "bytes")
      headers.set(
        "Content-Disposition",
        `inline; filename="${assetId.toLowerCase()}.${extension}"`,
      )
      const start = range?.start ?? 0,
        end = range?.end ?? info.size - 1
      headers.set("Content-Length", String(end - start + 1))
      if (range)
        headers.set("Content-Range", `bytes ${start}-${end}/${info.size}`)
      if (request.method === "HEAD") {
        await handle.close()
        handle = undefined
        return new Response(null, { status: range ? 206 : 200, headers })
      }
      // Backpressure and cancellation flow to the file stream; no whole-file buffer.
      const stream = handle.createReadStream({ start, end, autoClose: true })
      handle = undefined
      return new Response(
        Readable.toWeb(stream) as ReadableStream<Uint8Array>,
        { status: range ? 206 : 200, headers },
      )
    } catch (error) {
      await handle?.close().catch(() => {})
      if (missingFile(error)) continue
      return mediaFailure(503, "media_unavailable")
    }
  }
  return mediaFailure(404, "media_not_found")
}
