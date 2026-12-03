import { expect, test, type Locator, type Page } from "@playwright/test"
import { uxRoutes } from "./fixtures/presence-ux-routes"

test.beforeEach(({}, info) => {
  test.skip(
    info.config.metadata.presenceFixture !== true,
    "Requires isolated synthetic session",
  )
})

type FormCase = {
  name: string
  tab: RegExp
  entry: string
  path: string
  fields: Record<string, string | boolean>
  defaults: Record<string, string>
  expected: Record<string, unknown>
}
const cases: FormCase[] = [
  {
    name: "publication",
    tab: /^Contenido/,
    entry: "presence-add-draft",
    path: "drafts",
    defaults: {
      ideaId: "idea-linkedin",
      platform: "LINKEDIN",
      risk: "LOW",
      priority: "NORMAL",
    },
    fields: { body: "Una publicación manual clara para nuestro público." },
    expected: {
      ideaId: "idea-linkedin",
      platform: "LINKEDIN",
      risk: "LOW",
      priority: "NORMAL",
      body: "Texto de publicación:\nUna publicación manual clara para nuestro público.",
    },
  },
  {
    name: "image or video",
    tab: /^Archivos y fechas/,
    entry: "presence-add-asset",
    path: "assets",
    defaults: {
      draftId: "draft-linkedin",
      kind: "IMAGE",
      rightsBasis: "ORIGINAL",
    },
    fields: {
      assetUrl: "https://media.example.test/creative-image.png",
      rightsNote: "Material sintético propio para esta prueba.",
    },
    expected: {
      draftId: "draft-linkedin",
      kind: "IMAGE",
      rightsBasis: "ORIGINAL",
    },
  },
  {
    name: "proposed date",
    tab: /^Archivos y fechas/,
    entry: "presence-add-date",
    path: "calendar",
    defaults: { draftId: "draft-linkedin" },
    fields: {
      proposedFor: "2026-12-09T18:00",
      rationale: "Un momento adecuado para compartir esta idea.",
    },
    expected: {
      draftId: "draft-linkedin",
      rationale: "Un momento adecuado para compartir esta idea.",
    },
  },
  {
    name: "conversation",
    tab: /^Conversaciones/,
    entry: "presence-add-interaction",
    path: "interactions",
    defaults: { platform: "LINKEDIN" },
    fields: {
      externalUrl: "https://www.linkedin.com/feed/update/fixture",
      summary: "Una persona preguntó cómo ordenar su proceso.",
    },
    expected: { platform: "LINKEDIN", explicitInterest: false },
  },
  {
    name: "suggested reply",
    tab: /^Conversaciones/,
    entry: "presence-add-reply",
    path: "response_suggestions",
    defaults: {},
    fields: {
      body: "Gracias por contarnos. Podemos revisar ese primer paso.",
      rationale: "Aclara la duda y permite continuar la conversación.",
    },
    expected: {
      body: "Gracias por contarnos. Podemos revisar ese primer paso.",
    },
  },
  {
    name: "ad proposal",
    tab: /^Ideas de anuncios/,
    entry: "presence-add-ad",
    path: "ad_proposals",
    defaults: { draftId: "draft-published" },
    fields: {
      hypothesis: "Queremos comprobar si esta idea inicia más conversaciones.",
      audience: "Personas que coordinan operaciones",
      budget: "100",
    },
    expected: { draftId: "draft-published", budgetCents: 10000 },
  },
  {
    name: "account figures",
    tab: /^Resultados/,
    entry: "presence-add-baseline",
    path: "channel_snapshots",
    defaults: { platform: "LINKEDIN" },
    fields: {
      sourceUrl: "https://www.linkedin.com/company/brunova/",
      followers: "0",
      sourceNote: "El panel oficial muestra cero seguidores en esta prueba.",
    },
    expected: { platform: "LINKEDIN", followers: 0, publishedPosts: null },
  },
  {
    name: "post metrics",
    tab: /^Resultados/,
    entry: "presence-add-metrics",
    path: "metric_snapshots",
    defaults: { draftId: "draft-published" },
    fields: {
      sourceUrl: "https://www.facebook.com/brunova/posts/fixture",
      impressions: "0",
      views: "0",
      comments: "0",
      shares: "0",
      saves: "0",
      clicks: "0",
    },
    expected: {
      draftId: "draft-published",
      impressions: 0,
      views: 0,
      comments: 0,
      shares: 0,
      saves: 0,
      clicks: 0,
    },
  },
]
const navigation = (page: Page) =>
  page.getByRole("navigation", { name: "Secciones de Presence Engine" })
