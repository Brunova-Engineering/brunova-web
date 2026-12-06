import { expect, test, type Page } from "@playwright/test"
import { mkdir } from "node:fs/promises"
import {
  editorialImage,
  presenceFixture,
  videoBase64,
} from "./fixtures/presence-data"

const screenshots = "/tmp/presence-creative-qa"
test.beforeEach(({ page }, info) => {
  void page
  test.skip(
    info.config.metadata.presenceFixture !== true,
    "Requires the dedicated synthetic session and API fixture configuration",
  )
})
type Mutation = {
  path: string
  body: Record<string, unknown>
  csrf: string | undefined
}

async function fixtureRoutes(
  page: Page,
  historicalManual = false,
  channelReady = true,
  browser = false,
) {
  const data = presenceFixture()
  const mutations: Mutation[] = []
  const mediaRequests: string[] = []
  let scheduledJob: Record<string, unknown> | null = null
  let scheduledCount = 0
  await page.route("**/api/presence/v1/**", async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace(
      "/api/presence/v1/",
      "",
    )
    if (request.method() !== "GET") {
      const body = request.postDataJSON() as Record<string, unknown>
      mutations.push({ path, body, csrf: request.headers()["x-csrf-token"] })
      const scheduleMatch = path.match(
        /^drafts\/([^/]+)\/approve-and-schedule$/,
      )
      if (scheduleMatch) {
        scheduledCount += 1
        const draft = data.drafts.find((item) => item.id === scheduleMatch[1])
        if (draft) draft.status = "APPROVED"
        scheduledJob = {
          id: `job-${scheduledCount}`,
          draft_id: scheduleMatch[1],
          platform: "LINKEDIN",
          account_name: "Brunova LinkedIn",
          scheduled_for: "2027-01-01T18:00:00Z",
          timezone: "America/Mexico_City",
          status: "SCHEDULED",
          published_url: null,
          published_at: null,
          error_code: null,
          updated_at: "2026-12-05T18:00:00Z",
        }
        await route.fulfill({ json: { job: scheduledJob } })
        return
      }
      const cancelMatch = path.match(/^publishing\/([^/]+)\/cancel$/)
      if (cancelMatch && scheduledJob) {
        scheduledJob = {
          ...scheduledJob,
          status: "CANCELLED",
          updated_at: "2026-12-05T18:01:00Z",
        }
        await route.fulfill({
          json: { id: scheduledJob.id, status: scheduledJob.status },
        })
        return
      }
      const reopenMatch = path.match(
        /^drafts\/([^/]+)\/reopen-for-publication$/,
      )
      if (reopenMatch) {
        const draft = data.drafts.find((item) => item.id === reopenMatch[1])
        if (draft) draft.status = "IN_REVIEW"
        await route.fulfill({ json: { item: draft } })
        return
      }
      const match = path.match(/^drafts\/([^/]+)\/(?:package-review|review)$/)
      const draft = data.drafts.find((item) => item.id === match?.[1])
      if (draft && typeof body.decision === "string")
        draft.status = body.decision
      await route.fulfill({ json: { ok: true } })
      return
    }
    if (path === "publishing")
      return route.fulfill({
        json: {
          channels: [
            {
              platform: "LINKEDIN",
              transport: browser ? "BROWSER" : "API",
              accountId: channelReady ? "li-1" : null,
              accountName: channelReady ? "Brunova LinkedIn" : null,
              ready: channelReady,
              blocker: channelReady
                ? null
                : browser
                  ? "MAC_PUBLISHER_UNAVAILABLE"
                  : "MISSING_PUBLISH_CREDENTIALS",
            },
          ],
          jobs: scheduledJob ? [scheduledJob] : [],
        },
      })
    if (/^drafts\/[^/]+\/publication-plan$/.test(path))
      return route.fulfill({
        json: {
          draftId: path.split("/")[1],
          platform: "LINKEDIN",
          transport: browser ? "BROWSER" : "API",
          accountId: channelReady ? "li-1" : null,
          accountName: channelReady ? "Brunova LinkedIn" : null,
          ready: channelReady,
          blocker: channelReady
            ? null
            : browser
              ? "MAC_PUBLISHER_UNAVAILABLE"
              : "MISSING_PUBLISH_CREDENTIALS",
          scheduledFor: "2027-01-01T18:00:00Z",
          timezone: "America/Mexico_City",
          planToken: "signed-plan-token",
        },
      })
    const value =
      path === "dashboard" && historicalManual
        ? {
            ...data.dashboard,
            manualRequest: {
              id: "old-request",
              status: "STARTED",
              run_id: "old-run-outside-recent-list",
            },
          }
        : (data[path as keyof typeof data] ?? [])
    await route.fulfill({
      json: path === "dashboard" ? value : { items: value },
    })
  })
  await page.route("**/api/presence-media/**", (route) =>
    route.fulfill({ contentType: "image/svg+xml", body: editorialImage }),
  )
  await page.route("https://media.example.test/**", (route) => {
    mediaRequests.push(route.request().url())
    return route.fulfill(
      route.request().url().endsWith(".mp4")
        ? {
            contentType: "video/mp4",
            body: Buffer.from(videoBase64, "base64"),
          }
        : { contentType: "image/svg+xml", body: editorialImage },
    )
  })
  await page.route("https://drive.google.com/**", (route) => {
    mediaRequests.push(route.request().url())
    return route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><html lang="es"><body style="margin:0;background:#f5efd9;color:#163d39;font:24px Arial;padding:40px"><h1>Vista de Drive de prueba</h1><p>Material completo del carrusel de Brunova.</p></body></html>',
    })
  })
  return {
    data,
    mutations,
    mediaRequests,
    setChannelReady(value: boolean) {
      channelReady = value
    },
  }
}

