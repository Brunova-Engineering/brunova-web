"use client"

import { useId, useState } from "react"
import Image from "next/image"
import type { Locale } from "@/lib/i18n"
import "./post-preview.css"

export type PreviewAsset = {
  id: string
  kind: string
  asset_url: string
  previewUrl?: string | null
  status?: string
  rights_basis?: string
  rights_note?: string
}

export type PreviewMedia = {
  kind: "image" | "video" | "drive" | "external" | "unavailable"
  url: string | null
  originalUrl: string | null
}

const networks: Record<string, { name: string; mark: string }> = {
  LINKEDIN: { name: "LinkedIn", mark: "in" },
  INSTAGRAM: { name: "Instagram", mark: "◎" },
  TIKTOK: { name: "TikTok", mark: "♪" },
  FACEBOOK: { name: "Facebook", mark: "f" },
  YOUTUBE: { name: "YouTube", mark: "▶" },
}

/** Accept only browser-safe source URLs; never turn a Drive HTML page into an image. */
function safeSource(value: string): string | null {
  if (value.startsWith("/") && !value.startsWith("//")) {
    try {
      const parsed = new URL(value, "https://brunova.mx")
      return parsed.origin === "https://brunova.mx"
        ? parsed.pathname + parsed.search
        : null
    } catch {
      return null
    }
  }
  try {
    const parsed = new URL(value)
    if (parsed.protocol !== "https:" || parsed.username || parsed.password)
      return null
    return parsed.href
  } catch {
    return null
  }
}

export function classifyPreviewMedia(
  value: string,
  kind: string,
): PreviewMedia {
  const originalUrl = safeSource(value)
  if (!originalUrl) return { kind: "unavailable", url: null, originalUrl: null }
  const parsed = new URL(originalUrl, "https://brunova.mx")
  const host = parsed.hostname.toLowerCase()
  if (host === "drive.google.com" || host === "docs.google.com") {
    const fileId =
      parsed.pathname.match(
        /^\/file\/d\/([a-zA-Z0-9_-]{10,200})(?:\/|$)/,
      )?.[1] ??
      (parsed.pathname === "/open" || parsed.pathname === "/uc"
        ? parsed.searchParams.get("id")
        : null)
    if (fileId && /^[a-zA-Z0-9_-]{10,200}$/.test(fileId)) {
      return {
        kind: "drive",
        url: `https://drive.google.com/file/d/${fileId}/preview`,
        originalUrl,
      }
    }
    return { kind: "external", url: null, originalUrl }
  }
  if (
    /^(?:www\.)?(?:youtube\.com|youtu\.be|instagram\.com|facebook\.com|tiktok\.com|linkedin\.com)$/.test(
      host,
    )
  ) {
    return { kind: "external", url: null, originalUrl }
  }
  const mediaKind = kind.toLowerCase()
  if (
    /\.(mp4|webm|m4v|mov)$/i.test(parsed.pathname) ||
    mediaKind.includes("video")
  ) {
    return { kind: "video", url: originalUrl, originalUrl }
  }
  if (
    /\.(png|jpe?g|webp|gif|avif|svg)$/i.test(parsed.pathname) ||
    /image|imagen|photo|foto|carousel|screen_capture|screenshot/.test(mediaKind)
  ) {
    return { kind: "image", url: originalUrl, originalUrl }
  }
  return { kind: "external", url: null, originalUrl }
}

export type PostPresentationCopy = {
  caption: string | null
  productionNotes: string | null
  videoTitle: string | null
}

