import { expect, test, type Page } from "@playwright/test"
import { mkdir } from "node:fs/promises"
import { uxRoutes } from "./fixtures/presence-ux-routes"

test.beforeEach(({}, info) => {
  test.skip(
    info.config.metadata.presenceFixture !== true,
    "Requires isolated synthetic session",
  )
})
const nav = (page: Page, name: string | RegExp) =>
  page
    .getByRole("navigation", { name: "Secciones de Presence Engine" })
    .getByRole("button", { name })
const desk = (page: Page) =>
  page.getByRole("region", { name: "Tu siguiente revisión", exact: true })

async function screenshot(page: Page, name: string) {
  await mkdir("/tmp/presence-full-ux-qa", { recursive: true })
  await page.screenshot({
    path: `/tmp/presence-full-ux-qa/${name}.png`,
    fullPage: true,
  })
  await page.screenshot({
    path: `/tmp/presence-full-ux-qa/${name}-viewport.png`,
  })
}
async function documentFits(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true)
  const overflow = await page
    .locator(
      ".presence__row, .presence__panel, .social-preview, .presence-manual-entry",
    )
    .evaluateAll((els) =>
      els
        .filter((el) => {
          const box = el.getBoundingClientRect()
          return box.width && (box.left < -1 || box.right > innerWidth + 1)
        })
        .map((el) => ({
          name: el.className,
          right: el.getBoundingClientRect().right,
        })),
    )
  expect(overflow).toEqual([])
}

test("feedback cancels, destructive action confirms, and Undo restores the same piece", async ({
  page,
}) => {
  const fixture = await uxRoutes(page)
  await page.goto("/es/portal/presence")
  await expect(desk(page)).toBeVisible()
  await desk(page)
    .getByRole("button", { name: "Pedir cambios", exact: true })
    .click()
  const field = desk(page).getByRole("textbox", {
    name: "¿Qué te gustaría cambiar?",
    exact: true,
  })
  await field.fill("Quiero que el inicio sea más cercano")
  await expect(
    desk(page).getByRole("button", {
      name: "Descartar publicación",
      exact: true,
    }),
  ).toBeDisabled()
  await desk(page)
    .getByRole("button", { name: "Cancelar", exact: true })
    .click()
  await expect(field).toHaveCount(0)
  await desk(page)
    .getByRole("button", { name: "Pedir cambios", exact: true })
    .click()
  await field.press("Escape")
  await expect(field).toHaveCount(0)
  expect(fixture.mutations).toHaveLength(0)
  await desk(page)
    .getByRole("button", { name: "Descartar publicación", exact: true })
    .click()
  const confirmation = desk(page).getByRole("group", {
    name: "Confirmar descarte",
  })
  await expect(confirmation).toContainText("Menos hojas sueltas")
  await confirmation
    .getByRole("button", { name: "Cancelar", exact: true })
    .press("Escape")
  expect(fixture.mutations).toHaveLength(0)
  await desk(page)
    .getByRole("button", { name: "Descartar publicación", exact: true })
    .click()
  await confirmation
    .getByRole("button", { name: "Sí, descartar publicación", exact: true })
    .click()
  await expect(
    page.getByRole("button", { name: "Deshacer descarte", exact: true }),
  ).toBeVisible()
  expect(
    fixture.data.drafts!.find((d) => d.id === "draft-linkedin")!.status,
  ).toBe("DISCARDED")
  await page
    .getByRole("button", { name: "Deshacer descarte", exact: true })
    .click()
  await expect(
    page.getByRole("button", { name: "Deshacer descarte", exact: true }),
  ).toHaveCount(0)
  expect(
    fixture.data.drafts!.find((d) => d.id === "draft-linkedin")!.status,
  ).toBe("IN_REVIEW")
  expect(fixture.mutations.map((m) => m.path)).toEqual([
    "drafts/draft-linkedin/discard",
    "drafts/draft-linkedin/restore",
  ])
  expect(
    fixture.mutations.every((m) => m.csrf === "presence-ux-csrf-fixture"),
  ).toBe(true)
})

