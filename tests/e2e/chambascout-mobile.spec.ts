import { test, expect } from "@playwright/test"
const fixture = {
  schemaVersion: 1,
  generatedAt: "2026-12-10T02:00:00Z",
  policy: {
    version: 1,
    scheduleEnabled: true,
    hour: 16,
    minute: 30,
    timeZone: "America/Mexico_City",
  },
  activity: {
    phase: "WAITING_APPROVAL",
    active: 0,
    tasks: [],
    queued: 0,
    browserConnected: true,
    paused: false,
    stopped: false,
    manual: null,
    nextRunAt: "2026-12-10T22:30:00Z",
  },
  overview: {
    accounts: 1,
    jobs: 27332,
    confirmedApplications: 44,
    pendingQuestions: 2,
  },
  pipeline: {
    jobs: [
      { status: "APPLIED", count: 44 },
      { status: "REJECTED", count: 29 },
    ],
    work: [],
  },
  usage: {
    research: [{ status: "COMPLETED", count: 25 }],
    costUsd: null,
    accountingAvailable: false,
  },
  users: [
    {
      id: "fixture",
      email: "long-synthetic-account@example.invalid",
      createdAt: "2026-12-01",
      completedAt: "2026-12-02",
    },
  ],
  runs: [],
  cycles: [],
  events: [],
}
test.beforeEach(({}, info) => {
  test.skip(
    info.config.metadata.chambaMobileFixture !== true,
    "Uses isolated synthetic session only",
  )
})
for (const viewport of [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 1440, height: 1000 },
]) {
  test(`control center and header fit ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    const mutations: unknown[] = []
    await page.route("**/api/chambascout/v1/operations", async (route) => {
      if (route.request().method() === "POST") {
        const body = route.request().postDataJSON()
        mutations.push(body)
        fixture.policy.version++
        if (body.action === "schedule")
          fixture.policy.scheduleEnabled = body.enabled
        return route.fulfill({ json: { snapshot: fixture } })
      }
      return route.fulfill({ json: fixture })
    })
    await page.route("**/api/chambascout/v1/events", (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: ": synthetic\n\n",
      }),
    )
    await page.route("**/api/acquisition/v1/auth/session", (route) =>
      route.fulfill({
        json: {
          authenticated: true,
          actor: {
            email: "synthetic@example.invalid",
            capabilities: ["VIEW_CHAMBASCOUT", "MANAGE_CHAMBASCOUT"],
          },
          csrfToken: "brunia-mobile-fixture-csrf",
          expiresAt: "2099-01-01T00:00:00Z",
        },
      }),
    )
    await page.goto("/es/portal/chambascout")
    await expect(
      page.getByRole("heading", { name: "Operación de ChambaScout" }),
    ).toBeVisible()
    await expect(page.getByText("27,332", { exact: true })).toBeVisible()
    for (const tab of [
      "Corridas y horarios",
      "Usuarios",
      "Consumo y trazabilidad",
      "Panorama general",
    ]) {
      await page.getByRole("button", { name: tab, exact: true }).click()
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(viewport.width + 1)
    }
    const header = page.locator(".engine-header-control")
    const pathBox = await page
      .locator(".workspace-header__context")
      .boundingBox()
    const statusBox = await header.boundingBox()
    expect(pathBox).not.toBeNull()
    expect(statusBox).not.toBeNull()
    if (pathBox && statusBox && Math.abs(pathBox.y - statusBox.y) < 35)
      expect(pathBox.x + pathBox.width).toBeLessThanOrEqual(statusBox.x + 1)
    await header.locator("summary").click()
    const toggle = header.getByRole("switch", {
      name: "Cierre diario",
      exact: true,
    })
    for (const checked of [false, true]) {
      await toggle.click()
      await expect(toggle).toHaveAttribute("aria-checked", String(checked))
      const track = await toggle.boundingBox()
      const thumb = await toggle.locator("span").boundingBox()
      expect(track?.height).toBe(26)
      expect(track?.width).toBe(44)
      if (track && thumb) {
        expect(thumb.y).toBeGreaterThanOrEqual(track.y)
        expect(thumb.y + thumb.height).toBeLessThanOrEqual(
          track.y + track.height,
        )
        expect(thumb.x).toBeGreaterThanOrEqual(track.x)
        expect(thumb.x + thumb.width).toBeLessThanOrEqual(track.x + track.width)
      }
    }
    await expect(
      header.getByRole("button", {
        name: "Solicitar ejecución manual · 2 horas",
      }),
    ).toBeVisible()
    expect(
      await header
        .locator(".engine-header-control__panel")
        .evaluate((el) => el.getBoundingClientRect().right),
    ).toBeLessThanOrEqual(viewport.width + 1)
    await header
      .getByRole("button", { name: "Solicitar ejecución manual · 2 horas" })
      .click()
    await expect.poll(() => mutations.length).toBe(3)
    await page.keyboard.press("Escape")
    await expect(header).not.toHaveAttribute("open", "")
    await page.locator("h1").click()
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForFunction(() => window.scrollY === 0)
    await page.screenshot({
      path: `/tmp/chambascout-control-${viewport.width}.png`,
      fullPage: true,
    })
  })
}

for (const width of [320, 1440]) {
  for (const theme of ["light", "dark"]) {
    test(`recovery page centered at ${width} in ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.addInitScript(
        (theme) => localStorage.setItem("brunova-theme", theme),
        theme,
      )
      const response = await page.goto("/es/enlace-inexistente-validacion")
      expect(response?.status()).toBe(404)
      await expect(
        page.getByRole("heading", { name: "Página no encontrada." }),
      ).toBeVisible()
      const card = await page.locator(".system-state__card").boundingBox()
      expect(card).not.toBeNull()
      if (card)
        expect(Math.abs(card.x + card.width / 2 - width / 2)).toBeLessThan(10)
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width)
      await expect(page.locator("main .brunova-logo")).toHaveCount(0)
      await expect(
        page.getByRole("link", { name: "Ir al portal" }),
      ).toHaveAttribute("href", "/es/portal")
      await page.screenshot({
        path: `/tmp/brunova-recovery-${width}-${theme}.png`,
      })
    })
  }
}
test("Brunia short routes reach the portal and preserve the privacy document", async ({
  page,
}) => {
  for (const prefix of ["/es", ""]) {
    await page.goto(`${prefix}/brunia`)
    await expect(page).toHaveURL(new RegExp(`${prefix}/portal/brunia$`))
    await expect(
      page.getByText("Página no encontrada.", { exact: true }),
    ).toHaveCount(0)
  }
  const response = await page.goto("/es/brunia/privacidad")
  expect(response?.status()).toBe(200)
  await expect(
    page.getByRole("heading", { name: "Privacidad y uso de IA", exact: true }),
  ).toBeVisible()
})
