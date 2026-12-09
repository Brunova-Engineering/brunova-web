import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import {
  WorkspaceHeader,
  workspaceContext,
} from "@/components/layout/workspace-header"

vi.mock("next/navigation", () => ({ usePathname: () => "/es/portal/presence" }))
vi.mock("next-themes", () => ({
  useTheme: () => ({ theme: "system", setTheme: vi.fn() }),
}))
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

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

it.each([
  ["/es/portal/presence", "/api/presence/v1/daily_schedule", "MANAGE_PRESENCE"],
  ["/es/portal/acquisition", "/api/acquisition/v1/routine/schedule", "MANAGE_CYCLE"],
] as const)("pauses the daily trigger from %s", async (path, endpoint, capability) => {
  const calls: Array<{ url: string; init?: RequestInit }> = []
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init })
    if (url.endsWith("/auth/session")) return { ok: true, json: async () => ({ csrfToken: "csrf", actor: { capabilities: [capability] } }) }
    return { ok: true, json: async () => ({ enabled: init?.method !== "POST", version: init?.method === "POST" ? 2 : 1 }) }
  }))
  render(<WorkspaceHeader locale="es" pathname={path} />)
  const control = await screen.findByRole("button", { name: "Ventana diaria: Activada" })
  fireEvent.click(control)
  await waitFor(() => expect(screen.getByRole("button", { name: "Ventana diaria: Pausada" })).toHaveAttribute("aria-pressed", "false"))
  const posted = calls.find(({ url, init }) => url === endpoint && init?.method === "POST")
  expect(posted?.init?.headers).toMatchObject({ "x-csrf-token": "csrf" })
  expect(JSON.parse(String(posted?.init?.body))).toMatchObject({ enabled: false, expectedVersion: 1 })
})