test("desktop controls stay with their own piece and stop at the piece boundary", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const fixture = await uxRoutes(page)
  fixture.data.drafts![0]!.body =
    "Una idea clara.\n\n" +
    "Un párrafo con una acción útil y contexto para decidir.\n\n".repeat(25)
  await page.goto("/es/portal/presence")
  const controls = desk(page).locator(".presence__creative-brief")
  await expect(controls).toHaveCSS("position", "sticky")
  const top = await desk(page).evaluate(
    (el) => el.getBoundingClientRect().top + scrollY,
  )
  await page.evaluate((y) => scrollTo(0, y + 400), top)
  const pinned = await controls.boundingBox()
  expect(pinned!.y).toBeGreaterThanOrEqual(155)
  expect(pinned!.y).toBeLessThan(210)
  await screenshot(page, "desktop-sticky-review")
  const controlBox = await controls.boundingBox()
  await page.mouse.move(controlBox!.x + 20, controlBox!.y + 40)
  const scrollBeforeControls = await page.evaluate(() => scrollY)
  await page.mouse.wheel(0, 240)
  await expect
    .poll(() => page.evaluate(() => scrollY))
    .toBeGreaterThan(scrollBeforeControls)
  const bottom = await desk(page).evaluate(
    (el) => el.getBoundingClientRect().bottom + scrollY,
  )
  await page.evaluate((y) => scrollTo(0, y - 100), bottom)
  const final = await controls.boundingBox()
  const piece = await desk(page).boundingBox()
  expect(final!.y + final!.height).toBeLessThanOrEqual(
    piece!.y + piece!.height + 1,
  )
})

test("desktop review layouts keep previews left and controls right in every reviewing section", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await uxRoutes(page)
  await page.goto("/es/portal/presence")
  await expect(desk(page)).toBeVisible()
  for (const tab of [/^Para revisar/, /^Contenido/, /^Archivos y fechas/]) {
    await nav(page, tab).click()
    const layouts = page.locator(
      ".presence__creative-layout, .presence__piece-layout",
    )
    await expect(layouts.first()).toBeVisible()
    for (const layout of await layouts.all()) {
      const shortcut = layout.locator(":scope > .presence__piece-shortcut")
      await expect(shortcut).toHaveCSS("display", "none")
      const material = await layout
        .locator(
          ":scope > .presence__piece-material, :scope > .presence__editable-preview",
        )
        .boundingBox()
      const controls = await layout
        .locator(
          ":scope > .presence__piece-controls, :scope > .presence__creative-brief",
        )
        .boundingBox()
      expect(material).not.toBeNull()
      expect(controls).not.toBeNull()
      expect(material!.x + material!.width).toBeLessThanOrEqual(controls!.x)
      expect(material!.width).toBeGreaterThan(controls!.width)
      // Sticky controls may already be pinned if a previous section was scrolled.
      const position = await layout
        .locator(":scope > aside")
        .evaluate((el) => getComputedStyle(el).position)
      expect(position).toBe("sticky")
    }
  }
  await screenshot(page, "desktop-correct-columns")
})

test("a quick manual idea needs no fabricated evidence, retains a draft across tabs and retries one command", async ({
  page,
}) => {
  const fixture = await uxRoutes(page, { failOnce: "ideas/intake" })
  await page.goto("/es/portal/presence")
  await nav(page, /^Inspiración/).click()
  const entry = page.locator("#presence-add-idea")
  await entry.locator(":scope > summary").click()
  await entry
    .getByRole("textbox", { name: "¿De qué quieres hablar?", exact: true })
    .fill("La idea de Nat primero")
  await entry
    .getByRole("textbox", { name: "Cuéntanos la idea", exact: true })
    .fill("Quiero explicar qué problema resolvemos con un ejemplo cotidiano.")
  await entry
    .getByRole("combobox", { name: "Prioridad", exact: true })
    .selectOption("HIGH")
  await nav(page, /^Contenido/).click()
  await nav(page, /^Inspiración/).click()
  await expect(
    entry.getByRole("textbox", {
      name: "¿De qué quieres hablar?",
      exact: true,
    }),
  ).toHaveValue("La idea de Nat primero")
  await entry
    .getByRole("button", { name: "Guardar para investigar", exact: true })
    .click()
  await expect(entry.getByRole("alert")).toBeVisible()
  await expect(
    entry.getByRole("textbox", {
      name: "¿De qué quieres hablar?",
      exact: true,
    }),
  ).toHaveValue("La idea de Nat primero")
  await entry
    .getByRole("button", { name: "Guardar para investigar", exact: true })
    .click()
  await expect(entry.getByRole("status")).toHaveText(
    "Idea guardada · por investigar",
  )
  expect(fixture.mutations).toHaveLength(2)
  expect(fixture.mutations[0]!.body.commandId).toBe(
    fixture.mutations[1]!.body.commandId,
  )
  expect(fixture.mutations[1]!.body).toMatchObject({
    title: "La idea de Nat primero",
    priority: "HIGH",
  })
  expect(fixture.mutations[1]!.body).not.toHaveProperty("projectEvidence")
  expect(fixture.mutations[1]!.body).not.toHaveProperty("sourceUrl")
  expect(
    fixture.data.ideas!.filter((i) => i.title === "La idea de Nat primero"),
  ).toHaveLength(1)
})

