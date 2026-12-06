import { expect, test, type Page } from "@playwright/test"
import { mkdir } from "node:fs/promises"
import { portraitVideoBase64 } from "./fixtures/presence-portrait-video"
import {
  editorialImage,
  presenceFixture,
  videoBase64,
} from "./fixtures/presence-data"

test.beforeEach(({}, info) => {
  test.skip(
    info.config.metadata.presenceFixture !== true,
    "Requires the dedicated synthetic session and API fixture configuration",
  )
})

async function fixtureRoutes(page: Page, conflict = false) {
  const data = presenceFixture()
  const drafts = data.drafts.map((draft) => ({
    ...draft,
    updated_at: "2026-12-03T17:00:00.000Z",
  }))
  const mutations: {
    path: string
    body: Record<string, unknown>
    csrf?: string
  }[] = []
  const reads: string[] = []
  await page.route("**/api/presence/v1/**", async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace(
      "/api/presence/v1/",
      "",
    )
    if (request.method() === "GET") {
      reads.push(path)
      if (path === "publishing") {
        await route.fulfill({
          json: {
            channels: [
              {
                platform: "LINKEDIN",
                accountId: "li-1",
                accountName: "Brunova LinkedIn",
                ready: true,
                blocker: null,
              },
            ],
            jobs: [],
          },
        })
        return
      }
      if (/^drafts\/[^/]+\/publication-plan$/.test(path)) {
        await route.fulfill({
          json: {
            draftId: path.split("/")[1],
            platform: "LINKEDIN",
            accountId: "li-1",
            accountName: "Brunova LinkedIn",
            ready: true,
            blocker: null,
            scheduledFor: "2027-01-01T18:00:00Z",
            timezone: "America/Mexico_City",
            planToken: "signed-plan-token",
          },
        })
        return
      }
      if (/^drafts\/[^/]+$/.test(path)) {
        await route.fulfill({
          json: { item: drafts.find((draft) => path === `drafts/${draft.id}`) },
        })
        return
      }
      const value =
        path === "drafts" ? drafts : (data[path as keyof typeof data] ?? [])
      await route.fulfill({
        json: path === "dashboard" ? value : { items: value },
      })
      return
    }
    const body = request.postDataJSON() as Record<string, unknown>
    mutations.push({ path, body, csrf: request.headers()["x-csrf-token"] })
    if (/^drafts\/[^/]+\/approve-and-schedule$/.test(path)) {
      const draft = drafts.find(
        (item) => path === `drafts/${item.id}/approve-and-schedule`,
      )
      if (draft && body.expectedUpdatedAt !== draft.updated_at) {
        await route.fulfill({
          status: 409,
          json: { code: "DRAFT_REVIEW_CONFLICT" },
        })
      } else {
        await route.fulfill({
          json: { job: { id: "job-1", status: "SCHEDULED" } },
        })
      }
      return
    }
    const draft = drafts.find((item) =>
      ["revision", "review", "package-review"].some(
        (action) => path === `drafts/${item.id}/${action}`,
      ),
    )
    if (!draft) {
      await route.fulfill({
        status: 400,
        json: { code: "UNEXPECTED_MUTATION" },
      })
      return
    }
    if (!path.endsWith("/revision")) {
      if (body.expectedUpdatedAt !== draft.updated_at) {
        await route.fulfill({
          status: 409,
          json: { code: "DRAFT_REVIEW_CONFLICT" },
        })
      } else {
        draft.status = String(body.decision)
        await route.fulfill({ json: { ok: true } })
      }
      return
    }
    if (draft.status !== "IN_REVIEW") {
      await route.fulfill({
        status: 409,
        json: { code: "DRAFT_NOT_REVISABLE" },
      })
      return
    }
    if (conflict && mutations.length === 1) {
      draft.body = "Texto actualizado por otra persona."
      draft.updated_at = "2026-12-03T17:01:00.000Z"
      await route.fulfill({
        status: 409,
        json: { code: "DRAFT_REVISION_CONFLICT" },
      })
      return
    }
    if (body.expectedUpdatedAt !== draft.updated_at) {
      await route.fulfill({
        status: 409,
        json: { code: "DRAFT_REVISION_CONFLICT" },
      })
      return
    }
    draft.body = String(body.body)
    draft.updated_at = "2026-12-03T17:02:00.000Z"
    await route.fulfill({
      json: {
        draft,
        revision: { id: `revision-${mutations.length}`, draft_id: draft.id },
      },
    })
  })
  await page.route("**/api/presence-media/**", (route) =>
    route.fulfill(
      route.request().url().endsWith(".mp4")
        ? { contentType: "video/mp4", body: Buffer.from(videoBase64, "base64") }
        : { contentType: "image/svg+xml", body: editorialImage },
    ),
  )
  await page.route("https://drive.google.com/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><html><body>Material de prueba</body></html>",
    }),
  )
  await page.route("https://media.example.test/**", (route) =>
    route.fulfill(
      route.request().url().endsWith(".mp4")
        ? { contentType: "video/mp4", body: Buffer.from(videoBase64, "base64") }
        : { contentType: "image/svg+xml", body: editorialImage },
    ),
  )
  return { drafts, mutations, reads }
}

