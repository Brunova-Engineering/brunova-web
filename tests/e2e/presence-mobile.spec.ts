import { expect, test, type Page } from "@playwright/test"
import { mkdir, writeFile } from "node:fs/promises"
import {
  editorialImage,
  presenceFixture,
  videoBase64,
} from "./fixtures/presence-data"

const sizes = [
  [320, 740],
  [375, 812],
  [390, 844],
  [430, 932],
  [844, 390],
] as const
const screenshots = "/tmp/brunova-presence-mobile-audit"

async function fixtures(page: Page) {
  const source = presenceFixture()
  const data = {
    ...source,
    drafts: source.drafts.map((draft) => ({
      ...draft,
      visual_brief: draft.visual_brief as string | null,
    })),
  }
  const linkedin = data.drafts.find((draft) => draft.platform === "LINKEDIN")!
  linkedin.risk = "HIGH"
  linkedin.body +=
    "\n\n" +
    "Un ejemplo cotidiano ayuda a revisar la propuesta completa. ".repeat(8)
  const instagram = data.drafts.find((draft) => draft.platform === "INSTAGRAM")!
  instagram.body =
    "Una idea para simplificar tu día.\n\n" +
    "Un ejemplo concreto conecta mejor con las personas que una lista de términos técnicos. ".repeat(
      10,
    )
  instagram.visual_brief =
    "INSTRUCCIÓN TÉCNICA INTERNA: preparar un storyboard de conciliación."
  const existingAsset = data.assets.find(
    (asset) => asset.draft_id === instagram.id,
  )!
  data.assets.push({
    ...existingAsset,
    id: "mobile-carousel-2",
    kind: "IMAGE",
    asset_url: "https://media.example.test/slide-2.jpg",
  })
  const mutations: string[] = []
  await page.route("**/api/presence/v1/**", async (route) => {
    const request = route.request()
    if (request.method() !== "GET") {
      mutations.push(request.url())
      return route.fulfill({ json: { ok: true } })
    }
    const path = new URL(request.url()).pathname.replace(
      "/api/presence/v1/",
      "",
    )
    const value = data[path as keyof typeof data] ?? []
    await route.fulfill({
      json: path === "dashboard" ? value : { items: value },
    })
  })
  await page.route("**/api/presence-media/**", (route) =>
    route.fulfill({ contentType: "image/svg+xml", body: editorialImage }),
  )
  await page.route("https://media.example.test/**", (route) =>
    route.fulfill(
      route.request().url().endsWith(".mp4")
        ? { contentType: "video/mp4", body: Buffer.from(videoBase64, "base64") }
        : { contentType: "image/svg+xml", body: editorialImage },
    ),
  )
  await page.route("https://drive.google.com/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><html lang="es"><body style="margin:0;background:#f5efd9;color:#163d39;font:20px Arial;padding:20px">Material de prueba</body></html>',
    }),
  )
  return mutations
}

async function layoutReport(page: Page) {
  return page.locator(".presence").evaluate((element) => {
    const visible = (node: Element) => {
      const r = node.getBoundingClientRect()
      return (
        r.width > 0 &&
        r.height > 0 &&
        getComputedStyle(node).visibility !== "hidden" &&
        !node.closest("details:not([open])")
      )
    }
    const controls = Array.from(
      element.querySelectorAll(
        "button,input:not([type=checkbox]),select,textarea",
      ),
    ).filter(visible)
    return {
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      tinyTargets: controls
        .filter((node) => node.getBoundingClientRect().height < 43.5)
        .map((node) => ({
          text:
            node.getAttribute("aria-label") ||
            node.textContent?.trim().slice(0, 70) ||
            node.getAttribute("name"),
          height: node.getBoundingClientRect().height,
        })),
      tinyFields: controls
        .filter(
          (node) =>
            /INPUT|TEXTAREA|SELECT/.test(node.tagName) &&
            parseFloat(getComputedStyle(node).fontSize) < 16,
        )
        .map((node) => ({
          name:
            node.getAttribute("aria-label") ||
            node.getAttribute("name") ||
            node.tagName,
          font: getComputedStyle(node).fontSize,
        })),
      clippedFields: controls
        .filter((node) => {
          const r = node.getBoundingClientRect()
          return r.x < 0 || r.right > innerWidth + 1
        })
        .filter((node) => !node.closest(".presence__tabs"))
        .map(
          (node) =>
            node.getAttribute("aria-label") ||
            node.textContent?.trim().slice(0, 60) ||
            node.tagName,
        ),
    }
  })
}

