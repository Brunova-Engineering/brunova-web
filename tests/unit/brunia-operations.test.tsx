import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { afterEach, describe, it, expect, vi } from "vitest"
import { BruniaPanel } from "@/components/brunia/panel"
const session = {
  authenticated: true as const,
  actor: {
    email: "operator@brunova.mx",
    capabilities: ["VIEW_BRUNIA", "MANAGE_BRUNIA"],
  },
  csrfToken: "test-csrf",
  expiresAt: "2026-12-31T00:00:00Z",
}
const snapshot = {
  registered: 2,
  appleConfigured: false,
  generatedAt: "2026-12-01T18:00:00Z",
  policy: {
    paused: false,
    version: 1,
    account_concurrency: 1,
    global_concurrency: 8,
    cooldown_first: 60,
    cooldown_second: 300,
    cooldown_third: 1800,
    day_micro: 10000000,
    month_micro: 100000000,
    account_day_micro: 2000000,
    account_month_micro: 10000000,
    per_minute: 20,
    text_month: 1000,
    speech_month: 1000,
    image_month: 10,
    credit_month: 1000,
    credit_day: 250,
  },
  usage: { day: 2500, month: 2500, inflight: 0, minute: 0 },
  accounts: [
    {
      id: "11111111-1111-4111-8111-111111111111",
      email: "test@invalid.test",
      entitlement: "trial",
      expires_at: "2026-12-31T00:00:00Z",
      cooldown_until: null,
      created_at: "2026-12-01T00:00:00Z",
      last_seen_at: null,
      last_sync_at: null,
      last_sync_status: null,
      app_version: "1.0 (64)",
      devices: 1,
      month_micro: 2500,
      requests_day: 1,
    },
  ],
  events: [],
  routes: [],
  requests: [],
}
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
describe("Brunia operations", () => {
  it("suspends Plus with a visible reason and restores only access, without claiming Apple cancellation", async () => {
    let suspended = false
    const fetch = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        suspended = JSON.parse(String(init.body)).action === "suspend"
        return new Response('{"ok":true}')
      }
      return new Response(
        JSON.stringify({
          ...snapshot,
          accounts: snapshot.accounts.map((a) => ({
            ...a,
            suspended_at: suspended ? "2026-12-01T00:00:00Z" : null,
            suspension_reason: suspended ? "Uso automatizado confirmado" : null,
          })),
        }),
      )
    })
    vi.stubGlobal("fetch", fetch)
    render(<BruniaPanel session={session} />)
    await screen.findByText("Usuarios registrados")
    fireEvent.click(screen.getByRole("button", { name: "Usuarios" }))
    fireEvent.click(
      screen.getByRole("button", { name: "Suspender acceso Plus" }),
    )
    const dialog = screen.getByRole("dialog")
    expect(within(dialog).getByText(/Esto no cancela/)).toBeVisible()
    fireEvent.change(within(dialog).getByRole("textbox"), {
      target: { value: "Uso automatizado confirmado" },
    })
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Confirmar cambio" }),
    )
    await screen.findByText("Gratis · Plus suspendido")
    expect(
      fetch.mock.calls.some(
        ([, init]) =>
          init?.method === "POST" &&
          JSON.parse(String(init.body)).action === "suspend",
      ),
    ).toBe(true)
    fireEvent.click(
      screen.getByRole("button", { name: "Revisar y restaurar acceso" }),
    )
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Revisión completada" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Confirmar cambio" }))
    await screen.findByRole("button", { name: "Suspender acceso Plus" })
  })
  it("shows actual metadata, filters accounts and keeps missing activity honest", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(snapshot))),
    )
    render(<BruniaPanel session={session} />)
    await screen.findByText("Usuarios registrados")
    fireEvent.click(screen.getByRole("button", { name: "Usuarios" }))
    expect(screen.getByText("test@invalid.test")).toBeVisible()
    expect(screen.getByText(/Sincronización:/)).toHaveTextContent(
      "Sin actividad registrada",
    )
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "missing" },
    })
    expect(screen.getByText("No hay cuentas que coincidan.")).toBeVisible()
    fireEvent.click(
      screen.getByRole("button", { name: "Alertas y trazabilidad" }),
    )
    expect(
      screen.getByText("Aún no hay solicitudes registradas."),
    ).toBeVisible()
  })
  it("requires an explicit reason, traps focus, cancels with Escape and stamps only CSRF in the browser", async () => {
    const fetch = vi.fn(
      async (_url: string, init?: RequestInit) =>
        new Response(
          JSON.stringify(init?.method === "POST" ? { ok: true } : snapshot),
        ),
    )
    vi.stubGlobal("fetch", fetch)
    render(<BruniaPanel session={session} />)
    await screen.findByText("Usuarios registrados")
    fireEvent.click(
      screen.getByRole("button", { name: "Pausar nuevas solicitudes de IA" }),
    )
    let dialog = screen.getByRole("dialog")
    expect(
      within(dialog).getByRole("button", { name: "Confirmar cambio" }),
    ).toBeDisabled()
    fireEvent.keyDown(document, { key: "Escape" })
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(fetch.mock.calls.length).toBe(1)
    fireEvent.click(
      screen.getByRole("button", { name: "Pausar nuevas solicitudes de IA" }),
    )
    dialog = screen.getByRole("dialog")
    fireEvent.change(within(dialog).getByRole("textbox"), {
      target: { value: "Prueba de operación autorizada" },
    })
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Confirmar cambio" }),
    )
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    const mutation = fetch.mock.calls.find(
      ([, init]) => init?.method === "POST",
    )?.[1]
    expect(mutation?.headers).toEqual({
      "content-type": "application/json",
      "x-csrf-token": "test-csrf",
    })
    expect(JSON.parse(String(mutation?.body))).toEqual({
      action: "pause",
      paused: true,
      reason: "Prueba de operación autorizada",
    })
  })
  it("reports a failed refresh without inventing live metrics", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 503 })),
    )
    render(<BruniaPanel session={session} />)
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Los controles del servidor siguen activos",
    )
    expect(screen.queryByText("Usuarios registrados")).toBeNull()
  })
})