for (const viewport of [
  { width: 320, height: 740 },
  { width: 375, height: 812 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 844, height: 390 },
]) {
  test(`caption editing preserves review state and fits ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    const { drafts, mutations } = await fixtureRoutes(page)
    await page.goto("/es/portal/presence")
    const desk = page.getByRole("region", {
      name: "Tu siguiente revisión",
      exact: true,
    })
    await desk
      .getByRole("button", { name: "Editar texto", exact: true })
      .click()
    const field = desk.getByRole("textbox", {
      name: "Texto de la publicación",
      exact: true,
    })
    await expect(field).toBeFocused()
    await expect(field).toHaveValue(drafts[0]!.body)
    await expect(
      desk.getByRole("button", { name: "Aprobar y programar", exact: true }),
    ).toBeDisabled()
    expect(
      await field.evaluate((element) => getComputedStyle(element).fontSize),
    ).toBe("16px")
    await expect(field).toHaveAttribute("maxlength", "5978")
    await field.fill(
      "Un cambio pequeño.\n\nMás tiempo para tu equipo. #Brunova",
    )
    await field.scrollIntoViewIfNeeded()
    const box = await field.boundingBox()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
    for (const button of await desk
      .locator(".presence-caption-editor__actions button")
      .all()) {
      const target = await button.boundingBox()
      expect(target!.height).toBeGreaterThanOrEqual(44)
    }
    await mkdir("/tmp/brunova-caption-editor-qa", { recursive: true })
    await page.screenshot({
      path: `/tmp/brunova-caption-editor-qa/editor-${viewport.width}.png`,
      fullPage: true,
    })
    await page.screenshot({
      path: `/tmp/brunova-caption-editor-qa/editor-${viewport.width}-viewport.png`,
    })
    await desk
      .getByRole("button", { name: "Guardar texto", exact: true })
      .click()
    await expect(desk.locator(".presence-caption-editor__success")).toHaveText(
      "Texto guardado. Sigue por revisar.",
    )
    await expect(desk.locator(".social-preview__copy-content")).toHaveText(
      "Un cambio pequeño.\n\nMás tiempo para tu equipo. #Brunova",
    )
    await expect(
      desk.getByRole("button", { name: "Aprobar y programar", exact: true }),
    ).toBeEnabled()
    expect(drafts[0]!.status).toBe("IN_REVIEW")
    expect(mutations).toHaveLength(1)
    expect(mutations[0]).toMatchObject({
      path: "drafts/draft-linkedin/revision",
      csrf: "presence-browser-csrf-fixture",
      body: { expectedUpdatedAt: "2026-12-03T17:00:00.000Z" },
    })
    expect(mutations[0]!.body).not.toHaveProperty("decision")
    expect(mutations[0]!.body.commandId).toMatch(/^[\da-f-]{36}$/)
    await page.getByRole("button", { name: /^Contenido/ }).click()
    const youtube = page
      .locator(".presence__row")
      .filter({ has: page.locator('.social-preview[data-platform="youtube"]') })
    await youtube
      .getByRole("button", { name: "Editar texto", exact: true })
      .click()
    await expect(
      youtube.getByRole("textbox", {
        name: "Texto de la publicación",
        exact: true,
      }),
    ).toHaveValue(
      "Un minuto para ver cómo fluye la información.\n\n¿Cuál sería tu primer paso?",
    )
    await youtube
      .getByRole("textbox")
      .fill("Un flujo más claro.\n\n¿Empezamos?")
    await youtube
      .getByRole("button", { name: "Guardar texto", exact: true })
      .click()
    await expect(
      youtube.locator(".presence-caption-editor").getByRole("status"),
    ).toHaveText("Texto guardado. Sigue por revisar.")
    expect(mutations).toHaveLength(2)
    expect(mutations[1]!.body.body).toBe(
      "Título: ¿Dónde se pierde tu información?\nGuion para video vertical.\nPlano 1: mostrar una hoja de cálculo sin datos reales.\n\nTexto de publicación:\nUn flujo más claro.\n\n¿Empezamos?",
    )
    await expect(youtube.locator(".social-preview__copy-content")).toHaveText(
      "Un flujo más claro.\n\n¿Empezamos?",
    )
    await expect(
      youtube.locator(".social-preview__production"),
    ).not.toHaveAttribute("open")
  })
}

test("a stale save preserves typed copy and requires explicit review of the current version", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { drafts, mutations } = await fixtureRoutes(page, true)
  await page.goto("/es/portal/presence")
  const desk = page.getByRole("region", {
    name: "Tu siguiente revisión",
    exact: true,
  })
  await desk.getByRole("button", { name: "Editar texto", exact: true }).click()
  const field = desk.getByRole("textbox", {
    name: "Texto de la publicación",
    exact: true,
  })
  await field.fill("Mi versión se conserva.")
  await desk.getByRole("button", { name: "Guardar texto", exact: true }).click()
  await expect(desk.getByRole("alert")).toContainText("Tu texto se conserva")
  await expect(field).toHaveValue("Mi versión se conserva.")
  await expect(
    desk.getByRole("button", { name: "Guardar texto", exact: true }),
  ).toBeDisabled()
  expect(mutations).toHaveLength(1)
  await desk
    .getByRole("button", { name: "Ver versión actual", exact: true })
    .click()
  await expect(desk.locator(".presence-caption-editor__current")).toHaveText(
    "Texto actualizado por otra persona.",
  )
  await expect(field).toHaveValue("Mi versión se conserva.")
  expect(mutations).toHaveLength(1)
  await desk
    .getByRole("button", {
      name: "Conservar mi texto y continuar",
      exact: true,
    })
    .click()
  expect(mutations).toHaveLength(1)
  await desk.getByRole("button", { name: "Guardar texto", exact: true }).click()
  await expect(desk.locator(".presence-caption-editor__success")).toContainText(
    "Texto guardado",
  )
  expect(mutations).toHaveLength(2)
  expect(mutations[1]!.body.expectedUpdatedAt).toBe("2026-12-03T17:01:00.000Z")
  expect(drafts[0]!.status).toBe("IN_REVIEW")
  expect(
    mutations.every(
      (mutation) =>
        mutation.path.endsWith("/revision") && !("decision" in mutation.body),
    ),
  ).toBe(true)
})

for (const viewport of [
  { width: 320, height: 664 },
  { width: 375, height: 664 },
  { width: 390, height: 664 },
  { width: 430, height: 664 },
  { width: 844, height: 390 },
]) {
  test(`a complete portrait video fits below sticky navigation at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    const { mutations } = await fixtureRoutes(page)
    await page.route("https://media.example.test/**", (route) =>
      route.fulfill({
        contentType: "video/mp4",
        body: Buffer.from(portraitVideoBase64, "base64"),
      }),
    )
    await page.goto("/es/portal/presence")
    await page.getByRole("button", { name: /^Contenido/ }).click()
    const video = page.locator(".social-preview video")
    await expect(video).toBeVisible()
    await expect
      .poll(() =>
        video.evaluate((element: HTMLVideoElement) => element.videoHeight),
      )
      .toBe(320)
    await video.evaluate((element) =>
      element.scrollIntoView({ block: "start", behavior: "instant" }),
    )
    await page.waitForTimeout(100)
    const geometry = await video.evaluate((element) => {
      const frame = element.getBoundingClientRect()
      const header = document
        .querySelector(".workspace-header")!
        .getBoundingClientRect()
      const tabs = document
        .querySelector(".presence__tabs")!
        .getBoundingClientRect()
      return {
        top: frame.top,
        bottom: frame.bottom,
        height: frame.height,
        chromeBottom: Math.max(header.bottom, tabs.bottom),
        viewport: window.innerHeight,
        fit: getComputedStyle(element).objectFit,
      }
    })
    expect(geometry.top).toBeGreaterThanOrEqual(geometry.chromeBottom - 1)
    expect(geometry.bottom).toBeLessThanOrEqual(geometry.viewport - 8)
    expect(geometry.height).toBeGreaterThan(120)
    expect(geometry.fit).toBe("contain")
    await expect(video).toHaveAttribute("controls", "")
    await expect(video).not.toHaveAttribute("autoplay")
    expect(mutations).toHaveLength(0)
    await mkdir("/tmp/brunova-caption-editor-qa", { recursive: true })
    await page.screenshot({
      path: `/tmp/brunova-caption-editor-qa/video-${viewport.width}.png`,
    })
  })
}

