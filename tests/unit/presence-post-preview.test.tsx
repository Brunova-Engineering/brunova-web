import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import {
  classifyPreviewMedia,
  SocialPostPreview,
} from "@/components/presence/post-preview"

afterEach(cleanup)
const image = {
  id: "image-1",
  kind: "IMAGE",
  asset_url: "https://media.example.invalid/full-art.jpg",
}

it("renders the exact copy, spacing, Unicode emphasis and literal markdown without injecting markup", () => {
  const body =
    "𝗧𝗶́𝘁𝘂𝗹𝗼\n\n**Texto con marcadores**\n<img src=x onerror=alert(1)>\n#Automatización"
  const { container } = render(
    <SocialPostPreview
      locale="es"
      platform="LINKEDIN"
      body={body}
      assets={[]}
    />,
  )
  const copy = container.querySelector(".social-preview__copy")!
  expect(copy.textContent).toBe(body)
  expect(copy.querySelector("img,script,strong,b")).toBeNull()
  expect(screen.getByText(/Los marcadores de formato/)).toBeInTheDocument()
  expect(screen.getByText("#Automatización")).toHaveClass(
    "social-preview__hashtag",
  )
  expect(
    screen.getByText("Vista previa · todavía no se publica"),
  ).toBeInTheDocument()
})

it("shows real full-size image and video media with explicit user-controlled carousel", () => {
  const video = {
    id: "video-1",
    kind: "VIDEO",
    asset_url: "https://media.example.invalid/film.mp4",
  }
  const { container } = render(
    <SocialPostPreview
      locale="es"
      platform="INSTAGRAM"
      body="Una historia"
      assets={[image, video]}
    />,
  )
  expect(
    screen.getByAltText("Material visual de la publicación de Brunova"),
  ).toHaveAttribute("src", image.asset_url)
  expect(
    screen.getByRole("button", { name: "Material anterior" }),
  ).toBeDisabled()
  fireEvent.click(screen.getByRole("button", { name: "Siguiente material" }))
  const player = container.querySelector("video")!
  expect(player).toHaveAttribute("controls")
  expect(player).toHaveAttribute("preload", "metadata")
  expect(player).not.toHaveAttribute("autoplay")
  expect(player.querySelector("source")).toHaveAttribute("src", video.asset_url)
  expect(screen.getByText("2 / 2")).toBeInTheDocument()
  expect(
    screen.getByRole("button", { name: "Siguiente material" }),
  ).toBeDisabled()
})

it("embeds only a canonical Google Drive preview and explains private-access requirements", () => {
  const url =
    "https://drive.google.com/file/d/1Abc_defGHIjkLMN123456/view?usp=sharing"
  const { container } = render(
    <SocialPostPreview
      locale="es"
      platform="LINKEDIN"
      body="Prueba"
      assets={[{ ...image, asset_url: url }]}
    />,
  )
  expect(
    screen.getByTitle("Vista del archivo de Google Drive"),
  ).toHaveAttribute(
    "src",
    "https://drive.google.com/file/d/1Abc_defGHIjkLMN123456/preview",
  )
  expect(container.querySelector(".social-preview__image")).toBeNull()
  expect(screen.getByText(/Si Drive pide acceso/)).toBeInTheDocument()
  expect(
    screen.getByRole("link", { name: /Abrir material completo/ }),
  ).toHaveAttribute("href", url)
})

it("accepts a same-origin authenticated preview URL without hiding the original source", () => {
  render(
    <SocialPostPreview
      locale="en"
      platform="LINKEDIN"
      body="Example"
      assets={[
        {
          ...image,
          asset_url: "https://drive.google.com/file/d/1234567890abc/view",
          previewUrl: "/api/presence/v1/assets/real-id/media",
        },
      ]}
    />,
  )
  expect(
    screen.getByAltText("Visual material for the Brunova post"),
  ).toHaveAttribute(
    "src",
    expect.stringContaining("/api/presence/v1/assets/real-id/media"),
  )
  expect(
    screen.getByRole("link", { name: /Open full material/ }),
  ).toHaveAttribute(
    "href",
    "https://drive.google.com/file/d/1234567890abc/view",
  )
})