async function assertFits(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
  await expect(page.locator(".workspace-header")).toBeVisible()
  const header = await page.locator(".workspace-header").boundingBox()
  expect(header!.y).toBe(0)
  const preview = await page.locator(".social-preview").first().boundingBox()
  if (preview) {
    expect(preview.x).toBeGreaterThanOrEqual(0)
    expect(preview.x + preview.width).toBeLessThanOrEqual(
      page.viewportSize()!.width + 1,
    )
  }
}

async function screenshot(page: Page, name: string) {
  await mkdir(screenshots, { recursive: true })
  await page.screenshot({ path: `${screenshots}/${name}.png`, fullPage: true })
  await page.screenshot({ path: `${screenshots}/${name}-viewport.png` })
}

test("Nat sees a full social preview and can request changes without opening technical details", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.addInitScript(() => localStorage.setItem("brunova-theme", "light"))
  const { mutations } = await fixtureRoutes(page)
  await page.goto("/es/portal/presence")
  const desk = page.getByRole("region", {
    name: "Tu siguiente revisión",
    exact: true,
  })
  await expect(desk).toBeVisible()
  await expect(
    desk.getByRole("article", {
      name: "Publicación de Brunova en LinkedIn",
      exact: true,
    }),
  ).toBeVisible()
  const image = desk.getByRole("img", {
    name: "Material visual de la publicación de Brunova",
  })
  await expect(image).toBeVisible()
  await expect
    .poll(() =>
      image.evaluate((element: HTMLImageElement) => element.naturalWidth),
    )
    .toBe(1200)
  expect(
    await image.evaluate((element) => getComputedStyle(element).objectFit),
  ).toBe("contain")
  expect(await desk.locator(".social-preview__copy").innerText()).toContain(
    "\n\n",
  )
  await expect(
    desk.getByRole("button", { name: "Aprobar y programar", exact: true }),
  ).toBeVisible()
  await expect(
    desk.getByRole("button", { name: "Pedir cambios", exact: true }),
  ).toBeVisible()
  await expect(
    desk.getByRole("button", { name: "Descartar publicación", exact: true }),
  ).toBeVisible()
  expect(
    await desk
      .getByRole("button", { name: "Aprobar y programar", exact: true })
      .evaluate((element) => element.closest("details") === null),
  ).toBe(true)
  await expect(desk.locator(".presence__creative-brief dd").last()).toHaveText(
    "Iniciar una conversación útil para encontrar el primer piloto",
  )
  const writerInstruction = desk.getByText(
    "Preparar una pieza genérica en español con instrucciones para el redactor.",
    { exact: false },
  )
  await expect(writerInstruction).toBeHidden()
  await desk.getByText("Origen, derechos y detalles", { exact: true }).click()
  await expect(writerInstruction).toBeVisible()
  await desk.getByText("Origen, derechos y detalles", { exact: true }).click()
  expect(mutations).toHaveLength(0)
  await desk.scrollIntoViewIfNeeded()
  await assertFits(page)
  const header = await page.locator(".workspace-header").boundingBox()
  const tabs = await page.locator(".presence__tabs").boundingBox()
  expect(tabs!.y).toBeGreaterThanOrEqual(header!.y + header!.height - 1)
  await screenshot(page, "review-desktop-light")
  await desk.getByRole("button", { name: "Pedir cambios", exact: true }).click()
  await desk
    .getByLabel("¿Qué te gustaría cambiar?", { exact: true })
    .fill("Más cercano y una pregunta al final.")
  await expect(
    desk.getByRole("button", { name: "Aprobar y programar", exact: true }),
  ).toBeDisabled()
  expect(mutations).toHaveLength(0)
  await desk
    .getByRole("button", { name: "Enviar cambios", exact: true })
    .click()
  await expect.poll(() => mutations.length).toBe(1)
  expect(mutations[0]).toMatchObject({
    path: "drafts/draft-linkedin/package-review",
    csrf: "presence-browser-csrf-fixture",
    body: {
      decision: "CHANGES_REQUESTED",
      note: "Más cercano y una pregunta al final.",
      assetIds: ["11111111-1111-4111-8111-111111111111"],
    },
  })
  expect(mutations[0]!.body.commandId).toMatch(/^[a-f0-9-]{36}$/)
})