for (const [width, height] of sizes)
  test(`Presence ${width}×${height} keeps review, media and creative forms usable`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ colorScheme: width === 390 ? "dark" : "light" })
    await page.addInitScript(() =>
      localStorage.setItem("brunova-theme", "system"),
    )
    const mutations = await fixtures(page)
    await page.goto("/es/portal/presence")
    const desk = page.getByRole("region", {
      name: "Tu siguiente revisión",
      exact: true,
    })
    await expect(desk).toBeVisible()
    await expect(
      desk.getByText("Revisión especial", { exact: true }),
    ).toBeVisible()
    await expect(
      desk.getByRole("button", { name: "Ver menos" }),
    ).toHaveAttribute("aria-expanded", "true")
    await desk
      .getByRole("button", { name: "Pedir cambios", exact: true })
      .click()
    await desk
      .getByLabel("¿Qué cambiarías?")
      .fill("Un ejemplo cotidiano, por favor.")
    const review = await layoutReport(page)
    await mkdir(screenshots, { recursive: true })
    await page.screenshot({
      path: `${screenshots}/review-${width}.png`,
      fullPage: true,
    })
    await page.getByRole("button", { name: /^Contenido/ }).click()
    await expect(page.locator(".presence__row .social-preview")).toHaveCount(3)
    const content = await layoutReport(page)
    const instagramPost = page.locator(
      '.social-preview[data-platform="instagram"]',
    )
    await expect(
      instagramPost.getByRole("button", { name: "Ver texto completo" }),
    ).toHaveAttribute("aria-expanded", "false")
    await instagramPost
      .getByRole("button", { name: "Ver texto completo" })
      .click()
    await expect(
      instagramPost.getByRole("button", { name: "Ver menos" }),
    ).toHaveAttribute("aria-expanded", "true")
    const instagramCard = instagramPost.locator("xpath=..")
    const metadata = instagramCard.locator("details.presence__provenance")
    await expect(metadata).not.toHaveAttribute("open")
    await expect(
      instagramCard.getByText(/INSTRUCCIÓN TÉCNICA INTERNA/),
    ).toBeHidden()
    const carousel = instagramPost.getByRole("button", {
      name: "Siguiente material",
    })
    const carouselFrame = await carousel.boundingBox()
    expect(carouselFrame!.height).toBeGreaterThanOrEqual(44)
    await instagramPost.getByRole("button", { name: "Ver menos" }).click()
    await page
      .getByRole("combobox", { name: "Red", exact: true })
      .selectOption("INSTAGRAM")
    await carousel.click()
    await expect(
      instagramPost.getByRole("img", {
        name: "Material visual de la publicación de Brunova",
      }),
    ).toBeVisible()
    await instagramPost.evaluate((element) =>
      element.scrollIntoView({ block: "start" }),
    )
    await page.screenshot({
      path: `${screenshots}/instagram-${width}.png`,
      fullPage: true,
    })
    await page.screenshot({
      path: `${screenshots}/instagram-${width}-viewport.png`,
    })
    await instagramCard
      .getByRole("button", { name: "Pedir cambios", exact: true })
      .click()
    await expect(
      instagramPost.getByRole("button", { name: "Ver menos" }),
    ).toHaveAttribute("aria-expanded", "true")
    await expect(
      instagramCard.getByLabel("¿Qué te gustaría cambiar?"),
    ).toBeVisible()
    await page
      .getByRole("combobox", { name: "Red", exact: true })
      .selectOption("YOUTUBE")
    const video = page.locator(".social-preview video")
    await expect(video).toBeVisible()
    const media = await video.boundingBox()
    expect(media!.x).toBeGreaterThanOrEqual(0)
    expect(media!.x + media!.width).toBeLessThanOrEqual(width + 1)
    await expect(video).toHaveAttribute("controls", "")
    await page.getByRole("button", { name: /^Para revisar/ }).click()
    await page.getByText("Público y oferta", { exact: true }).first().click()
    await expect(page.getByLabel("¿A quién queremos llegar?")).toBeVisible()
    await page.getByText("Canales, ritmo y requisitos", { exact: true }).click()
    await page.getByText("Orden de trabajo del equipo", { exact: true }).click()
    const strategy = await layoutReport(page)
    await page.screenshot({
      path: `${screenshots}/strategy-${width}.png`,
      fullPage: true,
    })
    await writeFile(
      `${screenshots}/report-${width}.json`,
      JSON.stringify({ review, content, strategy }, null, 2),
    )
    expect([review.overflow, content.overflow, strategy.overflow]).toEqual([
      0, 0, 0,
    ])
    expect([
      review.tinyTargets,
      content.tinyTargets,
      strategy.tinyTargets,
    ]).toEqual([[], [], []])
    expect([
      review.tinyFields,
      content.tinyFields,
      strategy.tinyFields,
    ]).toEqual([[], [], []])
    expect([
      review.clippedFields,
      content.clippedFields,
      strategy.clippedFields,
    ]).toEqual([[], [], []])
    expect(mutations).toEqual([])
  })
