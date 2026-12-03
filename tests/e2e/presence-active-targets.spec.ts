import { expect, test, type Page } from "@playwright/test"
import { uxRoutes } from "./fixtures/presence-ux-routes"

type Fixture = Awaited<ReturnType<typeof uxRoutes>>
const youtubeTitle = "Un minuto para entender tu automatización"
const pausedConversation = "Conversación en YouTube para retomar"
test.beforeEach(({}, info) => {
  test.skip(
    info.config.metadata.presenceFixture !== true,
    "Requires an isolated synthetic session",
  )
})
function addYouTubeHistory(fixture: Fixture) {
  fixture.data.interactions!.push({
    ...fixture.data.interactions![0]!,
    id: "interaction-youtube",
    platform: "YOUTUBE",
    summary: pausedConversation,
  })
  fixture.data.response_suggestions!.push({
    ...fixture.data.response_suggestions![0]!,
    id: "reply-youtube",
    interaction_id: "interaction-youtube",
    status: "IN_REVIEW",
    body: "Una respuesta que podemos consultar sin enviarla.",
  })
  fixture.data.calendar!.push({
    ...fixture.data.calendar![0]!,
    id: "calendar-youtube",
    draft_id: "draft-youtube",
    status: "PROPOSED",
  })
  fixture.data.drafts!.push({
    ...fixture.data.drafts!.find((draft) => draft.id === "draft-published")!,
    id: "published-youtube",
    idea_id: "idea-youtube",
    platform: "YOUTUBE",
  })
  fixture.data.metric_snapshots!.push({
    ...fixture.data.metric_snapshots![0]!,
    id: "metric-youtube",
    draft_id: "published-youtube",
  })
  fixture.data.assets!.push({
    ...fixture.data.assets![0]!,
    id: "asset-published-parent",
    draft_id: "draft-published",
    status: "IN_REVIEW",
  })
  fixture.data.calendar!.push({
    ...fixture.data.calendar![0]!,
    id: "calendar-published-parent",
    draft_id: "draft-published",
    status: "PROPOSED",
  })
}
const navigation = (page: Page) =>
  page.getByRole("navigation", { name: "Secciones de Presence Engine" })
async function tab(page: Page, fixture: Fixture, name: RegExp) {
  const button = navigation(page).getByRole("button", { name })
  if ((await button.getAttribute("class")) !== "active") {
    const before = fixture.reads.filter((path) => path === "dashboard").length
    await button.click()
    await expect
      .poll(() => fixture.reads.filter((path) => path === "dashboard").length)
      .toBeGreaterThan(before)
  }
  await expect(
    page.getByText("Cargando esta sección…", { exact: true }),
  ).toHaveCount(0)
}
async function open(page: Page, id: string) {
  const entry = page.locator(`#${id}`)
  if ((await entry.getAttribute("open")) === null)
    await entry.locator(":scope > summary").click()
  return entry
}
async function options(page: Page, id: string, name: string) {
  const entry = await open(page, id)
  return entry
    .locator(`select[name="${name}"] option`)
    .evaluateAll((items) =>
      items.map((item) => (item as HTMLOptionElement).value),
    )
}

test("paused targets are excluded while history stays readable and ineligible reviews are blocked", async ({
  page,
}) => {
  const fixture = await uxRoutes(page)
  addYouTubeHistory(fixture)
  fixture.dashboard.activePlatforms = ["LINKEDIN", "INSTAGRAM", "FACEBOOK"]
  await page.goto("/es/portal/presence")
  await tab(page, fixture, /^Archivos y fechas/)
  for (const id of ["presence-add-asset", "presence-add-date"])
    expect(await options(page, id, "draftId")).not.toContain("draft-youtube")
  const pausedDate = page.locator("article.presence__row").filter({
    has: page.getByRole("heading", { name: new RegExp(`${youtubeTitle} ·`) }),
  })
  await expect(pausedDate).toContainText("Red pausada")
  await expect(pausedDate).toContainText("solo de consulta")
  await expect(
    pausedDate.getByRole("button", { name: "Aprobar fecha" }),
  ).toHaveCount(0)
  const publishedParentRows = page.locator("article.presence__row").filter({
    has: page.getByRole("heading", { name: /Lo que ya aprendimos/ }),
  })
  await expect(publishedParentRows).toHaveCount(2)
  for (const row of await publishedParentRows.all()) {
    await expect(row).toContainText("La publicación ya no está en preparación")
    await expect(row.getByRole("button", { name: /Aprobar/ })).toHaveCount(0)
  }
  await tab(page, fixture, /^Conversaciones/)
  expect(
    await options(page, "presence-add-reply", "interactionId"),
  ).not.toContain("interaction-youtube")
  const conversation = page
    .locator("article.presence__row")
    .filter({ hasText: pausedConversation })
  await expect(conversation).toContainText("Red pausada")
  await expect(conversation).toContainText(
    "Una respuesta que podemos consultar",
  )
  await expect(
    conversation.getByRole("button", { name: "Aprobar respuesta" }),
  ).toHaveCount(0)
  await tab(page, fixture, /^Ideas de anuncios/)
  expect(await options(page, "presence-add-ad", "draftId")).not.toContain(
    "published-youtube",
  )
  await tab(page, fixture, /^Resultados/)
  expect(await options(page, "presence-add-metrics", "draftId")).not.toContain(
    "published-youtube",
  )
  await expect(
    page.getByRole("heading", { name: youtubeTitle, exact: true }),
  ).toBeVisible()
  expect(fixture.mutations).toHaveLength(0)
})

