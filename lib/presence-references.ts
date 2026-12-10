import { z } from "zod"
export const creativeAspects = [
  "Gancho",
  "Estilo visual",
  "Tono",
  "Estructura",
  "Ritmo",
  "Forma de explicar",
] as const
export const referenceInputSchema = z.object({
  id: z.string().uuid(),
  url: z.string().trim().max(2000),
  note: z.string().trim().max(600),
  aspects: z.array(z.enum(creativeAspects)).max(6),
})
export type CreativeReference = z.infer<typeof referenceInputSchema> & {
  actor: string
  updatedAt: string
}
const hosts: Record<string, string[]> = {
  LinkedIn: ["linkedin.com", "lnkd.in"],
  Instagram: ["instagram.com"],
  TikTok: ["tiktok.com"],
  Facebook: ["facebook.com", "fb.watch"],
}
export function normalizeReferenceUrl(input: string, channel: string) {
  let url: URL
  try {
    url = new URL(input.trim())
  } catch {
    throw Error("REFERENCE_INVALID_URL")
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port)
    throw Error("REFERENCE_INVALID_URL")
  const matches = (host: string) =>
    url.hostname === host || url.hostname.endsWith("." + host)
  if (!hosts[channel]?.some(matches)) throw Error("REFERENCE_WRONG_CHANNEL")
  for (const key of [...url.searchParams.keys()])
    if (/^(utm_|fbclid$|igsh$|igshid$|mibextid$|trackingId$|trk$)/i.test(key))
      url.searchParams.delete(key)
  url.hash = ""
  url.searchParams.sort()
  return url.toString()
}

export function referenceEmbedUrl(
  input: string,
  channel: string,
): string | null {
  let url: URL
  try {
    url = new URL(normalizeReferenceUrl(input, channel))
  } catch {
    return null
  }
  if (channel === "Instagram") {
    const post = url.pathname.match(/^\/(p|reel|reels|tv)\/([\w-]+)\/?$/)
    if (post)
      return `https://www.instagram.com/${post[1] === "reels" ? "reel" : post[1]}/${post[2]}/embed/`
  }
  if (channel === "TikTok") {
    const post = url.pathname.match(/\/video\/(\d+)/)
    if (post)
      return `https://www.tiktok.com/player/v1/${post[1]}?autoplay=0&description=1`
  }
  if (channel === "LinkedIn") {
    const post = url.pathname.match(/(?:activity-|urn:li:activity:)(\d+)/)
    if (post)
      return `https://www.linkedin.com/embed/feed/update/urn:li:activity:${post[1]}`
  }
  if (
    channel === "Facebook" &&
    /\/(posts|videos|reel)\/|story_fbid=/.test(url.pathname + url.search)
  )
    return `https://www.facebook.com/plugins/post.php?href=${encodeURIComponent(url.toString())}&show_text=true&width=350`
  return null
}
