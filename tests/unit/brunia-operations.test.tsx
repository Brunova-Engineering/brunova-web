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
    trial_days: 15,
    inactive_archive_days: 90,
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
  it("keeps observed costs separate from the editable Apple and usage projection", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...snapshot, aiRequestsMonth: 12, media: { activeReceipts: 1, receiptBytes: 1048576 } }))))
    render(<BruniaPanel session={session} />)
    await screen.findByText("Usuarios registrados")
    fireEvent.click(screen.getByRole("button", { name: "Costos y escala" }))
    expect(screen.getByText("Consultas de IA · mes")).toBeVisible()
    expect(screen.getByText("Comprobantes")).toBeVisible()
    expect(screen.getByText(/Proyección viva/)).toBeVisible()
    expect(screen.getByText("CARGO COMPROBADO · GOOGLE CLOUD · MXN")).toBeVisible()
    expect(screen.getByText("CARGO COMPROBADO · GOOGLE CLOUD · MXN").nextElementSibling).toHaveTextContent("MXN 18.94")
    expect(screen.getByText(/El consumo estimado de IA se muestra en USD/)).toHaveTextContent("1 USD = MXN 18.00")
    expect(screen.getByLabelText("Precio mensual, MXN")).toHaveValue(109)
    expect(screen.getByLabelText("Precio anual, MXN")).toHaveValue(1069)
    expect(screen.getByText("Ingreso después de Apple").nextElementSibling).toHaveTextContent("MXN 693.29")
    expect(screen.queryByText(/Falta precio mensual|Pendiente de precio/)).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "500 activos" }))
    expect(screen.getByText(/Para 500 activos/)).toBeVisible()
    fireEvent.change(screen.getByLabelText("Comisión de Apple"), { target: { value: "15" } })
    expect(screen.getByLabelText("Comisión de Apple")).toHaveValue("15")
  })
  it("shows the Apple signed plan, offer, renewal and verification in the account view", async () => {
    const account = {
      ...snapshot.accounts[0]!,
      entitlement: "apple",
      email: "apple@example.test",
      expires_at: "2027-12-13T11:32:55Z",
      apple_product_id: "mx.brunova.brunia.plus.annual",
      apple_next_product_id: "mx.brunova.brunia.plus.annual",
      apple_offer_discount_type: null,
      apple_subscription_status: 1,
      apple_verification_source: "subscription_status",
      apple_auto_renew: true,
      apple_renewal_at: "2027-12-13T11:32:55Z",
      apple_environment: "Sandbox",
      apple_checked_at: "2026-12-12T23:00:00Z",
    }
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...snapshot, accounts: [account] }))))
    render(<BruniaPanel session={session} />)
    await screen.findByText("Usuarios registrados")
    fireEvent.click(screen.getByRole("button", { name: "Usuarios" }))
    expect(screen.getByText("Apple · Anual")).toBeVisible()
    expect(screen.getByText(/Renueva el/)).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: /Ver cuenta/ }))
    const dialog = screen.getByRole("dialog")
    expect(within(dialog).getByText("Plan actual")).toBeVisible()
    expect(within(dialog).getByText("Período regular · sin prueba gratis en esta transacción")).toBeVisible()
    expect(within(dialog).getByText("Automática")).toBeVisible()
    expect(within(dialog).getByText(/Estado activo confirmado por Apple/)).toBeVisible()
  })
  it("filters accounts with the summary pills and combines them with search", async () => {
    const trial = snapshot.accounts[0]!
    const courtesy = { ...trial, id: "22222222-2222-4222-8222-222222222222", email: "ana@example.test", entitlement: "complimentary", expires_at: null }
    const free = { ...trial, id: "33333333-3333-4333-8333-333333333333", email: "mara@example.test", entitlement: "free", expires_at: null }
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...snapshot, accounts: [trial, courtesy, free] }))))
    render(<BruniaPanel session={session} />)
    await screen.findByText("Usuarios registrados")
    fireEvent.click(screen.getByRole("button", { name: "Usuarios" }))
    const rows = () => within(screen.getByRole("region", { name: "Usuarios de la aplicación" })).getAllByRole("row")
    expect(rows()).toHaveLength(4)
    fireEvent.click(screen.getByRole("button", { name: "1 En prueba" }))
    expect(screen.getByRole("button", { name: "1 En prueba" })).toHaveAttribute("aria-pressed", "true")
    expect(rows()).toHaveLength(2)
    expect(screen.queryByRole("button", { name: "1 Con cortesía" })).toBeNull()
    fireEvent.mouseEnter(document.querySelector(".brunia-ops__user-summary")!)
    expect(screen.getByRole("button", { name: "1 Con cortesía" })).toBeVisible()
    fireEvent.mouseLeave(document.querySelector(".brunia-ops__user-summary")!)
    expect(screen.queryByRole("button", { name: "1 Con cortesía" })).toBeNull()
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "ana" } })
    expect(rows()).toHaveLength(1)
    expect(screen.getByText(/No hay cuentas que coincidan/)).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Mostrar 2 filtros no seleccionados" }))
    fireEvent.click(screen.getByRole("button", { name: "1 Con cortesía" }))
    expect(rows()).toHaveLength(2)
    expect(screen.getByText("ana@example.test")).toBeVisible()
    expect(screen.getByRole("button", { name: "0 En prueba" })).toHaveAttribute("aria-pressed", "true")
    expect(screen.queryByLabelText("1 Todas")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Mostrar 1 filtros no seleccionados" }))
    fireEvent.click(screen.getByRole("button", { name: "0 Gratis" }))
    expect(screen.getByLabelText("1 Todas")).toBeVisible()
    expect(rows()).toHaveLength(2)
  })
  it("creates filters only for the access states present in the loaded list", async () => {
    const base = snapshot.accounts[0]!
    const items = [
      base,
      { ...base, id: "22222222-2222-4222-8222-222222222222", email: "apple@example.test", entitlement: "apple" },
      { ...base, id: "33333333-3333-4333-8333-333333333333", email: "ended@example.test", expires_at: "2026-01-01T00:00:00Z" },
      { ...base, id: "44444444-4444-4444-8444-444444444444", email: "suspended@example.test", suspended_at: "2026-12-10T00:00:00Z" },
    ]
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...snapshot, accounts: items }))))
    render(<BruniaPanel session={session} />)
    await screen.findByText("Usuarios registrados")
    fireEvent.click(screen.getByRole("button", { name: "Usuarios" }))
    expect(screen.getByRole("button", { name: "1 Apple" })).toBeVisible()
    expect(screen.getByRole("button", { name: "1 Prueba terminada" })).toBeVisible()
    expect(screen.getByRole("button", { name: "1 Plus suspendido" })).toBeVisible()
    expect(screen.queryByRole("button", { name: /Con cortesía/ })).toBeNull()
  })
  it("does not offer Plus suspension to a free account", async () => {
    const free = { ...snapshot.accounts[0]!, entitlement: "free", expires_at: null }
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...snapshot, accounts: [free] }))))
    render(<BruniaPanel session={session} />)
    await screen.findByText("Usuarios registrados")
    fireEvent.click(screen.getByRole("button", { name: "Usuarios" }))
    fireEvent.click(screen.getByRole("button", { name: /Ver cuenta/ }))
    expect(screen.getByRole("row", { name: /test@invalid.test/ })).toHaveAttribute("aria-selected", "false")
    const dialog = screen.getByRole("dialog")
    expect(within(dialog).getByRole("button", { name: "Activar Plus de cortesía" })).toBeVisible()
    expect(within(dialog).queryByRole("button", { name: "Suspender acceso Plus" })).toBeNull()
  })
  it("selects all matching users, clears the selection and hides inactive cooldowns", async () => {
    const another = { ...snapshot.accounts[0]!, id: "22222222-2222-4222-8222-222222222222", email: "other@invalid.test" }
    const outside = { ...snapshot.accounts[0]!, id: "33333333-3333-4333-8333-333333333333", email: "outside@example.test" }
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...snapshot, accounts: [...snapshot.accounts, another, outside] }))))
    render(<BruniaPanel session={session} />)
    await screen.findByText("Usuarios registrados")
    fireEvent.click(screen.getByRole("button", { name: "Usuarios" }))
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "invalid.test" } })
    fireEvent.click(screen.getByRole("button", { name: "Seleccionar todos" }))
    expect(screen.getByText("2 usuarios seleccionados")).toBeVisible()
    expect(screen.getByRole("row", { name: /test@invalid.test/ })).toHaveAttribute("aria-selected", "true")
    expect(screen.getByRole("row", { name: /other@invalid.test/ })).toHaveAttribute("aria-selected", "true")
    expect(screen.queryByText("Sin espera activa")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Deseleccionar todos" }))
    expect(screen.queryByText("0 usuarios seleccionados")).toBeNull()
    expect(screen.getByRole("row", { name: /test@invalid.test/ })).toHaveAttribute("aria-selected", "false")
  })
  it("resets IA usage only for checked users after reviewing the exact selection", async () => {
    const second = { ...snapshot.accounts[0]!, id: "22222222-2222-4222-8222-222222222222", email: "second@invalid.test" }
    const fetch = vi.fn(async (_url: string, init?: RequestInit) => new Response(JSON.stringify(init?.method === "POST" ? { ok: true } : { ...snapshot, accounts: [...snapshot.accounts, second] })))
    vi.stubGlobal("fetch", fetch)
    render(<BruniaPanel session={session} />)
    await screen.findByText("Usuarios registrados")
    fireEvent.click(screen.getByRole("button", { name: "Usuarios" }))
    fireEvent.click(screen.getByRole("row", { name: /test@invalid.test/ }))
    fireEvent.keyDown(screen.getByRole("row", { name: /second@invalid.test/ }), { key: "Enter" })
    fireEvent.click(screen.getByText("Gestionar selección"))
    const menu = document.querySelector<HTMLDetailsElement>(".brunia-ops__bulk-menu")!
    expect(menu.open).toBe(true)
    fireEvent.pointerDown(document.body)
    expect(menu.open).toBe(false)
    fireEvent.click(screen.getByText("Gestionar selección"))
    fireEvent.click(screen.getByRole("button", { name: /Restablecer uso de IA 2/ }))
    expect(menu.open).toBe(false)
    const dialog = screen.getByRole("dialog")
    expect(within(dialog).getByText("test@invalid.test")).toBeVisible()
    expect(within(dialog).getByText("second@invalid.test")).toBeVisible()
    expect(within(dialog).getByText(/gasto real, las solicitudes anteriores/)).toBeVisible()
    fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: "Reposición autorizada" } })
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar cambio" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    const body = JSON.parse(String(fetch.mock.calls.find(([, init]) => init?.method === "POST")?.[1]?.body))
    expect(body).toEqual({ action: "reset_usage", accountIDs: [snapshot.accounts[0]!.id, second.id], reason: "Reposición autorizada" })
    expect(screen.getByText(/Cupo de IA restablecido para 2 cuenta/)).toBeVisible()
  })
  it("offers only eligible accounts for a bulk courtesy and keeps the excluded account unchanged", async () => {
    const trial = snapshot.accounts[0]!
    const free = { ...trial, id: "22222222-2222-4222-8222-222222222222", email: "free@invalid.test", entitlement: "free", expires_at: null }
    const fetch = vi.fn(async (_url: string, init?: RequestInit) => new Response(JSON.stringify(init?.method === "POST" ? { ok: true } : { ...snapshot, accounts: [trial, free] })))
    vi.stubGlobal("fetch", fetch)
    render(<BruniaPanel session={session} />)
    await screen.findByText("Usuarios registrados")
    fireEvent.click(screen.getByRole("button", { name: "Usuarios" }))
    fireEvent.click(screen.getByRole("button", { name: "Seleccionar todos" }))
    fireEvent.click(screen.getByText("Gestionar selección"))
    fireEvent.click(screen.getByRole("button", { name: "Plus de cortesía 1" }))
    const dialog = screen.getByRole("dialog")
    expect(within(dialog).getByText("1 sin cambios porque no cumplen las condiciones de esta acción.")).toBeVisible()
    expect(within(dialog).getByText("free@invalid.test")).toBeVisible()
    expect(within(dialog).queryByText("test@invalid.test")).toBeNull()
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Motivo" }), { target: { value: "Cortesía aprobada" } })
    fireEvent.click(within(dialog).getByRole("button", { name: "Activar Plus" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    const posts = fetch.mock.calls.filter(([, init]) => init?.method === "POST")
    expect(posts).toHaveLength(1)
    expect(JSON.parse(String(posts[0]?.[1]?.body))).toMatchObject({ action: "grant_complimentary", accountID: free.id, reason: "Cortesía aprobada", expiresAt: null })
  })
  it("resets AI usage from the account detail and moves archived accounts back to active", async () => {
    const archived = { ...snapshot.accounts[0]!, id: "22222222-2222-4222-8222-222222222222", email: "old@invalid.test", visibility_mode: "archived", archive_source: "manual", last_activity_at: "2026-08-01T00:00:00Z" }
    const fetch = vi.fn(async (_url: string, init?: RequestInit) => new Response(JSON.stringify(init?.method === "POST" ? { ok: true } : { ...snapshot, archivedAccounts: [archived], archivedCount: 1 })))
    vi.stubGlobal("fetch", fetch)
    render(<BruniaPanel session={session} />)
    await screen.findByText("Usuarios registrados")
    fireEvent.click(screen.getByRole("button", { name: "Usuarios" }))
    fireEvent.click(screen.getByRole("button", { name: "Archivadas 1" }))
    expect(screen.getByRole("row", { name: /old@invalid.test/ })).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Ver cuenta de old@invalid.test" }))
    fireEvent.click(screen.getByRole("button", { name: "Restablecer uso de IA" }))
    let dialog = screen.getByRole("dialog")
    expect(within(dialog).getByText("old@invalid.test")).toBeVisible()
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Motivo" }), { target: { value: "Reposición autorizada" } })
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar cambio" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    fireEvent.click(screen.getByRole("button", { name: "Ver cuenta de old@invalid.test" }))
    fireEvent.click(screen.getByRole("button", { name: "Mover a activas" }))
    dialog = screen.getByRole("dialog")
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Motivo" }), { target: { value: "Reactivación manual" } })
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar cambio" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    const posts = fetch.mock.calls.filter(([, init]) => init?.method === "POST").map(([, init]) => JSON.parse(String(init?.body)))
    expect(posts[0]).toMatchObject({ action: "reset_usage", accountIDs: [archived.id] })
    expect(posts[1]).toMatchObject({ action: "show_account", accountID: archived.id })
  })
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
    fireEvent.click(screen.getByRole("button", { name: /Ver cuenta/ }))
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Suspender acceso Plus" }),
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
    fireEvent.click(screen.getByRole("button", { name: /Ver cuenta/ }))
    expect(
      fetch.mock.calls.some(
        ([, init]) =>
          init?.method === "POST" &&
          JSON.parse(String(init.body)).action === "suspend",
      ),
    ).toBe(true)
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Revisar y restaurar acceso" }),
    )
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Revisión completada" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Confirmar cambio" }))
    await waitFor(() => expect(screen.queryByText("Gratis · Plus suspendido")).toBeNull())
    fireEvent.click(screen.getByRole("button", { name: /Ver cuenta/ }))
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
    fireEvent.click(screen.getByRole("button", { name: /Ver cuenta/ }))
    expect(within(screen.getByRole("dialog")).getByText("test@invalid.test")).toBeVisible()
    expect(within(screen.getByRole("dialog")).getByText("Última sincronización").nextElementSibling).toHaveTextContent(
      "Sin actividad registrada",
    )
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "missing" },
    })
    expect(screen.getByText(/No hay cuentas que coincidan/)).toBeVisible()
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
  expect(within(dialog).getByText("Prueba gratuita de Apple: 14 días")).toBeVisible()
  expect(within(dialog).queryByRole("spinbutton", { name: "Duración de la prueba · días" })).toBeNull()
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
  expect(JSON.parse(String(mutation?.body)).values).not.toHaveProperty("trial_days")
})