for (const scope of ["package", "text"]) {
  test(`a stale ${scope} approval cannot approve unseen revised copy`, async ({
    page,
  }) => {
    const { drafts, mutations } = await fixtureRoutes(page)
    await page.goto("/es/portal/presence")
    await expect(
      page.getByRole("region", { name: "Tu siguiente revisión", exact: true }),
    ).toBeVisible()
    if (scope === "text")
      await page.getByRole("button", { name: /^Contenido/ }).click()
    const card =
      scope === "package"
        ? page.getByRole("region", {
            name: "Tu siguiente revisión",
            exact: true,
          })
        : page.locator(".presence__row").filter({
            has: page.locator('.social-preview[data-platform="linkedin"]'),
          })
    await expect(card.locator(".social-preview__copy-content")).toContainText(
      "¿Tu equipo copia",
    )
    drafts[0]!.body =
      "Otra persona guardó un texto nuevo que aún no has revisado."
    drafts[0]!.updated_at = "2026-12-03T17:01:00.000Z"
    await card
      .getByRole("button", {
        name: "Aprobar y programar",
        exact: true,
      })
      .click()
    await expect(page.locator(".presence__error[role=alert]")).toContainText(
      "Esta pieza cambió desde que la viste",
    )
    expect(mutations).toHaveLength(1)
    expect(mutations[0]!.body.expectedUpdatedAt).toBe(
      "2026-12-03T17:00:00.000Z",
    )
    expect(drafts[0]!.status).toBe("IN_REVIEW")
    await page
      .getByRole("button", { name: "Actualizar vista", exact: true })
      .click()
    await expect(card.locator(".social-preview__copy-content")).toHaveText(
      "Otra persona guardó un texto nuevo que aún no has revisado.",
    )
    expect(mutations).toHaveLength(1)
    expect(drafts[0]!.status).toBe("IN_REVIEW")
  })
}

