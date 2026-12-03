import { expect, test } from "@playwright/test"

// A short landscape viewport forces the menu to scroll. Its dismiss control must
// remain reachable without making a touch user find the top of the drawer again.
test("public mobile menu keeps Close reachable while scrolling in portrait and landscape", async ({
  page,
}) => {
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [844, 390],
  ]) {
    await page.setViewportSize({ width: width!, height: height! })
    await page.goto("/es")
    await page.getByRole("button", { name: "Menú", exact: true }).click()
    const dialog = page.getByRole("dialog")
    await expect(dialog).toBeVisible()
    await dialog.evaluate((element) => {
      element.scrollTop = element.scrollHeight
    })
    const close = dialog.getByRole("button", { name: "Cerrar", exact: true })
    const box = await close.boundingBox()
    expect(box!.y).toBeGreaterThanOrEqual(0)
    expect(box!.y + box!.height).toBeLessThanOrEqual(height!)
    expect(box!.height).toBeGreaterThanOrEqual(44)
    await close.click()
    await expect(dialog).not.toBeVisible()
    await expect(
      page.getByRole("button", { name: "Menú", exact: true }),
    ).toBeFocused()
  }
})

test("narrow home problem content and case links fit instead of being hidden by page overflow clipping", async ({
  page,
}) => {
  for (const path of ["/", "/es"]) {
    for (const width of [320, 375, 390, 430]) {
      await page.setViewportSize({ width, height: 844 })
      await page.goto(path)
      const geometry = await page
        .locator(".problem-shift")
        .evaluate((element) => {
          const bounds = element.getBoundingClientRect()
          return [...element.querySelectorAll("li,p,a")].map((child) => ({
            left: child.getBoundingClientRect().left,
            right: child.getBoundingClientRect().right,
            containerLeft: bounds.left,
            containerRight: bounds.right,
          }))
        })
      for (const box of geometry) {
        expect(box.left).toBeGreaterThanOrEqual(box.containerLeft - 1)
        expect(box.right).toBeLessThanOrEqual(box.containerRight + 1)
      }
      const caseLink = await page
        .locator(".selected-work__action")
        .boundingBox()
      expect(caseLink!.x).toBeGreaterThanOrEqual(0)
      expect(caseLink!.x + caseLink!.width).toBeLessThanOrEqual(width)
    }
  }
})

test("mobile process summaries wrap their title, price and preview inside the trigger", async ({
  page,
}) => {
  for (const path of ["/process", "/es/process"]) {
    for (const width of [320, 375, 390, 430]) {
      await page.setViewportSize({ width, height: 844 })
      await page.goto(path)
      const summaries = page.locator(".process-stage__summary")
      await expect(summaries).toHaveCount(4)
      for (const summary of await summaries.all()) {
        const geometry = await summary.evaluate((element) => ({
          width: element.clientWidth,
          contentWidth: element.scrollWidth,
          children: [
            ...element.querySelectorAll(
              "h2,.process-stage__terms,.process-stage__preview",
            ),
          ].map((child) => ({
            left: child.getBoundingClientRect().left,
            right: child.getBoundingClientRect().right,
          })),
          left: element.getBoundingClientRect().left,
          right: element.getBoundingClientRect().right,
        }))
        expect(geometry.contentWidth).toBeLessThanOrEqual(geometry.width + 1)
        for (const child of geometry.children) {
          expect(child.left).toBeGreaterThanOrEqual(geometry.left)
          expect(child.right).toBeLessThanOrEqual(geometry.right)
        }
      }
      await summaries.first().click()
      await expect(summaries.first()).toHaveAttribute("aria-expanded", "true")
      const detail = page.locator(".process-stage__reveal").first()
      await expect(detail).toBeVisible()
      expect(
        await detail.evaluate(
          (element) => element.scrollWidth - element.clientWidth,
        ),
      ).toBeLessThanOrEqual(1)
    }
  }
})