test("pending, channel and status filters keep copy, images, Drive and playable video together", async ({
  page,
}) => {
  const { mutations } = await fixtureRoutes(page)
  await page.goto("/es/portal/presence")
  await expect(
    page.getByRole("region", { name: "Tu siguiente revisión", exact: true }),
  ).toBeVisible()
  await page.getByRole("button", { name: /^Contenido/ }).click()
  const status = page.getByRole("group", {
    name: "Estado de las piezas",
    exact: true,
  })
  await expect(
    status.getByRole("button", { name: "Por revisar", exact: true }),
  ).toHaveAttribute("aria-pressed", "true")
  await expect(page.locator(".presence__row .social-preview")).toHaveCount(3)
  const youtube = page.getByRole("article", {
    name: "Publicación de Brunova en YouTube",
    exact: true,
  })
  await expect(youtube).toContainText(
    "Un minuto para ver cómo fluye la información.",
  )
  await expect(youtube).not.toContainText(
    "Plano 1: mostrar una hoja de cálculo",
  )
  const productionNotes = page.locator(
    ".social-preview[data-platform=youtube] .social-preview__production",
  )
  await expect(productionNotes).not.toHaveAttribute("open")
  await productionNotes.locator("summary").click()
  await expect(productionNotes).toContainText(
    "Plano 1: mostrar una hoja de cálculo",
  )
  await productionNotes.locator("summary").click()
  const video = page.locator(".social-preview video")
  await expect(video).toBeVisible()
  await expect
    .poll(() =>
      video.evaluate((element: HTMLVideoElement) => element.readyState),
    )
    .toBeGreaterThanOrEqual(1)
  await expect(video).toHaveAttribute("controls", "")
  await expect(video).not.toHaveAttribute("autoplay")
  const drive = page.getByTitle("Vista del archivo de Google Drive")
  await expect(drive).toHaveAttribute(
    "src",
    "https://drive.google.com/file/d/fixtureCarousel123/preview",
  )
  await expect(drive).toBeVisible()
  await page
    .locator(".presence__filters")
    .getByRole("combobox", { name: "Red", exact: true })
    .selectOption("INSTAGRAM")
  await expect(page.locator(".presence__row .social-preview")).toHaveCount(1)
  await expect(
    page.getByRole("article", {
      name: "Publicación de Brunova en Instagram",
      exact: true,
    }),
  ).toBeVisible()
  await page
    .locator(".presence__filters")
    .getByRole("combobox", { name: "Red", exact: true })
    .selectOption("ALL")
  await status.getByRole("button", { name: "Aprobadas", exact: true }).click()
  await expect(page.locator(".presence__row .social-preview")).toHaveCount(1)
  await expect(
    page.getByText(
      "Esta pieza ya está aprobada para preparar su publicación.",
      { exact: true },
    ),
  ).toBeVisible()
  await status.getByRole("button", { name: "Publicadas", exact: true }).click()
  await expect(
    page.getByRole("link", { name: "Ver publicación", exact: false }).first(),
  ).toHaveAttribute("href", "https://www.facebook.com/brunova/posts/fixture")
  await status
    .getByRole("button", { name: "Todas las etapas", exact: true })
    .click()
  await expect(page.locator(".presence__row .social-preview")).toHaveCount(5)
  expect(mutations).toHaveLength(0)
  await screenshot(page, "content-media-and-filters")
})