test("ideas can be discarded and later recovered from their own history", async ({
  page,
}) => {
  const fixture = await uxRoutes(page)
  await page.goto("/es/portal/presence")
  await nav(page, /^Inspiración/).click()
  const idea = page.locator(".presence__row").filter({
    has: page.getByRole("heading", {
      name: "Menos hojas sueltas, mejores decisiones",
      exact: true,
    }),
  })
  await idea
    .getByRole("button", { name: "Descartar idea", exact: true })
    .click()
  await idea
    .getByRole("button", { name: "Sí, descartar idea", exact: true })
    .click()
  await page.getByRole("button", { name: "Ocultar aviso", exact: true }).click()
  await page
    .getByRole("group", { name: "Estado de las ideas" })
    .getByRole("button", { name: "Descartadas", exact: true })
    .click()
  await idea
    .getByRole("button", { name: "Recuperar idea", exact: true })
    .click()
  await expect(idea).toHaveCount(0)
  expect(
    fixture.data.ideas!.find((i) => i.id === "idea-linkedin")!.status,
  ).toBe("BACKLOG")
  expect(fixture.mutations.map((m) => m.path)).toEqual([
    "ideas/idea-linkedin/archive",
    "ideas/idea-linkedin/restore",
  ])
})

test("manual priority changes the next eligible review and cannot include a paused channel", async ({
  page,
}) => {
  const fixture = await uxRoutes(page)
  await page.goto("/es/portal/presence")
  await nav(page, /^Contenido/).click()
  const row = page.locator(".presence__row").filter({
    has: page.getByRole("heading", {
      name: "Antes y después de ordenar un flujo",
      exact: true,
    }),
  })
  await row.getByRole("button", { name: "Priorizar", exact: true }).click()
  await nav(page, /^Para revisar/).click()
  await expect(desk(page)).toContainText("Primero por tu prioridad")
  await expect(
    desk(page).getByRole("heading", {
      name: "Antes y después de ordenar un flujo",
      exact: true,
    }),
  ).toBeVisible()
  expect(fixture.mutations[0]!.path).toBe("drafts/draft-instagram/priority")
  expect(
    fixture.data.drafts!.find((d) => d.id === "draft-paused")!.status,
  ).toBe("IN_REVIEW")
})

test("Ads reads observed metrics directly and does not depend on a previous Results visit", async ({
  page,
}) => {
  const fixture = await uxRoutes(page)
  await page.goto("/es/portal/presence")
  await nav(page, /^Ideas de anuncios/).click()
  await expect.poll(() => fixture.reads.includes("metric_snapshots")).toBe(true)
  await page.locator("#presence-add-ad > summary").click()
  await expect(
    page.locator(
      '#presence-add-ad select[name="draftId"] option[value="draft-published"]',
    ),
  ).toHaveCount(1)
  expect(fixture.mutations).toHaveLength(0)
})

