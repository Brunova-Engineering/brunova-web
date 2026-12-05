import {
  render,
  screen,
  fireEvent,
  within,
  cleanup,
} from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { EngineHeaderControl } from "@/components/layout/engine-header-control"
import { ExecutiveSystemStatus } from "@/components/acquisition/executive-system-status"
import { acquisitionApi as api } from "@/lib/acquisition-api"
import type { DiscoveryTruth } from "@/lib/acquisition-management-truth"

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it("places the only execution action in the header and supports Escape/outside dismissal", () => {
  const run = vi.fn()
  render(
    <>
      <header>
        <div id="workspace-engine-controls" />
      </header>
      <main>
        <EngineHeaderControl label="Actividad del Engine" status="En espera">
          <button onClick={run}>Iniciar</button>
        </EngineHeaderControl>
      </main>
    </>,
  )
  const header = screen.getByRole("banner")
  const details = header.querySelector("details")!
  expect(screen.getByRole("main").querySelector("button")).toBeNull()
  fireEvent.click(within(header).getByText("En espera"))
  fireEvent.click(within(header).getByRole("button", { name: "Iniciar" }))
  expect(run).toHaveBeenCalledOnce()
  fireEvent.keyDown(document, { key: "Escape" })
  expect(details.open).toBe(false)
  expect(document.activeElement).toBe(details.querySelector("summary"))
  fireEvent.click(within(header).getByText("En espera"))
  fireEvent.pointerDown(screen.getByRole("main"))
  expect(details.open).toBe(false)
})

it("keeps Acquisition control available when its system-status body is not selected", async () => {
  vi.spyOn(api, "discovery").mockResolvedValue({
    routineOperatingSessions: [],
  } as unknown as DiscoveryTruth)
  vi.spyOn(api, "manualRoutineStartStatus").mockResolvedValue({
    status: "NONE",
  })
  render(
    <>
      <header>
        <div id="workspace-engine-controls" />
      </header>
      <ExecutiveSystemStatus
        showDetails={false}
        locale="es"
        health={null}
        csrf="fixture"
        canManage
        onAttention={() => {}}
      />
    </>,
  )
  const header = screen.getByRole("banner")
  fireEvent.click(await within(header).findByText("En espera"))
  expect(
    await within(header).findByRole("button", {
      name: "Solicitar ejecución manual · 2 horas",
    }),
  ).toBeEnabled()
  expect(
    screen.queryByText("La ventana, de un vistazo"),
  ).not.toBeInTheDocument()
})