it("grants courtesy with an explicit end date or no end date", async () => {
  const fetch = vi.fn(async (_url: string, init?: RequestInit) => new Response(JSON.stringify(init?.method === "POST" ? { ok: true } : snapshot)))
  vi.stubGlobal("fetch", fetch)
  render(<BruniaPanel session={session} />)
  await screen.findByText("Usuarios registrados")
  fireEvent.click(screen.getByRole("button", { name: "Usuarios" }))
  fireEvent.click(screen.getByRole("button", { name: /Ver cuenta/ }))
  fireEvent.click(screen.getByRole("button", { name: "Activar Plus de cortesía" }))
  const dialog = screen.getByRole("dialog")
  fireEvent.click(within(dialog).getByRole("radio", { name: /Elegir último día/ }))
  fireEvent.change(within(dialog).getByLabelText("Último día de acceso"), { target: { value: "2027-01-31" } })
  fireEvent.change(within(dialog).getByRole("textbox", { name: "Motivo" }), { target: { value: "Cortesía autorizada" } })
  fireEvent.click(within(dialog).getByRole("button", { name: "Activar Plus" }))
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  const body = JSON.parse(String(fetch.mock.calls.find(([, init]) => init?.method === "POST")?.[1]?.body))
  expect(body).toMatchObject({ action: "grant_complimentary", accountID: snapshot.accounts[0]!.id, reason: "Cortesía autorizada" })
  expect(new Date(body.expiresAt).getTime()).toBeGreaterThan(new Date("2027-01-31T00:00:00Z").getTime())
})

