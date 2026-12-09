import { expect, test } from "@playwright/test"

test("Portal path aligns with the logo for all three product labels", async ({ page }) => {
  await page.goto("/es/portal")
  for (const label of ["Presence", "Adquisición", "Brunia"]) {
    await page.locator(".workspace-header__path").evaluate((path, name) => {
      let product = path.querySelector(".workspace-header__product")
      if (!product) {
        const separator = document.createElement("span")
        separator.textContent = "/"
        path.append(separator)
        product = document.createElement("span")
        product.className = "workspace-header__product"
        path.append(product)
      }
      product.textContent = name
    }, label)
    await expect(page.locator(".workspace-header__product")).toHaveText(label)
    const logo = await page.locator(".workspace-header .brunova-logo").boundingBox()
    const route = await page.locator(".workspace-header__path").boundingBox()
    expect(logo).not.toBeNull()
    expect(route).not.toBeNull()
    expect(Math.abs((logo!.y + logo!.height / 2) - (route!.y + route!.height / 2))).toBeLessThan(4)
  }
})

// The page's server session stays unauthenticated. These markers reproduce the
// authenticated workspace CSS boundary without manufacturing an identity.

// The page's server session stays unauthenticated. These markers reproduce the
// authenticated workspace CSS boundary without manufacturing an identity.
test("all portal products keep Brunova navigation and preferences visible", async ({
  page,
}) => {
  for (const [path, marker, css] of [
    ["/portal", "portal-page", "app/core-routes.css"],
    ["/es/portal", "presence", "components/presence/presence.css"],
    ["/es/portal", "acq", "app/acquisition.css"],
    ["/es/portal", "brunia-ops", "components/brunia/panel.css"],
  ] as const) {
    await page.goto(path)
    await page.addStyleTag({ path: css })
    await page.locator("main.portal-page").evaluate((main, className) => {
      main.setAttribute("class", className)
      main.setAttribute("data-authenticated", "true")
    }, marker)
    await expect(page.locator(".site-header.workspace-header")).toBeVisible()
    await expect(
      page.locator(".workspace-header .brunova-logo"),
    ).toHaveAttribute("href", path.startsWith("/es") ? "/es" : "/")
    await expect(page.locator(".site-utilities--header")).toBeVisible()
    await expect(page.locator(".site-utilities--shell")).toBeHidden()
    await expect(page.locator(".site-footer")).toBeHidden()
    await page.evaluate(() => window.scrollTo(0, 400))
    expect((await page.locator(".site-header").boundingBox())?.y).toBe(0)
  }
})

test("portal appearance persists and language keeps the route context", async ({
  page,
}) => {
  await page.goto("/es/portal?view=review#draft")
  const preferences = page.locator(".site-utilities--header")
  await preferences
    .getByRole("button", { name: "Apariencia", exact: true })
    .click()
  await preferences.getByText("Oscuro", { exact: true }).click()
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark")
  await page.reload()
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark")
  await preferences
    .getByRole("button", { name: "Apariencia", exact: true })
    .click()
  await preferences.getByText("Claro", { exact: true }).click()
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light")
  await preferences.getByText("Sistema", { exact: true }).click()
  await page.emulateMedia({ colorScheme: "dark" })
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark")
  await preferences.getByRole("button", { name: "Idioma", exact: true }).click()
  await preferences.getByText("EN — English", { exact: true }).click()
  await expect(page).toHaveURL(/\/portal\?view=review#draft$/)
  await expect(page.locator("html")).toHaveAttribute("lang", "en")
  await expect(page.locator(".site-utilities--header")).toBeVisible()
})

test("mobile portal header and its preference panels fit the viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/es/portal")
  const header = page.locator(".workspace-header")
  await expect(header).toBeVisible()
  const box = await header.boundingBox()
  expect(box?.width).toBeLessThanOrEqual(390)
  await header.getByRole("button", { name: "Apariencia", exact: true }).click()
  const panel = header.getByRole("group", { name: "Apariencia" })
  await expect(panel).toBeVisible()
  const panelBox = await panel.boundingBox()
  expect(panelBox!.x).toBeGreaterThanOrEqual(0)
  expect(panelBox!.x + panelBox!.width).toBeLessThanOrEqual(390)
  await page.keyboard.press("Escape")
  await expect(panel).toBeHidden()
  await expect(
    header.getByRole("button", { name: "Apariencia", exact: true }),
  ).toBeFocused()
})
