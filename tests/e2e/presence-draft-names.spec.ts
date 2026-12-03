import { expect, test, type Page } from "@playwright/test"
import { uxRoutes } from "./fixtures/presence-ux-routes"

test.beforeEach(({}, info) => {
  test.skip(
    info.config.metadata.presenceFixture !== true,
    "Requires an isolated synthetic session",
  )
})

const nav = (page: Page, name: RegExp) =>
  page
    .getByRole("navigation", { name: "Secciones de Presence Engine" })
    .getByRole("button", { name })

test("assets load piece names independently after the initial review desk fails", async ({
  page,
}) => {
  const fixture = await uxRoutes(page, { failReadOnce: "assets" })
  await page.goto("/es/portal/presence")
  await expect(page.locator(".presence__error")).toBeVisible()
  fixture.reads.length = 0
  await nav(page, /^Archivos y fechas/).click()
  await expect(
    page.getByText("Cargando esta sección…", { exact: true }),
  ).toHaveCount(0)
  await expect(
    page.getByRole("heading", {
      name: "Menos hojas sueltas, mejores decisiones",
      exact: true,
    }),
  ).toBeVisible()
  expect(fixture.reads).toContain("ideas")
  for (const id of ["presence-add-asset", "presence-add-date"]) {
    const form = page.locator(`#${id}`)
    await form.locator("summary").first().click()
    await expect(
      form.locator('select[name="draftId"]').locator("option").first(),
    ).toHaveText("LinkedIn · Menos hojas sueltas, mejores decisiones")
  }
  await expect(page.locator(".presence__error")).toHaveCount(0)
  expect(fixture.mutations).toHaveLength(0)
})

test("results load piece names before the initial review desk finishes", async ({
  page,
}) => {
  const fixture = await uxRoutes(page, { holdRead: "ideas" })
  fixture.data.metric_snapshots![0]!.impressions = 0
  await page.goto("/es/portal/presence")
  await expect.poll(() => fixture.reads.includes("ideas")).toBe(true)
  await expect(
    page.getByText("Cargando esta sección…", { exact: true }),
  ).toBeVisible()
  fixture.reads.length = 0
  await nav(page, /^Resultados/).click()
  await expect(
    page.getByRole("heading", { name: "Lo que ya aprendimos", exact: true }),
  ).toBeVisible()
  expect(fixture.reads).toContain("ideas")
  const form = page.locator("#presence-add-metrics")
  await form.locator("summary").first().click()
  await expect(
    form.locator('select[name="draftId"]').locator("option").first(),
  ).toHaveText("Facebook · Lo que ya aprendimos")
  const initialRead = page.waitForResponse((response) =>
    new URL(response.url()).pathname.endsWith("/presence/v1/ideas"),
  )
  fixture.releaseRead()
  await initialRead
  await expect(
    page.getByRole("heading", { name: "Lo que ya aprendimos", exact: true }),
  ).toBeVisible()
  await expect(
    page
      .getByRole("img", {
        name: "Impresiones de la última medición por publicación",
      })
      .locator(".presence__chart-row")
      .first(),
  ).toContainText("Lo que ya aprendimos")
  await expect(
    page
      .getByRole("img", {
        name: "Impresiones de la última medición por publicación",
      })
      .locator(".presence__chart-track > div")
      .first(),
  ).toHaveCSS("width", "0px")
  expect(fixture.mutations).toHaveLength(0)
})

test("missing idea relations use public copy instead of identifiers or production notes", async ({
  page,
}) => {
  const fixture = await uxRoutes(page, { failReadOnce: "assets" })
  const orphanId = "a2148e3c-a3af-45ba-a62b-e1128d5a7b28"
  const publicCopy = "Una forma más clara de compartir tu trabajo."
  const body = `Guion para video vertical.\nPlano 1: nota privada de producción.\nTexto de publicación:\n${publicCopy}\n\nUna segunda línea pública.`
  for (const draft of fixture.data.drafts!) {
    if (draft.id === "draft-youtube" || draft.id === "draft-published") {
      draft.idea_id = orphanId
      draft.body = body
    }
  }
  await page.goto("/es/portal/presence")
  await expect(page.locator(".presence__error")).toBeVisible()
  await nav(page, /^Contenido/).click()
  const orphanPiece = page.locator("article.presence__row").filter({
    has: page.getByRole("heading", { name: publicCopy, exact: true }),
  })
  await expect(orphanPiece).toBeVisible()
  // The editorial label is not a fabricated YouTube publication title.
  await expect(orphanPiece.locator(".social-preview__video-title")).toHaveCount(
    0,
  )
  await nav(page, /^Archivos y fechas/).click()
  await expect(
    page.getByRole("heading", { name: publicCopy, exact: true }),
  ).toBeVisible()
  const assetsForm = page.locator("#presence-add-asset")
  await assetsForm.locator("summary").first().click()
  await expect(assetsForm.locator('option[value="draft-youtube"]')).toHaveText(
    `YouTube · ${publicCopy}`,
  )
  await nav(page, /^Resultados/).click()
  await expect(
    page.getByRole("heading", { name: publicCopy, exact: true }),
  ).toBeVisible()
  await expect(page.locator(".presence")).not.toContainText(orphanId)
  await expect(page.locator(".presence")).not.toContainText("draft-published")
  await expect(
    page
      .getByRole("img", {
        name: "Impresiones de la última medición por publicación",
      })
      .locator(".presence__chart-row")
      .first(),
  ).toContainText(publicCopy)
  expect(fixture.mutations).toHaveLength(0)
})