it("shows the current courtesy and requires a different duration before saving", async () => {
  const existing = { ...snapshot.accounts[0]!, entitlement: "complimentary", expires_at: null }
  const fetch = vi.fn(async (_url: string, init?: RequestInit) => new Response(JSON.stringify(init?.method === "POST" ? { ok: true } : { ...snapshot, accounts: [existing] })))
  vi.stubGlobal("fetch", fetch)
  render(<BruniaPanel session={session} />)
  await screen.findByText("Usuarios registrados")
  fireEvent.click(screen.getByRole("button", { name: "Usuarios" }))
  fireEvent.click(screen.getByRole("button", { name: /Ver cuenta/ }))
  fireEvent.click(screen.getByRole("button", { name: "Cambiar duración de cortesía" }))
  const dialog = screen.getByRole("dialog")
  expect(within(dialog).getByText("Acceso actual: sin fecha de fin")).toBeVisible()
  const save = within(dialog).getByRole("button", { name: "Guardar duración" })
  fireEvent.change(within(dialog).getByRole("textbox", { name: "Motivo" }), { target: { value: "Ajuste de vigencia" } })
  expect(save).toBeDisabled()
  fireEvent.click(within(dialog).getByRole("radio", { name: /Elegir último día/ }))
  fireEvent.change(within(dialog).getByLabelText("Último día de acceso"), { target: { value: "2027-01-31" } })
  expect(save).toBeEnabled()
  fireEvent.click(save)
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  const body = JSON.parse(String(fetch.mock.calls.find(([, init]) => init?.method === "POST")?.[1]?.body))
  expect(body).toMatchObject({ action: "grant_complimentary", accountID: existing.id, reason: "Ajuste de vigencia" })
  expect(body.expiresAt).not.toBeNull()
})