async function fillFields(form: Locator, fields: FormCase["fields"]) {
  for (const [name, value] of Object.entries(fields)) {
    const field = form.locator(`[name="${name}"]`)
    if (typeof value === "boolean") await field.setChecked(value)
    else if (await field.evaluate((element) => element.tagName === "SELECT"))
      await field.selectOption(value)
    else await field.fill(value)
  }
}
async function values(form: Locator) {
  return form.evaluate((element: HTMLFormElement) =>
    Object.fromEntries(new FormData(element).entries()),
  )
}

for (const scenario of cases) {
  test(`${scenario.name}: validation, cancel/Escape, retained draft, confirmed reset and safe retry`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const fixture = await uxRoutes(page, { failOnce: scenario.path })
    await page.goto("/es/portal/presence")
    await navigation(page).getByRole("button", { name: scenario.tab }).click()
    const entry = page.locator(`#${scenario.entry}`)
    const summary = entry.locator(":scope > summary")
    await summary.click()
    const form = entry.locator("form")
    for (const [name, value] of Object.entries(scenario.defaults))
      await expect(form.locator(`[name="${name}"]`)).toHaveValue(value)
    if (scenario.path === "ad_proposals")
      expect(fixture.reads).toContain("metric_snapshots")
    if (["assets", "calendar"].includes(scenario.path)) {
      const invalidParents = await form
        .locator('select[name="draftId"] option')
        .evaluateAll((options) =>
          options.map((option) => (option as HTMLOptionElement).value),
        )
      expect(invalidParents).not.toContain("draft-discarded")
      expect(invalidParents).not.toContain("draft-published")
    }
    if (scenario.path === "drafts") {
      await expect(
        form.locator('select[name="ideaId"] option[value="idea-inbox"]'),
      ).toHaveCount(0)
      await expect(
        form.locator('select[name="ideaId"] option[value="idea-archived"]'),
      ).toHaveCount(0)
    }
    expect(
      await form.evaluate((element: HTMLFormElement) =>
        element.checkValidity(),
      ),
    ).toBe(false)
    await form.locator('button[type="submit"], button:not([type])').click()
    expect(fixture.mutations).toHaveLength(0)
    await fillFields(form, scenario.fields)
    expect(
      await form.evaluate((element: HTMLFormElement) =>
        element.checkValidity(),
      ),
    ).toBe(true)
    const before = await values(form)
    await entry.getByRole("button", { name: "Cancelar", exact: true }).click()
    await expect(entry).not.toHaveAttribute("open")
    expect(fixture.mutations).toHaveLength(0)
    await summary.click()
    expect(await values(form)).toEqual(before)
    await form.locator("textarea,input").first().press("Escape")
    await expect(entry).not.toHaveAttribute("open")
    expect(fixture.mutations).toHaveLength(0)
    await summary.click()
    await navigation(page)
      .getByRole("button", { name: /^Inspiración/ })
      .click()
    await navigation(page).getByRole("button", { name: scenario.tab }).click()
    await expect(entry).toHaveAttribute("open")
    expect(await values(form)).toEqual(before)
    const submit = form.locator('button[type="submit"], button:not([type])')
    await submit.click()
    await expect(entry.getByRole("alert")).toContainText(
      "No pudimos confirmar el guardado",
    )
    await expect(entry.getByRole("alert")).not.toContainText("Failed to fetch")
    await expect(entry).toHaveAttribute("open")
    expect(await values(form)).toEqual(before)
    expect(fixture.mutations).toHaveLength(1)
    await submit.click()
    await expect(entry).not.toHaveAttribute("open")
    await expect(entry.getByRole("status")).toContainText(/guardad[oa]/i)
    expect(fixture.mutations).toHaveLength(2)
    expect(fixture.mutations[0]!.path).toBe(scenario.path)
    expect(fixture.mutations[0]!.body).toEqual(fixture.mutations[1]!.body)
    expect(fixture.mutations[1]!.body).toMatchObject(scenario.expected)
    expect(fixture.mutations[1]!.csrf).toBe("presence-ux-csrf-fixture")
    expect(fixture.mutations[1]!.body.commandId).toMatch(/^[a-f0-9-]{36}$/)
    if (["metric_snapshots", "channel_snapshots"].includes(scenario.path))
      expect(fixture.mutations[1]!.body.observedAt).toMatch(
        /^\d{4}-\d{2}-\d{2}T/,
      )
    if (scenario.path === "calendar") {
      const expectedTime = await page.evaluate(
        (value) => new Date(value).toISOString(),
        String(before.proposedFor),
      )
      expect(fixture.mutations[1]!.body.proposedFor).toBe(expectedTime)
    }
    await summary.click()
    const editedNames = Object.keys(scenario.fields)
    for (const name of editedNames) {
      const field = form.locator(`[name="${name}"]`)
      const tag = await field.evaluate((element) => element.tagName)
      if (tag !== "SELECT") await expect(field).toHaveValue("")
    }
  })
}