test("background polling cannot replace an open editor, even when another person approved the piece", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { drafts, mutations, reads } = await fixtureRoutes(page)
  await page.goto("/es/portal/presence")
  const desk = page.getByRole("region", {
    name: "Tu siguiente revisión",
    exact: true,
  })
  await expect(desk).toBeVisible()
  await page.clock.install()
  await desk.getByRole("button", { name: "Editar texto", exact: true }).click()
  const field = desk.getByRole("textbox", {
    name: "Texto de la publicación",
    exact: true,
  })
  await field.fill("Este texto no debe perderse.")
  const initialReads = reads.filter((path) => path === "drafts").length
  drafts[0]!.status = "APPROVED"
  drafts[0]!.updated_at = "2026-12-03T17:01:00.000Z"
  await page.clock.fastForward(16000)
  expect(reads.filter((path) => path === "drafts")).toHaveLength(initialReads)
  await expect(field).toHaveValue("Este texto no debe perderse.")
  await desk.getByRole("button", { name: "Guardar texto", exact: true }).click()
  await expect(desk.getByRole("alert")).toContainText("Tu texto se conserva")
  await desk
    .getByRole("button", { name: "Ver versión actual", exact: true })
    .click()
  await expect(
    desk.getByText(
      "La pieza ya no está por revisar. Puedes copiar tu texto antes de cerrar.",
      { exact: true },
    ),
  ).toBeVisible()
  await expect(field).toHaveValue("Este texto no debe perderse.")
  await expect(
    desk.getByRole("button", { name: "Guardar texto", exact: true }),
  ).toBeDisabled()
  expect(mutations).toHaveLength(1)
  expect(drafts[0]!.status).toBe("APPROVED")
})