it("offers immediate courtesy termination in the duration dialog", async () => {
  const existing = { ...snapshot.accounts[0]!, entitlement: "complimentary", expires_at: null }
  const fetch = vi.fn(async (_url: string, init?: RequestInit) => new Response(JSON.stringify(init?.method === "POST" ? { ok: true } : { ...snapshot, accounts: [existing] })))
  vi.stubGlobal("fetch", fetch)
  render(<BruniaPanel session={session} />)
  await screen.findByText("Usuarios registrados")
  fireEvent.click(screen.getByRole("button", { name: "Usuarios" }))
  fireEvent.click(screen.getByRole("button", { name: /Ver cuenta/ }))
  fireEvent.click(screen.getByRole("button", { name: "Cambiar duración de cortesía" }))
  const dialog = screen.getByRole("dialog")
  fireEvent.click(within(dialog).getByRole("button", { name: /Terminar cortesía ahora/ }))
  expect(within(dialog).getByRole("heading", { name: "Terminar cortesía" })).toBeVisible()
  expect(within(dialog).getByText(/La cortesía terminará ahora/)).toBeVisible()
  fireEvent.change(within(dialog).getByRole("textbox", { name: "Motivo" }), { target: { value: "Terminación solicitada" } })
  fireEvent.click(within(dialog).getByRole("button", { name: "Terminar cortesía" }))
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  const body = JSON.parse(String(fetch.mock.calls.find(([, init]) => init?.method === "POST")?.[1]?.body))
  expect(body).toMatchObject({ action: "end_complimentary", accountID: existing.id, reason: "Terminación solicitada" })
  expect(body).not.toHaveProperty("expiresAt")
})

