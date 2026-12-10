"use client"
import { useEffect, useRef, useState } from "react"
import type { PublicPlayback } from "@/lib/presence-public-playback"
import { referenceEmbedUrl } from "@/lib/presence-references"

// Instagram's own embed.js uses MEASURE messages for responsive height.
// Accept only the selected iframe and its exact platform origin, never arbitrary messages.
export function measuredEmbedHeight(
  event: Pick<MessageEvent, "origin" | "source" | "data">,
  source: Window | null,
  origin: string,
): number | null {
  if (!source || event.source !== source || event.origin !== origin) return null
  try {
    const message =
      typeof event.data === "string" ? JSON.parse(event.data) : event.data
    const height = message?.type === "MEASURE" ? message.details?.height : null
    return typeof height === "number" &&
      Number.isFinite(height) &&
      height >= 200 &&
      height <= 3000
      ? Math.ceil(height)
      : null
  } catch {
    return null
  }
}
export function ReferencePreview({
  url,
  channel,
  referenceId,
}: {
  url: string
  channel: string
  referenceId?: string
}) {
  const [playback, setPlayback] = useState<PublicPlayback | null>(null)
  const [mediaFailed, setMediaFailed] = useState(false)
  useEffect(() => {
    if (!referenceId || channel !== "Instagram") return
    const controller = new AbortController()
    void fetch(
      `/api/presence-assistant/reference-preview?channel=Instagram&referenceId=${encodeURIComponent(referenceId)}`,
      { signal: controller.signal, cache: "no-store" },
    )
      .then(async (response) => {
        if (!response.ok) return
        const data = await response.json()
        if (!controller.signal.aborted) setPlayback(data.playback || null)
      })
      .catch(() => {})
    return () => controller.abort()
  }, [referenceId, channel])
  const embed = referenceEmbedUrl(url, channel)
  const frame = useRef<HTMLIFrameElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<number | null>(null)
  const [fallbackHeight, setFallbackHeight] = useState(720)
  useEffect(() => {
    if (!embed) return
    const origin = new URL(embed).origin
    const receive = (event: MessageEvent) => {
      const next = measuredEmbedHeight(
        event,
        frame.current?.contentWindow || null,
        origin,
      )
      if (next !== null) setHeight(next)
    }
    window.addEventListener("message", receive)
    const resize = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width || 350
      const portrait = /\/(reel|reels|tv|video)\//.test(url)
      setFallbackHeight(
        Math.ceil(
          channel === "Instagram"
            ? width * (portrait ? 16 / 9 : 1.25) + 220
            : channel === "TikTok"
              ? (width * 16) / 9 + 140
              : channel === "Facebook"
                ? width * 1.25 + 260
                : 700,
        ),
      )
    })
    if (box.current) resize.observe(box.current)
    return () => {
      window.removeEventListener("message", receive)
      resize.disconnect()
    }
  }, [embed, channel, url])
  return (
    <>
      <div className="channel-references__preview" ref={box}>
        {playback && !mediaFailed ? (
          <div className="channel-references__owned-player">
            <div className="channel-references__player-heading">
              <span>Instagram · @{playback.author}</span>
            </div>
            <video
              controls
              playsInline
              preload="metadata"
              muted
              src={`/api/presence-assistant/reference-preview/media?referenceId=${encodeURIComponent(referenceId!)}`}
              poster={playback.poster || undefined}
              style={{ aspectRatio: `${playback.width} / ${playback.height}` }}
              onError={() => setMediaFailed(true)}
            />
          </div>
        ) : embed ? (
          <iframe
            ref={frame}
            src={embed}
            title={`Vista previa de referencia de ${channel}`}
            style={{ height: height ?? fallbackHeight }}
            scrolling="no"
            loading="lazy"
            sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            allow="fullscreen"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="channel-references__link-preview">
            <strong>{new URL(url).hostname.replace(/^www\./, "")}</strong>
            <span>Abre esta referencia en su red original.</span>
          </div>
        )}
      </div>
    </>
  )
}