test("assets, proposed dates and suggested replies each have an inline review view", async ({
  page,
}) => {
  const { mutations, mediaRequests } = await fixtureRoutes(page)
  await page.goto("/es/portal/presence")
  await page.getByRole("button", { name: /^Archivos y fechas/ }).click()
  await expect(page.locator(".presence__row .social-preview")).toHaveCount(4)
  await expect(
    page.getByRole("heading", { name: "Fechas propuestas", exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole("article", {
      name: "Publicación de Brunova en LinkedIn",
      exact: true,
    }),
  ).toHaveCount(2)
  const status = page.getByRole("group", {
    name: "Estado de los archivos",
    exact: true,
  })
  await expect(
    status.getByRole("button", { name: "Por revisar", exact: true }),
  ).toHaveAttribute("aria-pressed", "true")
  expect(
    mediaRequests.some((url) => /historical-image|fixturePaused/.test(url)),
  ).toBe(false)
  await status.getByRole("button", { name: "Aprobados", exact: true }).click()
  await expect(page.locator(".presence__row .social-preview")).toHaveCount(2)
  await expect(
    page.getByText(
      "Esta pieza ya está aprobada para preparar su publicación.",
      { exact: true },
    ),
  ).toBeVisible()
  await status
    .getByRole("button", { name: "Todas las etapas", exact: true })
    .click()
  await expect(page.locator(".presence__row .social-preview")).toHaveCount(5)
  expect(mediaRequests.some((url) => url.includes("fixturePaused"))).toBe(false)
  await status.getByRole("button", { name: "Por revisar", exact: true }).click()
  await expect(page.locator(".presence__row .social-preview")).toHaveCount(4)
  await screenshot(page, "assets-calendar")
  await page.getByRole("button", { name: /^Conversaciones/ }).click()
  const reply = page.locator(".presence__reply-preview")
  await expect(reply).toBeVisible()
  await expect(reply).toContainText("VISTA PREVIA DE RESPUESTA · NO ENVIADA")
  await expect(reply).toContainText("¿Qué información necesitan conciliar?")
  await expect(
    page.getByRole("button", { name: "Aprobar respuesta", exact: true }),
  ).toBeVisible()
  expect(mutations).toHaveLength(0)
  await screenshot(page, "conversation-reply")
})

test("English mobile review respects dark and system appearance without overflow or automatic approval", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: "dark" })
  await page.addInitScript(() =>
    localStorage.setItem("brunova-theme", "system"),
  )
  const { mutations } = await fixtureRoutes(page)
  await page.goto("/portal/presence")
  await expect(
    page.getByRole("heading", { name: "Your next great post." }),
  ).toBeVisible()
  const desk = page.getByRole("region", {
    name: "Your next review",
    exact: true,
  })
  await expect(
    desk.getByRole("article", {
      name: "Brunova post on LinkedIn",
      exact: true,
    }),
  ).toBeVisible()
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark")
  await desk.scrollIntoViewIfNeeded()
  await assertFits(page)
  await screenshot(page, "review-mobile-dark-en")
  const appearance = page.locator(".site-utilities--header")
  await appearance
    .getByRole("button", { name: "Appearance", exact: true })
    .click()
  await appearance.getByText("Light", { exact: true }).click()
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light")
  await page.keyboard.press("Escape")
  await assertFits(page)
  await screenshot(page, "review-mobile-light-en")
  await page.getByRole("button", { name: /^Content/ }).click()
  await expect(page.locator(".presence__row .social-preview")).toHaveCount(3)
  await assertFits(page)
  expect(mutations).toHaveLength(0)
})