it("shows a dated plan history in the account detail", async () => {
  const account = { ...snapshot.accounts[0]!, email: "fubifo@example.test", entitlement: "free", expires_at: null }
  const fetch = vi.fn(async (url: string) => new Response(JSON.stringify(
    url.includes("view=plan_history") ? { events: [
      { id: 8, kind: "admin_complimentary_end", actor: "operator@brunova.mx", reason: "Cortesía concluida", created_at: "2026-12-15T09:00:00Z" },
      { id: 3, kind: "admin_complimentary_grant", actor: "operator@brunova.mx", reason: "Acceso de prueba", created_at: "2026-12-11T09:00:00Z" },
    ] } : { ...snapshot, accounts: [account] },
  )))
  vi.stubGlobal("fetch", fetch)
  render(<BruniaPanel session={session} />)
  await screen.findByText("Usuarios registrados")
  fireEvent.click(screen.getByRole("button", { name: "Usuarios" }))
  fireEvent.click(screen.getByRole("button", { name: /Ver cuenta/ }))
  const history = await screen.findByRole("region", { name: "Historial de planes" })
  expect(await within(history).findByText("Cortesía terminada")).toBeVisible()
  expect(within(history).getByText("Plus de cortesía otorgado")).toBeVisible()
  fireEvent.click(within(history).getAllByText("Ver motivo", { selector: "summary" })[0]!)
  expect(within(history).getByText("Cortesía concluida")).toBeVisible()
  expect(within(history).getAllByText("Por operator@brunova.mx")).toHaveLength(2)
})