it("loads filtered events only on demand and paginates on the server", async () => {
  const fetch = vi.fn(
    async (url: string) =>
      new Response(
        JSON.stringify(
          url.includes("?") ? { events: [], nextCursor: null } : snapshot,
        ),
      ),
  )
  vi.stubGlobal("fetch", fetch)
  render(<BruniaPanel session={session} />)
  await screen.findByText("Usuarios registrados")
  expect(fetch.mock.calls.some(([url]) => url.includes("view=events"))).toBe(
    false,
  )
  fireEvent.click(
    screen.getByRole("button", { name: "Alertas y trazabilidad" }),
  )
  await screen.findByText("No hay eventos para estos filtros.")
  fireEvent.change(screen.getByRole("combobox", { name: "Usuario" }), {
    target: { value: snapshot.accounts[0]!.id },
  })
  await waitFor(() =>
    expect(fetch.mock.calls.at(-1)?.[0]).toContain(
      "accountID=" + snapshot.accounts[0]!.id,
    ),
  )
  fireEvent.change(screen.getByRole("combobox", { name: "Periodo" }), {
    target: { value: "30" },
  })
  await waitFor(() => expect(fetch.mock.calls.at(-1)?.[0]).toContain("days=30"))
})
it("sends edited limits with the original policy version and an audit reason", async () => {
  const fetch = vi.fn(
    async (_url: string, init?: RequestInit) =>
      new Response(
        JSON.stringify(init?.method === "POST" ? { ok: true } : snapshot),
      ),
  )
  vi.stubGlobal("fetch", fetch)
  render(<BruniaPanel session={session} />)
  await screen.findByText("Usuarios registrados")
  fireEvent.click(
    screen.getByRole("button", { name: "Configurar protecciones" }),
  )
  const dialog = screen.getByRole("dialog")
  fireEvent.change(
    within(dialog).getByRole("spinbutton", {
      name: "Tope global diario · USD",
    }),
    { target: { value: "12" } },
  )
  fireEvent.change(
    within(dialog).getByRole("spinbutton", {
      name: "Primera espera · segundos",
    }),
    { target: { value: "45" } },
  )
  fireEvent.change(within(dialog).getByRole("textbox", { name: "Motivo" }), {
    target: { value: "Ajuste autorizado" },
  })
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Confirmar cambio" }),
  )
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  const mutation = fetch.mock.calls.find(
    ([, init]) => init?.method === "POST",
  )?.[1]
  expect(JSON.parse(String(mutation?.body))).toMatchObject({
    action: "policy",
    expectedVersion: 1,
    reason: "Ajuste autorizado",
    values: { day_micro: 12000000, cooldown_first: 45 },
  })
})

it("opens long settings at the close control without focusing a keyboard field and restores the opener", async () => {
  const fetch = vi.fn(async () => new Response(JSON.stringify(snapshot)))
  vi.stubGlobal("fetch", fetch)
  render(<BruniaPanel session={session} />)
  await screen.findByText("Usuarios registrados")
  const opener = screen.getByRole("button", { name: "Configurar protecciones" })
  opener.focus()
  fireEvent.click(opener)
  const dialog = screen.getByRole("dialog")
  expect(
    within(dialog).getByRole("button", { name: "Cerrar configuración" }),
  ).toHaveFocus()
  expect(
    within(dialog).getByRole("textbox", { name: "Motivo" }),
  ).not.toHaveFocus()
  expect(document.body.style.overflow).toBe("hidden")
  fireEvent.keyDown(document, { key: "Escape" })
  expect(screen.queryByRole("dialog")).toBeNull()
  expect(opener).toHaveFocus()
  expect(document.body.style.overflow).not.toBe("hidden")
  expect(fetch).toHaveBeenCalledTimes(1)
})