for (const width of [320, 390, 768, 1440]) {
  test(`engine execution lives in the Presence header at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    const { mutations } = await fixtureRoutes(page)
    await page.goto("/es/portal/presence")
    const header = page.locator(".workspace-header")
    const control = header.locator(".engine-header-control")
    await expect(control).toBeVisible()
    await control.locator("summary").click()
    await expect(
      control.getByRole("button", { name: "Iniciar corrida manual" }),
    ).toBeVisible()
    await expect(
      page
        .locator("main")
        .getByRole("button", { name: "Iniciar corrida manual" }),
    ).toHaveCount(0)
    await expect(
      control.getByText("19:00 a 21:00", { exact: true }),
    ).toBeVisible()
    const panel = await control
      .locator(".engine-header-control__panel")
      .boundingBox()
    expect(panel!.x).toBeGreaterThanOrEqual(0)
    expect(panel!.x + panel!.width).toBeLessThanOrEqual(width + 1)
    await screenshot(page, `header-presence-${width}`)
    await page.keyboard.press("Escape")
    await expect(control).not.toHaveAttribute("open", "")
    await page.getByRole("button", { name: /^Contenido/ }).click()
    await expect(control).toBeVisible()
    await assertFits(page)
    expect(mutations).toHaveLength(0)
  })
}

test("approval schedules the reviewed piece automatically and confirms its receipt", async ({
  page,
}) => {
  const { mutations } = await fixtureRoutes(page)
  await page.goto("/es/portal/presence")
  const desk = page.getByRole("region", {
    name: "Tu siguiente revisión",
    exact: true,
  })
  await expect(desk.getByText(/Brunova LinkedIn/)).toBeVisible()
  await expect(desk.getByText(/hora de Ciudad de México/)).toBeVisible()
  await desk
    .getByRole("button", { name: "Aprobar y programar", exact: true })
    .click()
  await expect.poll(() => mutations.length).toBe(1)
  await expect(
    page.getByText("Publicación programada", { exact: true }),
  ).toBeVisible()
  expect(
    mutations.filter((item) => item.path.endsWith("/approve-and-schedule")),
  ).toHaveLength(1)
  const scheduled = mutations.find((item) =>
    item.path.endsWith("/approve-and-schedule"),
  )!
  expect(scheduled.body).toMatchObject({
    planToken: "signed-plan-token",
    expectedUpdatedAt: expect.any(String),
    assetIds: expect.any(Array),
    commandId: expect.any(String),
  })
  await expect(page.getByText("Descargar paquete para publicar")).toHaveCount(0)
  await expect(page.getByLabel("URL de la publicación real")).toHaveCount(0)
  await page.getByRole("button", { name: /^Contenido/ }).click()
  await page.getByRole("button", { name: "Aprobadas", exact: true }).click()
  const scheduledRow = page.locator(".presence__row").filter({
    hasText: "Menos hojas sueltas",
  })
  await scheduledRow
    .getByRole("button", { name: "Cancelar programación" })
    .click()
  await expect(scheduledRow.getByText("Programación cancelada")).toBeVisible()
  expect(mutations[1]).toMatchObject({
    path: "publishing/job-1/cancel",
    body: {
      expectedUpdatedAt: "2026-12-05T18:00:00Z",
      commandId: expect.any(String),
    },
  })
  await scheduledRow
    .getByRole("button", { name: "Revisar de nuevo", exact: true })
    .click()
  await page.getByRole("button", { name: "Por revisar", exact: true }).click()
  const reReviewed = page.locator(".presence__row").filter({
    hasText: "Menos hojas sueltas",
  })
  await reReviewed
    .getByRole("button", { name: "Aprobar y programar", exact: true })
    .click()
  await expect.poll(() => mutations.length).toBe(4)
  expect(mutations[3]!.path).toBe("drafts/draft-linkedin/approve-and-schedule")
  expect(
    mutations.filter((item) => item.path.endsWith("/approve-and-schedule")),
  ).toHaveLength(2)
})

test("missing account credentials disable scheduling with a clear explanation", async ({
  page,
}) => {
  const { mutations } = await fixtureRoutes(page, false, false)
  await page.goto("/es/portal/presence")
  const desk = page.getByRole("region", {
    name: "Tu siguiente revisión",
    exact: true,
  })
  await expect(
    desk.getByText("Conexión pendiente", { exact: true }),
  ).toBeVisible()
  await expect(desk.getByText(/Falta conectar la cuenta oficial/)).toBeVisible()
  await expect(
    desk.getByRole("button", { name: "Aprobar y programar", exact: true }),
  ).toBeDisabled()
  expect(mutations).toHaveLength(0)
})

test("legacy editorial approvals require a fresh publication review", async ({
  page,
}) => {
  const { mutations } = await fixtureRoutes(page)
  await page.goto("/es/portal/presence")
  await page.getByRole("button", { name: /^Contenido/ }).click()
  await page.getByRole("button", { name: "Aprobadas", exact: true }).click()
  const legacy = page.locator(".presence__row").filter({
    hasText: "Aprobada para preparar",
  })
  await expect(
    legacy.getByText(
      "Aprobada antes de la publicación automática; requiere una nueva revisión.",
    ),
  ).toBeVisible()
  await legacy
    .getByRole("button", { name: "Preparar publicación", exact: true })
    .click()
  await expect.poll(() => mutations.length).toBe(1)
  expect(mutations[0]).toMatchObject({
    path: "drafts/draft-approved/reopen-for-publication",
    body: {
      expectedUpdatedAt: expect.any(String),
      commandId: expect.any(String),
    },
  })
  await page.getByRole("button", { name: "Por revisar", exact: true }).click()
  const reopened = page.locator(".presence__row").filter({
    hasText: "Aprobada para preparar",
  })
  await expect(
    reopened.getByRole("button", {
      name: "Aprobar y programar",
      exact: true,
    }),
  ).toBeVisible()
  expect(
    mutations.some((item) => item.path.endsWith("/approve-and-schedule")),
  ).toBe(false)
})

for (const width of [390, 1440]) {
  test(`Acquisition header survives tab changes and safely reports unavailable activity at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.route("**/api/acquisition/v1/**", async (route) => {
      const path = new URL(route.request().url()).pathname
      if (path.endsWith("/cycles"))
        return route.fulfill({ json: { items: [], nextCursor: null } })
      return route.fulfill({
        status: 503,
        json: { code: "FIXTURE_UNAVAILABLE" },
      })
    })
    await page.goto("/es/portal/acquisition")
    const header = page.locator(".workspace-header")
    const control = header.locator(".engine-header-control")
    await expect(
      control.getByText("Sin verificar", { exact: true }),
    ).toBeVisible()
    await control.locator("summary").click()
    await expect(
      control.getByText("Ventana de hasta 2 horas", { exact: true }),
    ).toBeVisible()
    await expect(control.getByRole("alert")).toContainText(
      "No se pudo verificar",
    )
    await screenshot(page, `header-acquisition-${width}`)
    await page.keyboard.press("Escape")
    await page.getByRole("button", { name: "Exploración", exact: true }).click()
    await expect(control).toBeVisible()
    await expect(
      page
        .locator("main")
        .getByRole("button", { name: /Solicitar ejecución manual/ }),
    ).toHaveCount(0)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true)
  })
}