it("treats a legacy paused courtesy as ended and requires a new grant", async () => {
  const existing = { ...snapshot.accounts[0]!, entitlement: "complimentary", expires_at: null, courtesy_paused_at: "2026-12-14T00:00:00Z" }
  const fetch = vi.fn(async (_url: string, init?: RequestInit) => new Response(JSON.stringify(init?.method === "POST" ? { ok: true } : { ...snapshot, accounts: [existing] })))
  vi.stubGlobal("fetch", fetch)
  render(<BruniaPanel session={session} />)
  await screen.findByText("Usuarios registrados")
  fireEvent.click(screen.getByRole("button", { name: "Usuarios" }))
  fireEvent.click(screen.getByRole("button", { name: /Ver cuenta/ }))
  expect(within(screen.getByRole("dialog")).getByText("Cortesía terminada")).toBeVisible()
  expect(screen.queryByRole("button", { name: "Revisar y restaurar acceso" })).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "Otorgar nueva cortesía" }))
  const dialog = screen.getByRole("dialog")
  fireEvent.change(within(dialog).getByRole("textbox", { name: "Motivo" }), { target: { value: "Retomar cortesía" } })
  fireEvent.click(within(dialog).getByRole("button", { name: "Otorgar nueva cortesía" }))
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  const body = JSON.parse(String(fetch.mock.calls.find(([, init]) => init?.method === "POST")?.[1]?.body))
  expect(body).toMatchObject({ action: "grant_complimentary", accountID: existing.id, expiresAt: null })
})

