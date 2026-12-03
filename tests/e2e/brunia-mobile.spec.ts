import { test, expect } from "@playwright/test"
import { bruniaSnapshot } from "./fixtures/brunia-data"

test.beforeEach(({}, info) => {
  test.skip(
    info.config.metadata.bruniaMobileFixture !== true,
    "Uses an isolated synthetic session; never a live operations account",
  )
})

for (const viewport of [
  { width: 320, height: 568 },
  { width: 375, height: 667 },
  { width: 390, height: 664 },
  { width: 430, height: 740 },
  { width: 844, height: 390 },
]) {
  test(`Brunia tabs and long forms fit ${viewport.width}×${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    const mutations: string[] = []
    await page.route("**/api/brunia/v1/operations**", (route) => {
      if (route.request().method() !== "GET") {
        mutations.push(route.request().method())
        return route.abort()
      }
      return route.fulfill({
        json: route.request().url().includes("?")
          ? { events: [], nextCursor: null }
          : bruniaSnapshot,
      })
    })
    await page.goto("/es/portal/brunia")
    await expect(
      page.getByText("Usuarios registrados", { exact: true }),
    ).toBeVisible()
    for (const tab of [
      "Consumo de IA",
      "Usuarios",
      "Alertas y trazabilidad",
      "Panorama general",
    ]) {
      await page.getByRole("button", { name: tab, exact: true }).click()
      expect(
        await page
          .locator("main")
          .evaluate((el) => el.getBoundingClientRect().right),
      ).toBeLessThanOrEqual(viewport.width + 1)
      for (const input of await page.locator("input,textarea,select").all()) {
        expect(
          await input.evaluate((el) =>
            parseFloat(getComputedStyle(el).fontSize),
          ),
        ).toBeGreaterThanOrEqual(16)
      }
    }
    const opener = page.getByRole("button", {
      name: "Configurar protecciones",
      exact: true,
    })
    await opener.click()
    const dialog = page.getByRole("dialog")
    const close = dialog.getByRole("button", {
      name: "Cerrar configuración",
      exact: true,
    })
    await expect(close).toBeFocused()
    const geometry = await dialog.evaluate((el) => {
      const box = el.getBoundingClientRect()
      const close = el.querySelector<HTMLButtonElement>(".brunia-ops__close")!
      const rect = close.getBoundingClientRect()
      return {
        top: box.top,
        bottom: box.bottom,
        right: box.right,
        bodyScroll: el.querySelector(".brunia-ops__modal-body")!.scrollTop,
        closeIsOnTop:
          document
            .elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
            ?.closest("button") === close,
      }
    })
    expect(geometry.top).toBeGreaterThanOrEqual(0)
    expect(geometry.bottom).toBeLessThanOrEqual(viewport.height)
    expect(geometry.right).toBeLessThanOrEqual(viewport.width)
    expect(geometry.bodyScroll).toBe(0)
    expect(geometry.closeIsOnTop).toBe(true)
    await dialog.locator(".brunia-ops__modal-body").evaluate((el) => {
      el.scrollTop = el.scrollHeight
    })
    await expect(dialog.getByLabel("Motivo", { exact: true })).toBeInViewport()
    await expect(close).toBeInViewport()
    await expect(
      dialog.getByRole("button", { name: "Confirmar cambio", exact: true }),
    ).toBeInViewport()
    await page.screenshot({
      path: `/tmp/brunova-brunia-mobile-${viewport.width}.png`,
    })
    // The open sheet must also fit a reduced visual viewport (browser bars or keyboard).
    await page.setViewportSize({
      width: viewport.width,
      height: Math.min(viewport.height, 390),
    })
    await expect(close).toBeInViewport()
    await expect(
      dialog.getByRole("button", { name: "Cancelar", exact: true }),
    ).toBeInViewport()
    await close.click()
    await expect(dialog).toHaveCount(0)
    await expect(opener).toBeFocused()
    expect(mutations).toEqual([])
  })
}