test("open editors retain pending text when saving another piece refreshes an externally approved piece", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { drafts, mutations } = await fixtureRoutes(page)
  await page.goto("/es/portal/presence")
  await page.getByRole("button", { name: /^Contenido/ }).click()
  const first = page
    .locator(".presence__row")
    .filter({ has: page.locator('.social-preview[data-platform="linkedin"]') })
  const second = page
    .locator(".presence__row")
    .filter({ has: page.locator('.social-preview[data-platform="instagram"]') })
  await first.getByRole("button", { name: "Editar texto", exact: true }).click()
  await first.getByRole("textbox").fill("Texto nuevo de la primera pieza.")
  await second
    .getByRole("button", { name: "Editar texto", exact: true })
    .click()
  await second
    .getByRole("textbox")
    .fill("Este texto de la segunda pieza no debe perderse.")
  const externallyApproved = drafts.find(
    (draft) => draft.id === "draft-instagram",
  )!
  externallyApproved.status = "APPROVED"
  externallyApproved.updated_at = "2026-12-03T17:01:00.000Z"
  await first
    .getByRole("button", { name: "Guardar texto", exact: true })
    .click()
  await expect(
    first.locator(".presence-caption-editor").getByRole("status"),
  ).toContainText("Texto guardado")
  await expect(
    second.getByRole("textbox", {
      name: "Texto de la publicación",
      exact: true,
    }),
  ).toHaveValue("Este texto de la segunda pieza no debe perderse.")
  await expect(
    second.locator(".presence-caption-editor").getByRole("status"),
  ).toContainText("Tu texto sigue aquí para copiarlo")
  await expect(
    second.getByRole("button", { name: "Guardar texto", exact: true }),
  ).toBeDisabled()
  await expect(
    second.getByRole("button", { name: "Aprobar texto", exact: true }),
  ).toHaveCount(0)
  expect(mutations).toHaveLength(1)
  expect(mutations[0]!.path).toBe("drafts/draft-linkedin/revision")
  expect(externallyApproved.status).toBe("APPROVED")
  await second.getByRole("button", { name: "Cancelar", exact: true }).click()
  await expect(second).toHaveCount(0)
  expect(mutations).toHaveLength(1)
})

test("literal publication prefixes remain public copy after save and reopening the editor", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { drafts, mutations } = await fixtureRoutes(page)
  await page.goto("/es/portal/presence")
  await page.getByRole("button", { name: /^Contenido/ }).click()
  const publicCopy =
    "Guion: una historia que sí conecta.\n\nCaption: El cambio se nota.\nDescripción: no es una instrucción.\nCapítulos del Short: también es texto público.\nTítulo: un ejemplo literal.\nTexto de publicación: literal."
  for (const platform of ["linkedin", "youtube"]) {
    const card = page.locator(".presence__row").filter({
      has: page.locator(`.social-preview[data-platform="${platform}"]`),
    })
    await card
      .getByRole("button", { name: "Editar texto", exact: true })
      .click()
    await card.getByRole("textbox").fill(publicCopy)
    await card
      .getByRole("button", { name: "Guardar texto", exact: true })
      .click()
    await expect(
      card.locator(".presence-caption-editor").getByRole("status"),
    ).toContainText("Texto guardado")
    await card
      .getByRole("button", { name: "Ver texto completo", exact: true })
      .click()
    await expect(card.locator(".social-preview__copy-content")).toHaveText(
      publicCopy,
    )
    await card
      .getByRole("button", { name: "Editar texto", exact: true })
      .click()
    await expect(card.getByRole("textbox")).toHaveValue(publicCopy)
    await expect(
      card.getByRole("button", { name: "Guardar texto", exact: true }),
    ).toBeDisabled()
    await card.getByRole("button", { name: "Cancelar", exact: true }).click()
  }
  expect(mutations).toHaveLength(2)
  expect(drafts.find((draft) => draft.id === "draft-linkedin")!.body).toBe(
    `Texto de publicación:\n${publicCopy}`,
  )
  expect(drafts.find((draft) => draft.id === "draft-youtube")!.body).toBe(
    `Título: ¿Dónde se pierde tu información?\nGuion para video vertical.\nPlano 1: mostrar una hoja de cálculo sin datos reales.\n\nTexto de publicación:\n${publicCopy}`,
  )
  expect(
    mutations.every(
      (mutation) =>
        mutation.path.endsWith("/revision") && !("decision" in mutation.body),
    ),
  ).toBe(true)
})

test("whitespace-only edits cannot trigger a save or an unchanged retry loop", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { mutations } = await fixtureRoutes(page)
  await page.goto("/es/portal/presence")
  await page.getByRole("button", { name: /^Contenido/ }).click()
  for (const platform of ["linkedin", "youtube"]) {
    const card = page.locator(".presence__row").filter({
      has: page.locator(`.social-preview[data-platform="${platform}"]`),
    })
    await card
      .getByRole("button", { name: "Editar texto", exact: true })
      .click()
    const field = card.getByRole("textbox")
    const original = await field.inputValue()
    await field.fill(`\n ${original}\n`)
    await expect(
      card.getByRole("button", { name: "Guardar texto", exact: true }),
    ).toBeDisabled()
    expect(mutations).toHaveLength(0)
    await card.getByRole("button", { name: "Cancelar", exact: true }).click()
  }
  expect(mutations).toHaveLength(0)
})