it("keeps a courtesy suspension separate from ending or changing its duration", async () => {
  const existing = { ...snapshot.accounts[0]!, entitlement: "complimentary", expires_at: null, suspended_at: "2026-12-14T00:00:00Z" }
  const fetch = vi.fn(async (_url: string, init?: RequestInit) => new Response(JSON.stringify(init?.method === "POST" ? { ok: true } : { ...snapshot, accounts: [existing] })))
  vi.stubGlobal("fetch", fetch)
  render(<BruniaPanel session={session} />)
  await screen.findByText("Usuarios registrados")
  fireEvent.click(screen.getByRole("button", { name: "Usuarios" }))
  fireEvent.click(screen.getByRole("button", { name: /Ver cuenta/ }))
  expect(screen.getByRole("button", { name: "Revisar y restaurar acceso" })).toBeVisible()
  expect(screen.getByRole("button", { name: "Terminar cortesía ahora" })).toBeVisible()
  expect(screen.getByRole("button", { name: "Cambiar duración de cortesía" })).toBeDisabled()
  fireEvent.click(screen.getByRole("button", { name: "Revisar y restaurar acceso" }))
  const dialog = screen.getByRole("dialog")
  expect(within(dialog).getByText(/Retirar suspensión de Plus/)).toBeVisible()
  expect(fetch.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false)
})

it("pages long plan history while keeping recent changes and account actions visible", async () => {
  const account = { ...snapshot.accounts[0]!, entitlement: "complimentary", expires_at: null }
  const recent = Array.from({ length: 25 }, (_, index) => ({
    id: 100 - index, kind: "admin_complimentary_grant", actor: "operator@brunova.mx",
    reason: `Motivo ${index}`, created_at: "2026-12-15T09:00:00Z",
  }))
  const fetch = vi.fn(async (url: string) => new Response(JSON.stringify(
    url.includes("before=76") ? { events: [{ ...recent[0], id: 75, reason: "Cambio antiguo" }], nextCursor: null }
      : url.includes("view=plan_history") ? { events: recent, nextCursor: 76 }
      : { ...snapshot, accounts: [account] },
  )))
  vi.stubGlobal("fetch", fetch)
  render(<BruniaPanel session={session} />)
  await screen.findByText("Usuarios registrados")
  fireEvent.click(screen.getByRole("button", { name: "Usuarios" }))
  fireEvent.click(screen.getByRole("button", { name: /Ver cuenta/ }))
  const history = await screen.findByRole("region", { name: "Historial de planes" })
  await within(history).findByText(/Último cambio:/)
  expect(within(history).getAllByRole("listitem")).toHaveLength(3)
  expect(screen.getByRole("button", { name: "Suspender acceso Plus" })).toBeVisible()
  fireEvent.click(within(history).getByRole("button", { name: "Ver historial completo" }))
  expect(within(history).getAllByRole("listitem")).toHaveLength(25)
  fireEvent.click(within(history).getByRole("button", { name: "Cargar 25 cambios anteriores" }))
  await waitFor(() => expect(within(history).getAllByRole("listitem")).toHaveLength(26))
  expect(fetch.mock.calls.some(([url]) => url.includes("before=76"))).toBe(true)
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