test("an old Mac start receipt is labelled as historical rather than an active run", async ({
  page,
}) => {
  await fixtureRoutes(page, true)
  await page.goto("/es/portal/presence")
  const control = page.locator(".workspace-header .engine-header-control")
  await expect(control.locator("summary")).toContainText("En espera")
  await control.locator("summary").click()
  await expect(control.getByRole("status")).toHaveText(
    "Última solicitud a la Mac: inicio registrado",
  )
})

for (const ready of [true, false]) {
  test(`browser publishing ${ready ? "shows the Mac dependency" : "blocks an offline Mac"}`, async ({
    page,
  }) => {
    const { mutations } = await fixtureRoutes(page, false, ready, true)
    await page.goto("/es/portal/presence")
    const desk = page.getByRole("region", {
      name: "Tu siguiente revisión",
      exact: true,
    })
    if (ready) {
      await expect(
        desk.getByText(
          "Publica Panky desde la Mac. Debe estar encendida y conectada.",
        ),
      ).toBeVisible()
      await expect(
        desk.getByRole("button", { name: "Aprobar y programar", exact: true }),
      ).toBeEnabled()
    } else {
      await expect(
        desk.getByText("Mac de publicación desconectada", { exact: true }),
      ).toBeVisible()
      await expect(
        desk.getByRole("button", { name: "Aprobar y programar", exact: true }),
      ).toBeDisabled()
    }
    expect(mutations).toHaveLength(0)
    await assertFits(page)
  })
}

test("Mac availability refreshes while the review is open without changing content", async ({
  page,
}) => {
  await page.clock.install()
  const fixture = await fixtureRoutes(page, false, true, true)
  await page.goto("/es/portal/presence")
  const desk = page.getByRole("region", {
    name: "Tu siguiente revisión",
    exact: true,
  })
  const approve = desk.getByRole("button", {
    name: "Aprobar y programar",
    exact: true,
  })
  await expect(approve).toBeEnabled()
  fixture.setChannelReady(false)
  await page.clock.fastForward(15001)
  await expect(
    desk.getByText("Mac de publicación desconectada", { exact: true }),
  ).toBeVisible()
  await expect(approve).toBeDisabled()
  fixture.setChannelReady(true)
  await page.clock.fastForward(15001)
  await expect(approve).toBeEnabled()
  expect(fixture.mutations).toHaveLength(0)
})
