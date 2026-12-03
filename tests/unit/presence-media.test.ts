// @vitest-environment node
import {
  mkdtemp,
  writeFile,
  symlink,
  realpath,
  rm,
  open,
} from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { mediaByteRange, readPresenceMedia } from "@/lib/presence-media"

const id = "33144b82-415a-45de-8a22-2d1e16bb955b"
const otherId = "fc4ae5fa-13b0-41fd-ad52-e4d902ec3214"
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  Buffer.from("synthetic-image-bytes"),
])
const mp4 = Buffer.concat([
  Buffer.from([0, 0, 0, 24]),
  Buffer.from("ftypmp42synthetic-video-data"),
])
let root = ""
beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), "brunova-media-")))
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
  vi.unstubAllEnvs()
})
const req = (headers?: HeadersInit, method = "GET") =>
  new Request(`https://brunova.mx/api/presence-media/${id}`, {
    headers,
    method,
  })

it("streams exact registered image bytes privately with the verified MIME", async () => {
  await writeFile(join(root, `${id}.png`), png)
  const response = await readPresenceMedia(req(), id, root)
  expect(response.status).toBe(200)
  expect(response.headers.get("Content-Type")).toBe("image/png")
  expect(response.headers.get("Cache-Control")).toContain("private, no-store")
  expect(response.headers.get("Vary")).toBe("Cookie")
  expect(response.headers.get("Cross-Origin-Resource-Policy")).toBe(
    "same-origin",
  )
  expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff")
  expect(Buffer.from(await response.arrayBuffer())).toEqual(png)
})

it("serves bounded video byte ranges, suffixes and HEAD without a whole-file response", async () => {
  await writeFile(join(root, `${id}.mp4`), mp4)
  const response = await readPresenceMedia(
    req({ Range: "bytes=4-11" }),
    id,
    root,
  )
  expect(response.status).toBe(206)
  expect(response.headers.get("Content-Type")).toBe("video/mp4")
  expect(response.headers.get("Content-Range")).toBe(`bytes 4-11/${mp4.length}`)
  expect(response.headers.get("Content-Length")).toBe("8")
  expect(Buffer.from(await response.arrayBuffer())).toEqual(mp4.subarray(4, 12))
  const suffix = await readPresenceMedia(req({ Range: "bytes=-4" }), id, root)
  expect(Buffer.from(await suffix.arrayBuffer())).toEqual(mp4.subarray(-4))
  const head = await readPresenceMedia(req(undefined, "HEAD"), id, root)
  expect(head.status).toBe(200)
  expect(head.headers.get("Content-Length")).toBe(String(mp4.length))
  expect(await head.text()).toBe("")
})

it("rejects invalid or multipart ranges with an accurate unsatisfied range", async () => {
  await writeFile(join(root, `${id}.mp4`), mp4)
  for (const Range of [
    "bytes=999-",
    "bytes=10-2",
    "bytes=0-1,3-4",
    "bytes=-0",
    "garbage",
  ]) {
    const response = await readPresenceMedia(req({ Range }), id, root)
    expect(response.status).toBe(416)
    expect(response.headers.get("Content-Range")).toBe(`bytes */${mp4.length}`)
  }
})

it("never accepts paths, URLs, symlinks or unverified file contents", async () => {
  await writeFile(join(root, "outside.png"), png)
  await symlink(join(root, "outside.png"), join(root, `${id}.png`))
  expect((await readPresenceMedia(req(), id, root)).status).toBe(404)
  for (const value of [
    "../../outside",
    "https://example.invalid/x",
    `${id}.png`,
    "%2e%2e",
  ])
    expect((await readPresenceMedia(req(), value, root)).status).toBe(404)
  await writeFile(join(root, `${otherId}.png`), "<html>not an image</html>")
  expect((await readPresenceMedia(req(), otherId, root)).status).toBe(404)
  await symlink(root, join(root, "linked-root"))
  expect(
    (await readPresenceMedia(req(), otherId, join(root, "linked-root"))).status,
  ).toBe(503)
  expect((await readPresenceMedia(req(), id, "relative-path")).status).toBe(503)
})

it("bounds the file size before streaming and returns unavailable for a missing mount", async () => {
  const file = await open(join(root, `${id}.mp4`), "w")
  await file.truncate(100 * 1024 * 1024 + 1)
  await file.close()
  expect((await readPresenceMedia(req(), id, root)).status).toBe(413)
  expect(
    (await readPresenceMedia(req(), id, join(root, "missing"))).status,
  ).toBe(503)
})

describe("range arithmetic", () => {
  it("clamps a past-end range while rejecting unsafe integers", () => {
    expect(mediaByteRange("bytes=0-999", 20)).toEqual({ start: 0, end: 19 })
    expect(mediaByteRange("bytes=9007199254740993-", 20)).toBe(false)
    expect(mediaByteRange(null, 20)).toBeNull()
  })
})
