import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { EngineScheduleControl } from "@/components/layout/engine-schedule-control"
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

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
  render(<EngineScheduleControl engine={path.includes("presence") ? "presence" : "acquisition"} locale="es" />)
  const control = await screen.findByRole("switch", { name: "Ventana diaria" })
  expect(control).toHaveAttribute("aria-checked", "true")
  expect(screen.getByText("Se ejecutará en su horario")).toBeInTheDocument()
  fireEvent.click(control)
  await waitFor(() => expect(control).toHaveAttribute("aria-checked", "false"))
  expect(screen.getByText("No se ejecutará automáticamente")).toBeInTheDocument()
  const posted = calls.find(({ url, init }) => url === endpoint && init?.method === "POST")
  expect(posted?.init?.headers).toMatchObject({ "x-csrf-token": "csrf" })
  expect(JSON.parse(String(posted?.init?.body))).toMatchObject({ enabled: false, expectedVersion: 1 })
})