/** Separate only explicitly labelled publication copy; never rewrite saved drafts. */
export function parsePostPresentation(
  body: string,
  platform: string,
): PostPresentationCopy {
  const captionLabel =
    /(?:^|\n)[ \t]*(?:Texto de publicación|Caption|Pie de foto)[ \t]*:[ \t]*/iu
  const descriptionLabel = /(?:^|\n)[ \t]*Descripci[oó]n[ \t]*:[ \t]*/iu
  const youtubeDescription =
    platform === "YOUTUBE" ? descriptionLabel.exec(body) : null
  const captionMatch = youtubeDescription ?? captionLabel.exec(body)
  const videoTitle =
    platform === "YOUTUBE"
      ? (body
          .match(
            /(?:^|\n)[ \t]*(?:YOUTUBE[ \t]+SHORTS[ \t]*[·—:-][ \t]*)?t[ií]tulo[ \t]*:[ \t]*([^\n]+)/iu,
          )?.[1]
          ?.trim() ?? null)
      : null
  if (captionMatch) {
    const start = captionMatch.index + captionMatch[0].length
    const remainder = body.slice(start)
    const productionStart = youtubeDescription
      ? /(?:^|\n)[ \t]*(?:Cap[ií]tulos del Short|Guion|Script|Notas de producción)[ \t]*:/iu.exec(
          remainder,
        )?.index
      : undefined
    const end =
      productionStart === undefined ? body.length : start + productionStart
    const caption = body.slice(start, end).trim()
    if (!caption) return { caption: null, productionNotes: body, videoTitle }
    const productionNotes =
      [body.slice(0, captionMatch.index).trim(), body.slice(end).trim()]
        .filter(Boolean)
        .join("\n\n") || null
    return { caption, productionNotes, videoTitle }
  }
  const isProductionScript =
    /(?:^|\n)[ \t]*(?:(?:REEL|TIKTOK|VIDEO)[^\n]{0,35}\b(?:guion|script)\b|YOUTUBE[ \t]+SHORTS\b|(?:Guion|Script|Storyboard)[ \t]*[:·—-]|\d{1,2}[ \t]*[-–—][ \t]*\d{1,2}[ \t]*s\b)/iu.test(
      body,
    )
  return isProductionScript
    ? { caption: null, productionNotes: body, videoTitle }
    : { caption: body, productionNotes: null, videoTitle: null }
}

