import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import {
  WorkspaceHeader,
  workspaceContext,
} from "@/components/layout/workspace-header"

vi.mock("next/navigation", () => ({ usePathname: () => "/es/portal/presence" }))
vi.mock("next-themes", () => ({
  useTheme: () => ({ theme: "system", setTheme: vi.fn() }),
}))
afterEach(cleanup)

it.each([
  ["/es/portal/presence", "Presence", "Estudio creativo"],
  ["/portal/acquisition", "Acquisition", "Conversations and sales"],
  ["/es/portal/brunia", "Brunia", "Operación de la app"],
  ["/portal", "Portal", "Your workspace"],
])("resolves the product context for %s", (path, label, detail) => {
  expect(workspaceContext(path, path.startsWith("/es") ? "es" : "en")).toEqual({
    label,
    detail,
  })
})

it.each(["es", "en"] as const)(
  "%s workspace keeps branded return, portal access and both preferences",
  (locale) => {
    render(
      <WorkspaceHeader
        locale={locale}
        pathname={`/${locale === "es" ? "es/" : ""}portal/presence`}
      />,
    )
    expect(screen.getByRole("link", { name: "Brunova home" })).toHaveAttribute(
      "href",
      locale === "es" ? "/es" : "/",
    )
    expect(screen.getByRole("link", { name: "Portal" })).toHaveAttribute(
      "href",
      locale === "es" ? "/es/portal" : "/portal",
    )
    expect(
      screen.getByRole("button", {
        name: locale === "es" ? "Apariencia" : "Appearance",
      }),
    ).toBeVisible()
    expect(
      screen.getByRole("button", {
        name: locale === "es" ? "Idioma" : "Language",
      }),
    ).toBeVisible()
    expect(screen.getByText("Presence")).toHaveAttribute("aria-current", "page")
  },
)