test("view-only people can understand each section without mutation controls", async ({
  page,
}) => {
  await page.setExtraHTTPHeaders({
    cookie: "__Host-brunova_portal_session=presence-readonly-fixture",
  })
  const fixture = await uxRoutes(page)
  await page.goto("/es/portal/presence")
  for (const name of [
    /^Para revisar/,
    /^Inspiración/,
    /^Contenido/,
    /^Archivos y fechas/,
    /^Conversaciones/,
    /^Ideas de anuncios/,
    /^Resultados/,
  ]) {
    await nav(page, name).click()
    await expect(
      page.getByRole("button", {
        name: /^(Aprobar|Pedir cambios|Descartar|Recuperar|Priorizar|Editar texto)/,
      }),
    ).toHaveCount(0)
    await expect(page.locator(".presence-manual-entry")).toHaveCount(0)
    await expect(
      page.getByRole("button", { name: "Agregar mi idea", exact: true }),
    ).toHaveCount(0)
    await expect(
      page.getByRole("button", { name: "Preparar publicación", exact: true }),
    ).toHaveCount(0)
  }
  expect(fixture.mutations).toHaveLength(0)
})

for (const viewport of [
  { width: 320, height: 740 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 844, height: 390 },
  { width: 1440, height: 900 },
]) {
  test(`all sections contain long text and forms at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    await uxRoutes(page, { long: true })
    await page.goto("/es/portal/presence")
    for (const [index, name] of [
      /^Para revisar/,
      /^Inspiración/,
      /^Contenido/,
      /^Archivos y fechas/,
      /^Conversaciones/,
      /^Ideas de anuncios/,
      /^Resultados/,
    ].entries()) {
      await nav(page, name).click()
      await expect(page.locator(".presence__shell")).toBeVisible()
      for (const details of await page
        .locator(
          ".presence__row .presence__provenance, .presence__review-desk .presence__provenance",
        )
        .all()) {
        await details.locator("summary").click()
      }
      await documentFits(page)
      if (index === 1 || index === 2)
        await screenshot(page, `section-${index}-${viewport.width}`)
    }
    expect(
      await page
        .locator(".presence")
        .evaluate((el) => getComputedStyle(el).fontSize),
    ).toBe("16px")
  })
}

test("recovery can page through more than one hundred old ideas without dropping records", async ({
  page,
}) => {
  const fixture = await uxRoutes(page)
  for (let index = 0; index < 104; index++)
    fixture.data.ideas!.push({
      ...fixture.data.ideas![0]!,
      id: `old-idea-${index}`,
      title: `Idea histórica ${index}`,
      status: "ARCHIVED",
    })
  await page.goto("/es/portal/presence")
  await nav(page, /^Inspiración/).click()
  await page
    .getByRole("group", { name: "Estado de las ideas" })
    .getByRole("button", { name: "Descartadas", exact: true })
    .click()
  await expect(
    page.getByRole("button", { name: "Cargar más ideas", exact: true }),
  ).toBeVisible()
  await page
    .getByRole("button", { name: "Cargar más ideas", exact: true })
    .click()
  await page
    .getByRole("button", { name: "Cargar más ideas", exact: true })
    .click()
  await expect(
    page.getByRole("heading", { name: "Idea histórica 103", exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Recuperar idea", exact: true }),
  ).toHaveCount(105)
  expect(fixture.mutations).toHaveLength(0)
})

test("a stale restore reports the conflict without a write or automatic retry", async ({
  page,
}) => {
  const fixture = await uxRoutes(page, {
    conflictOnce: "drafts/draft-discarded/restore",
  })
  await page.goto("/es/portal/presence")
  await nav(page, /^Contenido/).click()
  await page
    .getByRole("group", { name: "Estado de las piezas" })
    .getByRole("button", { name: "Descartadas", exact: true })
    .click()
  await page
    .getByRole("button", { name: "Recuperar publicación", exact: true })
    .click()
  await expect(page.locator(".presence__error")).toContainText(/cambi|versión/i)
  expect(
    fixture.data.drafts!.find((item) => item.id === "draft-discarded")!.status,
  ).toBe("DISCARDED")
  expect(fixture.mutations).toHaveLength(1)
  await expect(
    page.getByRole("button", { name: "Recuperar publicación", exact: true }),
  ).toBeEnabled()
})

test("creative direction stays intact when its tab is left without saving", async ({
  page,
}) => {
  const fixture = await uxRoutes(page)
  await page.goto("/es/portal/presence")
  await page.getByText("Público y oferta", { exact: false }).first().click()
  await page
    .getByRole("textbox", { name: "¿A quién queremos llegar?", exact: true })
    .fill("El público que Nat acaba de definir")
  await nav(page, /^Inspiración/).click()
  await nav(page, /^Para revisar/).click()
  const field = page.getByRole("textbox", {
    name: "¿A quién queremos llegar?",
    exact: true,
  })
  if (!(await field.isVisible()))
    await page.getByText("Público y oferta", { exact: false }).first().click()
  await expect(field).toHaveValue("El público que Nat acaba de definir")
  expect(fixture.mutations).toHaveLength(0)
})

test("empty sections are honest and remain usable without console errors", async ({
  page,
}) => {
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  await uxRoutes(page, { empty: true })
  await page.goto("/es/portal/presence")
  for (const name of [
    /^Para revisar/,
    /^Inspiración/,
    /^Contenido/,
    /^Archivos y fechas/,
    /^Conversaciones/,
    /^Ideas de anuncios/,
    /^Resultados/,
  ]) {
    await nav(page, name).click()
    await expect(page.locator(".presence__shell")).toBeVisible()
    await expect(page.locator(".presence__row")).toHaveCount(0)
    await documentFits(page)
  }
  expect(errors).toEqual([])
})

test("loading and failed reads are distinct from an empty review queue and can retry", async ({
  page,
}) => {
  const fixture = await uxRoutes(page, {
    holdRead: "assets",
    failReadOnce: "assets",
  })
  await page.goto("/es/portal/presence")
  await expect(
    page.getByText("Cargando esta sección…", { exact: true }),
  ).toBeVisible()
  fixture.releaseRead()
  await expect(page.locator(".presence__error")).toBeVisible()
  await page.getByRole("button", { name: "Reintentar", exact: true }).click()
  await expect(desk(page)).toBeVisible()
  await expect(page.locator(".presence__error")).toHaveCount(0)
})

test("English dark mode and enlarged text keep the creative workspace usable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 720, height: 600 })
  await page.addInitScript(() => localStorage.setItem("brunova-theme", "dark"))
  await uxRoutes(page, { long: true })
  await page.goto("/portal/presence")
  await page.addStyleTag({ content: "html{font-size:200%!important}" })
  const englishNav = page.getByRole("navigation", {
    name: "Presence Engine sections",
  })
  for (const name of [
    /^Review desk/,
    /^Inspiration/,
    /^Content/,
    /^Assets and dates/,
    /^Conversations/,
    /^Ad ideas/,
    /^Results/,
  ]) {
    await englishNav.getByRole("button", { name }).click()
    await documentFits(page)
  }
  await screenshot(page, "english-dark-enlarged")
})

test("changing work order preserves proven ideas while changing the purpose requires new preparation", async ({
  page,
}) => {
  const fixture = await uxRoutes(page)
  const plan = fixture.dashboard.workPlan as {
    version: number
    order: string[]
    brief: { audience: string; offer: string; objective: string }
  }
  const idea = fixture.data.ideas![0]!
  Object.assign(idea, {
    audience: plan.brief.audience,
    offer: plan.brief.offer,
    objective: plan.brief.objective,
  })
  plan.version += 1
  plan.order = [...plan.order].reverse()
  await page.goto("/es/portal/presence")
  await expect(desk(page)).toBeVisible()
  await nav(page, /^Contenido/).click()
  const entry = page.locator("#presence-add-draft")
  await entry.locator(":scope > summary").click()
  const choice = entry.getByRole("combobox", { name: "Idea", exact: true })
  await expect(choice.locator('option[value="idea-linkedin"]')).toHaveCount(1)
  await expect(
    entry.getByRole("button", { name: "Enviar a revisión", exact: true }),
  ).toBeEnabled()
  plan.version += 1
  plan.brief.objective = "Un propósito nuevo que aún no respalda esta idea"
  await nav(page, /^Inspiración/).click()
  await nav(page, /^Contenido/).click()
  await entry.locator(":scope > summary").click()
  await expect(choice.locator('option[value="idea-linkedin"]')).toHaveCount(0)
  await expect(
    entry.getByRole("button", { name: "Enviar a revisión", exact: true }),
  ).toBeDisabled()
  expect(fixture.mutations).toHaveLength(0)
})
