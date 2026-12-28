import {
  fireEvent,
  render,
  screen,
  waitFor,
  cleanup,
} from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ChambaScoutPanel } from "@/components/chambascout/panel"
const fixture = () => ({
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
    phase: "IDLE",
    active: 0,
    queued: 0,
    browserConnected: true,
    paused: false,
    stopped: false,
    manual: null,
    nextRunAt: "2026-12-10T22:30:00Z",
  },
  overview: {
    accounts: 1,
    jobs: 100,
    confirmedApplications: 4,
    pendingQuestions: 2,
  },
  pipeline: { jobs: [{ status: "APPLIED", count: 4 }], work: [] },
  usage: {
    research: [{ status: "COMPLETED", count: 8 }],
    costUsd: null,
    accountingAvailable: false,
  },
  users: [
    {
      id: "synthetic",
      email: "synthetic@example.test",
      createdAt: "2026-12-01",
      completedAt: "2026-12-02",
    },
  ],
  runs: [],
  cycles: [],
  events: [],
})
const session = {
  authenticated: true as const,
  actor: {
    email: "operator@brunova.mx",
    capabilities: ["VIEW_CHAMBASCOUT", "MANAGE_CHAMBASCOUT"],
  },
  csrfToken: "synthetic-csrf",
  expiresAt: "2027-01-01T00:00:00Z",
}
class EventStream {
  static instance: EventStream
  handlers = new Map<string, () => void>()
  constructor() {
    EventStream.instance = this
  }
  addEventListener(name: string, handler: () => void) {
    this.handlers.set(name, handler)
  }
  close() {}
}
beforeEach(() => {
  vi.stubGlobal("EventSource", EventStream)
  document.body.innerHTML = '<div id="workspace-engine-controls"></div>'
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})
describe("ChambaScout product operations", () => {
  it("reuses the shared header and stays idle without an interval", async () => {
    const interval = vi.spyOn(globalThis, "setInterval")
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async (url) =>
          new Response(
            JSON.stringify(
              url === "/api/acquisition/v1/auth/session" ? session : fixture(),
            ),
          ),
      ),
    )
    render(<ChambaScoutPanel session={session} />)
    await screen.findByText("100")
    expect(
      screen.getByRole("heading", { name: "Operación de ChambaScout" }),
    ).toBeTruthy()
    expect(
      document.getElementById("workspace-engine-controls")?.textContent,
    ).toContain("En espera")
    expect(interval.mock.calls.some(([, delay]) => Number(delay) >= 1000)).toBe(
      false,
    )
    fireEvent.click(
      screen.getByRole("button", { name: "Consumo y trazabilidad" }),
    )
    expect(screen.getByText("Aún sin medición consolidada")).toBeTruthy()
  })
  it("uses the returned version for the next command and stamps no browser identity", async () => {
    let version = 1
    const writes: Record<string, unknown>[] = []
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url, init) => {
        if (init?.method === "POST") {
          const input = JSON.parse(init.body)
          writes.push(input)
          const next = fixture()
          next.policy.version = ++version
          next.policy.scheduleEnabled =
            input.action === "schedule" ? input.enabled : false
          return new Response(JSON.stringify({ snapshot: next }))
        }
        return new Response(
          JSON.stringify(
            _url === "/api/acquisition/v1/auth/session" ? session : fixture(),
          ),
        )
      }),
    )
    render(<ChambaScoutPanel session={session} />)
    await screen.findByText("100")
    fireEvent.click(screen.getByRole("button", { name: "Corridas y horarios" }))
    const toggles = screen.getAllByRole("switch", { name: "Cierre diario" })
    fireEvent.click(toggles[1]!)
    await screen.findByText("Cambio guardado.")
    fireEvent.click(
      screen.getAllByRole("button", {
        name: "Solicitar ejecución manual · 2 horas",
      })[1]!,
    )
    await waitFor(() => expect(writes.length).toBe(2))
    expect(writes[0]?.expectedVersion).toBe(1)
    expect(writes[1]?.expectedVersion).toBe(2)
    expect(writes[1]).not.toHaveProperty("actor")
  })
  it("keeps management controls disabled for a view-only operator", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async (url) =>
          new Response(
            JSON.stringify(
              url === "/api/acquisition/v1/auth/session" ? session : fixture(),
            ),
          ),
      ),
    )
    render(
      <ChambaScoutPanel
        session={{
          ...session,
          actor: { ...session.actor, capabilities: ["VIEW_CHAMBASCOUT"] },
        }}
      />,
    )
    await screen.findByText("100")
    fireEvent.click(screen.getByRole("button", { name: "Corridas y horarios" }))
    expect(
      (screen.getAllByRole("switch")[1] as HTMLButtonElement).disabled,
    ).toBe(true)
  })
  it("keeps a rejected command visible after a successful state refresh", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async (url, init) =>
          new Response(
            JSON.stringify(
              init?.method === "POST"
                ? { code: "CSRF_FAILED" }
                : url === "/api/acquisition/v1/auth/session"
                  ? session
                  : fixture(),
            ),
            { status: init?.method === "POST" ? 403 : 200 },
          ),
      ),
    )
    render(<ChambaScoutPanel session={session} />)
    await screen.findByText("100")
    fireEvent.click(screen.getByRole("button", { name: "Corridas y horarios" }))
    fireEvent.click(screen.getAllByRole("switch")[1]!)
    await screen.findByRole("alert")
    expect(screen.getByRole("alert").textContent).toContain(
      "No pudimos confirmar",
    )
    expect(screen.getByRole("alert").textContent).toContain(
      "No pudimos confirmar",
    )
  })
})