function PostText({ body }: { body: string }) {
  const tokens = body.split(/(https?:\/\/[^\s<>]+|#[\p{L}\p{N}_]+)/gu)
  return (
    <div className="social-preview__copy">
      {tokens.map((token, index) => {
        if (token.startsWith("https://")) {
          const url = safeSource(token)
          if (url)
            return (
              <a key={index} href={url} target="_blank" rel="noreferrer">
                {token}
              </a>
            )
        }
        if (/^#[\p{L}\p{N}_]+$/u.test(token))
          return (
            <span className="social-preview__hashtag" key={index}>
              {token}
            </span>
          )
        return token
      })}
    </div>
  )
}

function MediaItem({ asset, locale }: { asset: PreviewAsset; locale: Locale }) {
  const es = locale === "es"
  const [previewFailed, setPreviewFailed] = useState(false)
  const [originalFailed, setOriginalFailed] = useState(false)
  const original = classifyPreviewMedia(asset.asset_url, asset.kind)
  const preferred = asset.previewUrl
    ? classifyPreviewMedia(asset.previewUrl, asset.kind)
    : null
  const usingPreview =
    preferred !== null && preferred.kind !== "unavailable" && !previewFailed
  const media = usingPreview ? preferred : original
  const failed = !usingPreview && originalFailed
  const failedMedia = () => {
    if (usingPreview) setPreviewFailed(true)
    else setOriginalFailed(true)
  }
  const openUrl = original.originalUrl ?? media.originalUrl
  const alt = es
    ? "Material visual de la publicación de Brunova"
    : "Visual material for the Brunova post"
  return (
    <figure className="social-preview__asset" data-media-kind={media.kind}>
      {!failed && media.kind === "image" && media.url ? (
        <Image
          src={media.url}
          alt={alt}
          width={1200}
          height={900}
          unoptimized
          className="social-preview__image"
          onError={failedMedia}
        />
      ) : !failed && media.kind === "video" && media.url ? (
        <video
          className="social-preview__video"
          controls
          playsInline
          preload="metadata"
          onLoadedMetadata={(event) => {
            const video = event.currentTarget
            // Decode the opening frame without autoplay or sound. Metadata-only
            // loading otherwise leaves a black rectangle on mobile browsers.
            if (
              video.paused &&
              video.currentTime === 0 &&
              Number.isFinite(video.duration) &&
              video.duration > 0
            ) {
              video.currentTime = Math.min(0.01, video.duration / 2)
            }
          }}
          aria-label={
            es ? "Video de la publicación de Brunova" : "Brunova post video"
          }
          onError={failedMedia}
        >
          <source src={media.url} />
          {es
            ? "Tu navegador no puede reproducir este video."
            : "Your browser cannot play this video."}
        </video>
      ) : media.kind === "drive" && media.url ? (
        <iframe
          className="social-preview__drive"
          src={media.url}
          title={
            es
              ? "Vista del archivo de Google Drive"
              : "Google Drive file preview"
          }
          loading="lazy"
          referrerPolicy="no-referrer"
          allowFullScreen
          sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-downloads"
        />
      ) : (
        <div className="social-preview__unavailable">
          <span aria-hidden="true">↗</span>
          <p>
            {es
              ? "Este archivo necesita abrirse en su origen."
              : "This file needs to be opened at its source."}
          </p>
          <p>
            {es
              ? "Comprueba el material completo antes de aprobar."
              : "Check the complete material before approving."}
          </p>
        </div>
      )}
      <figcaption className="social-preview__asset-caption">
        {media.kind === "drive" && (
          <span>
            {es
              ? "Si Drive pide acceso, abre el archivo con tu cuenta autorizada."
              : "If Drive requests access, open the file with your authorized account."}
          </span>
        )}
        {failed && (
          <span role="status">
            {es
              ? "No pudimos mostrar este archivo aquí. Ábrelo para revisarlo."
              : "We could not display this file here. Open it to review it."}
          </span>
        )}
        {openUrl && (
          <a href={openUrl} target="_blank" rel="noreferrer">
            {es ? "Abrir material completo" : "Open full material"}{" "}
            <span aria-hidden="true">↗</span>
          </a>
        )}
      </figcaption>
    </figure>
  )
}

function MediaGallery({
  assets,
  locale,
}: {
  assets: PreviewAsset[]
  locale: Locale
}) {
  const es = locale === "es"
  const [selected, setSelected] = useState(0)
  const current = Math.min(selected, Math.max(assets.length - 1, 0))
  const asset = assets[current]
  if (!asset) return null
  return (
    <div
      className="social-preview__gallery"
      role="group"
      aria-label={es ? "Material de la publicación" : "Post media"}
    >
      <MediaItem
        key={`${asset.id}:${asset.asset_url}:${asset.previewUrl ?? ""}`}
        asset={asset}
        locale={locale}
      />
      {assets.length > 1 && (
        <div className="social-preview__carousel">
          <button
            type="button"
            aria-label={es ? "Material anterior" : "Previous material"}
            disabled={current === 0}
            onClick={() => setSelected(current - 1)}
          >
            ←
          </button>
          <span aria-live="polite">
            {current + 1} / {assets.length}
          </span>
          <button
            type="button"
            aria-label={es ? "Siguiente material" : "Next material"}
            disabled={current === assets.length - 1}
            onClick={() => setSelected(current + 1)}
          >
            →
          </button>
        </div>
      )}
    </div>
  )
}

export function SocialPostPreview({
  locale,
  platform,
  body,
  assets,
  title,
  publishedUrl,
}: {
  locale: Locale
  platform: string
  body: string
  assets: PreviewAsset[]
  title?: string
  publishedUrl?: string | null
}) {
  const es = locale === "es"
  const network = networks[platform] ?? {
    name: platform || "Brunova",
    mark: "✦",
  }
  const headingId = useId()
  const publicLink = publishedUrl ? safeSource(publishedUrl) : null
  const visualFirst = ["INSTAGRAM", "TIKTOK", "YOUTUBE"].includes(platform)
  const presentation = parsePostPresentation(body, platform)
  const hasLiteralFormatting = /\*\*[^*]+\*\*|__[^_]+__|^#{1,3} /m.test(
    presentation.caption ?? "",
  )
  const text =
    presentation.caption === null ? (
      <div className="social-preview__pending-caption" role="note">
        <strong>
          {es ? "Texto de publicación pendiente" : "Publication copy pending"}
        </strong>
        <span>
          {es
            ? "El guion está en las notas de producción; aún falta indicar el texto que acompañará la publicación."
            : "The script is in the production notes; the copy accompanying the post still needs to be specified."}
        </span>
      </div>
    ) : (
      <PostText body={presentation.caption} />
    )
  const videoTitle = presentation.videoTitle ?? title
  const media = (
    <MediaGallery
      key={assets.map((asset) => asset.id).join(":")}
      assets={assets}
      locale={locale}
    />
  )
  return (
    <section
      className="social-preview"
      data-platform={platform.toLowerCase()}
      aria-labelledby={headingId}
    >
      <div className="social-preview__heading">
        <span className="social-preview__network" aria-hidden="true">
          {network.mark}
        </span>
        <div>
          <h3 id={headingId}>
            {es
              ? `Así se verá en ${network.name}`
              : `How it will look on ${network.name}`}
          </h3>
          <p>
            {publicLink
              ? es
                ? "Vista de revisión · publicación registrada"
                : "Review preview · recorded publication"
              : es
                ? "Vista previa · todavía no se publica"
                : "Preview · not published yet"}
          </p>
        </div>
        {publicLink && (
          <a href={publicLink} target="_blank" rel="noreferrer">
            {es ? "Ver publicación" : "View post"} ↗
          </a>
        )}
      </div>
      <article
        className="social-preview__post"
        aria-label={
          es
            ? `Publicación de Brunova en ${network.name}`
            : `Brunova post on ${network.name}`
        }
      >
        <header className="social-preview__author">
          <span className="social-preview__avatar">
            <Image
              src="/brand/brunova-mark.svg"
              width={34}
              height={34}
              alt=""
              unoptimized
            />
          </span>
          <div>
            <strong>Brunova</strong>
            <span>
              {platform === "INSTAGRAM" || platform === "TIKTOK"
                ? "@brunova.mx"
                : es
                  ? "Brunova · cuenta de la marca"
                  : "Brunova · brand account"}
            </span>
          </div>
          <span className="social-preview__more" aria-hidden="true">
            •••
          </span>
        </header>
        {platform === "YOUTUBE" && videoTitle && (
          <div className="social-preview__video-title">{videoTitle}</div>
        )}
        {!visualFirst && text}
        {assets.length > 0 && media}
        {visualFirst && text}
        <div className="social-preview__reactions" aria-hidden="true">
          {platform === "INSTAGRAM" ? (
            <>
              <span>♡</span>
              <span>◯</span>
              <span>↗</span>
              <span className="social-preview__save">▱</span>
            </>
          ) : platform === "TIKTOK" ? (
            <>
              <span>♡</span>
              <span>◯</span>
              <span>↗</span>
            </>
          ) : (
            <>
              <span>♡ {es ? "Me gusta" : "Like"}</span>
              <span>◯ {es ? "Comentar" : "Comment"}</span>
              <span>↗ {es ? "Compartir" : "Share"}</span>
            </>
          )}
        </div>
      </article>
      {presentation.productionNotes && (
        <details className="social-preview__production">
          <summary>
            {es ? "Guion y notas de producción" : "Script and production notes"}
          </summary>
          <p>
            {es
              ? "Estas indicaciones no forman parte del texto publicado."
              : "These instructions are not part of the published copy."}
          </p>
          <div className="social-preview__production-copy">
            {presentation.productionNotes}
          </div>
        </details>
      )}
      {hasLiteralFormatting && (
        <p className="social-preview__format-note">
          {es
            ? "Los marcadores de formato, como **, siguen en el texto guardado. Esta vista conserva el texto exacto; revisa si quieres retirarlos antes de aprobar."
            : "Formatting markers such as ** are still in the saved copy. This preview preserves the exact text; check whether to remove them before approval."}
        </p>
      )}
      <p className="social-preview__disclaimer">
        {es
          ? "Simulación para revisar el contenido. La interfaz final puede variar; aquí no se inventan métricas ni se publica al interactuar."
          : "Content-review simulation. The final interface may vary; no metrics are invented and interacting here does not publish."}
      </p>
    </section>
  )
}