it("renders a cached SCREEN_CAPTURE as an image even when its private URL has no extension", () => {
  const asset = {
    ...image,
    kind: "SCREEN_CAPTURE",
    asset_url: "https://drive.google.com/file/d/1234567890abc/view",
    previewUrl: "/api/presence-media/33144b82-415a-45de-8a22-2d1e16bb955b",
  }
  expect(classifyPreviewMedia(asset.previewUrl, asset.kind).kind).toBe("image")
  render(
    <SocialPostPreview
      locale="es"
      platform="LINKEDIN"
      body="Prueba"
      assets={[asset]}
    />,
  )
  expect(
    screen.getByAltText("Material visual de la publicación de Brunova"),
  ).toHaveAttribute("src", expect.stringContaining(asset.previewUrl))
  expect(screen.queryByTitle("Vista del archivo de Google Drive")).toBeNull()
})

it("falls back to the original Drive viewer if its authenticated cached image is unavailable", () => {
  render(
    <SocialPostPreview
      locale="es"
      platform="LINKEDIN"
      body="Prueba"
      assets={[
        {
          ...image,
          asset_url: "https://drive.google.com/file/d/1234567890abc/view",
          previewUrl:
            "/api/presence-media/33144b82-415a-45de-8a22-2d1e16bb955b",
        },
      ]}
    />,
  )
  fireEvent.error(
    screen.getByAltText("Material visual de la publicación de Brunova"),
  )
  expect(
    screen.getByTitle("Vista del archivo de Google Drive"),
  ).toHaveAttribute(
    "src",
    "https://drive.google.com/file/d/1234567890abc/preview",
  )
  expect(
    screen.queryByAltText("Material visual de la publicación de Brunova"),
  ).toBeNull()
})

it("shows an actionable fallback after media loading fails, without claiming a preview succeeded", () => {
  render(
    <SocialPostPreview
      locale="es"
      platform="FACEBOOK"
      body="Prueba"
      assets={[image]}
    />,
  )
  fireEvent.error(
    screen.getByAltText("Material visual de la publicación de Brunova"),
  )
  expect(screen.getByRole("status")).toHaveTextContent(
    "No pudimos mostrar este archivo aquí",
  )
  expect(
    screen.getByRole("link", { name: /Abrir material completo/ }),
  ).toHaveAttribute("href", image.asset_url)
})

it("never exposes unsafe media or publication URLs and does not invent engagement numbers", () => {
  const { container } = render(
    <SocialPostPreview
      locale="es"
      platform="TIKTOK"
      body="https://example.invalid/oferta"
      assets={[{ ...image, asset_url: "javascript:alert(1)" }]}
      publishedUrl="javascript:alert(2)"
    />,
  )
  expect(
    container.querySelector("iframe,video,.social-preview__image"),
  ).toBeNull()
  expect(
    screen.queryByRole("link", {
      name: /Abrir material completo|Ver publicación/,
    }),
  ).toBeNull()
  expect(
    screen.getByRole("link", { name: "https://example.invalid/oferta" }),
  ).toHaveAttribute("rel", "noreferrer")
  expect(
    screen.getByText("Vista previa · todavía no se publica"),
  ).toBeInTheDocument()
  expect(container.querySelectorAll("button")).toHaveLength(0)
  expect(container.textContent).not.toMatch(
    /\d+ (?:likes|views|seguidores|impresiones)/,
  )
})

describe("media URL classification", () => {
  it.each([
    "javascript:alert(1)",
    "data:image/svg+xml,anything",
    "//attacker.invalid/x.png",
    "https://user:password@example.invalid/x.png",
    "http://example.invalid/x.png",
  ])("rejects unsafe source %s", (value) => {
    expect(classifyPreviewMedia(value, "IMAGE").kind).toBe("unavailable")
  })
  it("does not confuse Drive folders, Docs documents or social pages with images", () => {
    expect(
      classifyPreviewMedia(
        "https://drive.google.com/drive/folders/1234567890",
        "IMAGE",
      ).kind,
    ).toBe("external")
    expect(
      classifyPreviewMedia(
        "https://docs.google.com/document/d/1234567890/edit",
        "IMAGE",
      ).kind,
    ).toBe("external")
    expect(
      classifyPreviewMedia("https://www.youtube.com/watch?v=example", "VIDEO")
        .kind,
    ).toBe("external")
    expect(
      classifyPreviewMedia(
        "https://drive.google.com.evil.invalid/file/d/1234567890/view",
        "IMAGE",
      ).kind,
    ).not.toBe("drive")
  })
})