test("manual text fields match the API bounds and a pasted reply cannot exceed its limit", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const fixture = await uxRoutes(page)
  await page.goto("/es/portal/presence")
  const groups = [
    {
      tab: /^Archivos y fechas/,
      fields: [
        ["presence-add-asset", "rightsNote", 1000],
        ["presence-add-date", "rationale", 1000],
      ],
    },
    {
      tab: /^Conversaciones/,
      fields: [
        ["presence-add-interaction", "summary", 2000],
        ["presence-add-reply", "body", 3000],
        ["presence-add-reply", "rationale", 1000],
      ],
    },
    {
      tab: /^Ideas de anuncios/,
      fields: [
        ["presence-add-ad", "hypothesis", 1000],
        ["presence-add-ad", "audience", 500],
      ],
    },
    {
      tab: /^Resultados/,
      fields: [["presence-add-baseline", "sourceNote", 1000]],
    },
  ] as const
  for (const group of groups) {
    await navigation(page).getByRole("button", { name: group.tab }).click()
    for (const [id, name, maximum] of group.fields) {
      const entry = page.locator(`#${id}`)
      if ((await entry.getAttribute("open")) === null)
        await entry.locator(":scope > summary").click()
      await expect(entry.locator(`[name="${name}"]`)).toHaveAttribute(
        "maxlength",
        String(maximum),
      )
    }
  }

  await navigation(page)
    .getByRole("button", { name: /^Conversaciones/ })
    .click()
  const entry = page.locator("#presence-add-reply")
  if ((await entry.getAttribute("open")) === null)
    await entry.locator(":scope > summary").click()
  const form = entry.locator("form")
  const body = form.locator('[name="body"]')
  const oversized = "ñ".repeat(3001)
  // fill uses the browser's native text insertion, including maxlength enforcement.
  await body.fill(oversized)
  await expect(body).toHaveValue(oversized.slice(0, 3000))
  expect(fixture.mutations).toHaveLength(0)
  await form
    .locator('[name="rationale"]')
    .fill("Responde de forma clara a la pregunta recibida.")
  await form.locator('button[type="submit"], button:not([type])').click()
  await expect(entry).not.toHaveAttribute("open")
  expect(fixture.mutations).toHaveLength(1)
  expect(fixture.mutations[0]!.path).toBe("response_suggestions")
  expect(fixture.mutations[0]!.body.body).toBe(oversized.slice(0, 3000))
  expect(
    fixture.mutations.some((mutation) => mutation.body.body === oversized),
  ).toBe(false)
})