const targets = [
  {
    tab: /^Contenido/,
    id: "presence-add-draft",
    target: "platform",
    value: "YOUTUBE",
    fields: { body: "Texto manual que debe conservarse al pausar la red." },
  },
  {
    tab: /^Archivos y fechas/,
    id: "presence-add-asset",
    target: "draftId",
    value: "draft-youtube",
    fields: {
      rightsNote: "Material propio cuyo origen queda conservado.",
      assetUrl: "https://media.example.test/image.png",
    },
  },
  {
    tab: /^Archivos y fechas/,
    id: "presence-add-date",
    target: "draftId",
    value: "draft-youtube",
    fields: {
      rationale: "Un horario propuesto que se conserva.",
      proposedFor: "2026-12-10T10:00",
    },
  },
  {
    tab: /^Conversaciones/,
    id: "presence-add-interaction",
    target: "platform",
    value: "YOUTUBE",
    fields: {
      summary: "Una conversación que se conserva.",
      externalUrl: "https://www.youtube.com/watch?v=fixture",
    },
  },
  {
    tab: /^Conversaciones/,
    id: "presence-add-reply",
    target: "interactionId",
    value: "interaction-youtube",
    fields: {
      body: "Respuesta que se conserva sin cambiar de destinatario.",
      rationale: "Responde a la pregunta de esta persona.",
    },
  },
  {
    tab: /^Ideas de anuncios/,
    id: "presence-add-ad",
    target: "draftId",
    value: "published-youtube",
    fields: {
      hypothesis: "Esta hipótesis se conserva sin cambiar de publicación.",
      audience: "Personas que coordinan operaciones",
      budget: "100",
    },
  },
  {
    tab: /^Resultados/,
    id: "presence-add-baseline",
    target: "platform",
    value: "YOUTUBE",
    fields: {
      sourceNote: "Las cifras observadas de la cuenta se conservan.",
      sourceUrl: "https://www.youtube.com/@brunova",
      followers: "0",
    },
  },
  {
    tab: /^Resultados/,
    id: "presence-add-metrics",
    target: "draftId",
    value: "published-youtube",
    fields: {
      sourceUrl: "https://www.youtube.com/watch?v=fixture",
      impressions: "0",
      views: "0",
      comments: "0",
      shares: "0",
      saves: "0",
      clicks: "0",
    },
  },
] as const

test("no enabled channels prevents empty requests, including during first load", async ({
  page,
}) => {
  const fixture = await uxRoutes(page, { holdRead: "dashboard" })
  addYouTubeHistory(fixture)
  fixture.dashboard.activePlatforms = []
  await page.goto("/es/portal/presence")
  await expect(
    page.getByText("Cargando esta sección…", { exact: true }),
  ).toBeVisible()
  for (const target of targets) {
    await tab(page, fixture, target.tab)
    const entry = await open(page, target.id)
    await expect(
      entry.locator(`select[name="${target.target}"]`),
    ).toHaveAttribute("required", "")
    await expect(
      entry.locator(`select[name="${target.target}"] option`),
    ).toHaveCount(0)
    await expect(
      entry.locator('form button:not([type]), form button[type="submit"]'),
    ).toBeDisabled()
    if (target.id !== "presence-add-draft")
      await expect(entry).toContainText("No hay opciones en redes habilitadas")
    await entry
      .locator("form")
      .evaluate((form: HTMLFormElement) => form.requestSubmit())
  }
  await expect(
    page.getByRole("heading", { name: youtubeTitle, exact: true }),
  ).toBeVisible()
  fixture.releaseRead()
  expect(fixture.mutations).toHaveLength(0)
})

test("a paused selection is cleared explicitly without silently retargeting or losing manual text", async ({
  page,
}) => {
  const fixture = await uxRoutes(page)
  addYouTubeHistory(fixture)
  await page.goto("/es/portal/presence")
  for (const target of targets) {
    await tab(page, fixture, target.tab)
    const entry = await open(page, target.id)
    await entry
      .locator(`select[name="${target.target}"]`)
      .selectOption(target.value)
    for (const [name, value] of Object.entries(target.fields))
      await entry.locator(`[name="${name}"]`).fill(value)
    expect(
      await entry
        .locator("form")
        .evaluate((form: HTMLFormElement) => form.checkValidity()),
    ).toBe(true)
  }
  fixture.dashboard.activePlatforms = ["LINKEDIN", "INSTAGRAM", "FACEBOOK"]
  await tab(page, fixture, /^Inspiración/)
  for (const target of targets) {
    await tab(page, fixture, target.tab)
    const entry = await open(page, target.id)
    await expect(entry.locator(`select[name="${target.target}"]`)).toHaveValue(
      "",
    )
    await expect(entry.getByRole("alert")).toContainText("Una opción cambió")
    for (const [name, value] of Object.entries(target.fields))
      await expect(entry.locator(`[name="${name}"]`)).toHaveValue(value)
    await entry
      .locator("form")
      .evaluate((form: HTMLFormElement) => form.requestSubmit())
  }
  expect(fixture.mutations).toHaveLength(0)
})

for (const view of ["overview", "content"] as const)
  test(`${view}: an already open editor survives a paused channel without allowing changes`, async ({
    page,
  }) => {
    const fixture = await uxRoutes(page)
    const draft = fixture.data.drafts!.find(
      (draft) => draft.id === "draft-youtube",
    )!
    draft.priority = draft.effective_priority = "HIGH"
    await page.goto("/es/portal/presence")
    await expect(
      page.getByRole("region", { name: "Tu siguiente revisión", exact: true }),
    ).toBeVisible()
    if (view === "overview") await tab(page, fixture, /^Contenido/)
    let fail = true
    await page.route("**/api/presence/v1/dashboard", async (route) => {
      if (fail) {
        fail = false
        await route.fulfill({
          status: 503,
          json: { code: "PRESENCE_UNAVAILABLE" },
        })
      } else await route.fallback()
    })
    await navigation(page)
      .getByRole("button", {
        name: view === "overview" ? /^Para revisar/ : /^Contenido/,
      })
      .click()
    await expect(page.locator(".presence__error")).toBeVisible()
    const piece =
      view === "overview"
        ? page.getByRole("region", {
            name: "Tu siguiente revisión",
            exact: true,
          })
        : page.locator("article.presence__row").filter({
            has: page.getByRole("heading", {
              name: youtubeTitle,
              exact: true,
            }),
          })
    await piece
      .getByRole("button", { name: "Editar texto", exact: true })
      .click()
    const caption = piece.getByRole("textbox", {
      name: "Texto de la publicación",
      exact: true,
    })
    const text = "Mi texto sigue aquí aunque se pause la red."
    await caption.fill(text)
    fixture.dashboard.activePlatforms = ["LINKEDIN", "INSTAGRAM", "FACEBOOK"]
    await page.getByRole("button", { name: "Reintentar", exact: true }).click()
    await expect(piece).toContainText(/Red pausada|Esta red está pausada/)
    await expect(caption).toHaveValue(text)
    await expect(
      piece.getByRole("button", { name: "Guardar texto", exact: true }),
    ).toBeDisabled()
    await expect(piece.getByRole("button", { name: /Aprobar/ })).toHaveCount(0)
    for (const action of await piece
      .getByRole("button", {
        name: /Priorizar|Quitar prioridad|Descartar publicación/,
      })
      .all())
      await expect(action).toBeDisabled()
    await piece
      .getByRole("form", { name: "Editar texto de publicación" })
      .evaluate((form: HTMLFormElement) => form.requestSubmit())
    expect(fixture.mutations).toHaveLength(0)
    await piece.getByRole("button", { name: "Cancelar", exact: true }).click()
    if (view === "overview") await expect(piece).not.toContainText(youtubeTitle)
    else await expect(piece).toHaveCount(0)
  })
