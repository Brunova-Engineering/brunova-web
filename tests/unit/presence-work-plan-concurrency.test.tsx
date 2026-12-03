import { useCallback, useState } from "react"
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import {
  PresenceWorkPlan,
  workSteps,
  type WorkPlan,
} from "@/components/presence/work-plan"
import { ManualEntriesProvider } from "@/components/presence/manual-entry"

const initial: WorkPlan = {
  version: 3,
  order: workSteps.map((step) => step.key),
  brief: {
    audience: "Responsables de operaciones",
    offer: "Diagnóstico de un flujo",
    objective: "Conversar sobre un caso",
    channels: ["LINKEDIN", "INSTAGRAM"],
    weeklyTarget: 2,
    requireVisual: false,
  },
  actor: null,
  updatedAt: "2026-12-03T19:00:00.000Z",
}
const latest: WorkPlan = {
  ...initial,
  version: 4,
  order: ["LEARN", "RESEARCH", "ADAPT", "REVIEW", "PUBLISH"],
  brief: {
    ...initial.brief!,
    offer: "Una oferta que actualizó otra persona",
    objective: "Un objetivo actualizado",
    channels: ["TIKTOK"],
    weeklyTarget: 5,
    requireVisual: true,
  },
}
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status })
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
function mount(plan: WorkPlan | null = initial, canManage = true) {
  const onSaved = vi.fn().mockResolvedValue(undefined)
  const onEditingChange = vi.fn()
  const props = {
    locale: "es" as const,
    csrf: "csrf-fixture",
    canManage,
    onSaved,
    onEditingChange,
  }
  const view = render(<PresenceWorkPlan {...props} plan={plan ?? undefined} />)
  return {
    ...view,
    onSaved,
    onEditingChange,
    updatePlan: (next: WorkPlan | undefined) =>
      view.rerender(<PresenceWorkPlan {...props} plan={next} />),
  }
}
const audience = () =>
  screen.getByRole("textbox", { name: "¿A quién queremos llegar?" })
const offer = () => screen.getByRole("textbox", { name: "¿Qué ofrecemos?" })
const save = () =>
  fireEvent.click(
    screen.getByRole("button", { name: "Guardar dirección creativa" }),
  )
const edit = (value = "Personas creativas con operaciones manuales") =>
  fireEvent.change(audience(), { target: { value } })
const combine = () =>
  fireEvent.click(
    screen.getByRole("button", { name: "Combinar mis cambios y continuar" }),
  )
const requestBody = (fetcher: ReturnType<typeof vi.fn>, index = 0) =>
  JSON.parse(fetcher.mock.calls[index]![1].body)

it("follows loaded plans while clean without requiring a version-based remount", () => {
  const view = mount(null)
  expect(screen.queryByRole("textbox")).toBeNull()
  expect(
    screen.getByRole("button", { name: "Subir Crear para cada red" }),
  ).toBeDisabled()
  view.updatePlan(initial)
  expect(audience()).toHaveValue(initial.brief!.audience)
  view.updatePlan(latest)
  expect(offer()).toHaveValue(latest.brief!.offer)
  expect(
    screen.getByRole("button", { name: "Guardar dirección creativa" }),
  ).toBeDisabled()
  expect(view.onEditingChange).toHaveBeenLastCalledWith(false)
})

it("preserves dirty fields and order through new props, then combines untouched remote fields explicitly", async () => {
  const fetcher = vi.fn().mockResolvedValue(json({ version: 5 }))
  vi.stubGlobal("fetch", fetcher)
  const view = mount()
  edit()
  fireEvent.click(
    screen.getByRole("button", { name: "Subir Crear para cada red" }),
  )
  view.updatePlan(latest)
  expect(audience()).toHaveValue("Personas creativas con operaciones manuales")
  expect(offer()).toHaveValue(initial.brief!.offer)
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Una oferta que actualizó otra persona",
  )
  expect(
    screen.getByRole("button", { name: "Guardar dirección creativa" }),
  ).toBeDisabled()
  expect(fetcher).not.toHaveBeenCalled()
  expect(view.onEditingChange).toHaveBeenLastCalledWith(true)
  combine()
  expect(offer()).toHaveValue(latest.brief!.offer)
  save()
  await waitFor(() => expect(view.onSaved).toHaveBeenCalledOnce())
  expect(requestBody(fetcher)).toMatchObject({
    expectedVersion: 4,
    order: ["ADAPT", "RESEARCH", "REVIEW", "PUBLISH", "LEARN"],
    brief: {
      ...latest.brief,
      audience: "Personas creativas con operaciones manuales",
    },
  })
  await waitFor(() =>
    expect(view.onEditingChange).toHaveBeenLastCalledWith(false),
  )
})

it("retains the newer remote order when only a brief field was changed locally", async () => {
  const fetcher = vi.fn().mockResolvedValue(json({ version: 5 }))
  vi.stubGlobal("fetch", fetcher)
  const view = mount()
  edit("Público local")
  view.updatePlan(latest)
  combine()
  save()
  await waitFor(() => expect(view.onSaved).toHaveBeenCalledOnce())
  expect(requestBody(fetcher)).toMatchObject({
    expectedVersion: 4,
    order: latest.order,
  })
})

it("loads a CAS conflict without submitting again and preserves local text until explicit comparison", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(json({ code: "WORK_PLAN_VERSION_CONFLICT" }, 400))
    .mockResolvedValueOnce(json(latest))
    .mockResolvedValueOnce(json({ version: 5 }))
  vi.stubGlobal("fetch", fetcher)
  const view = mount()
  edit("Público conservado")
  save()
  await screen.findByText("Versión guardada 4")
  expect(audience()).toHaveValue("Público conservado")
  expect(fetcher).toHaveBeenCalledTimes(2)
  expect(fetcher.mock.calls[1]).toEqual([
    "/api/presence/v1/work_plan",
    { cache: "no-store" },
  ])
  expect(view.onSaved).not.toHaveBeenCalled()
  const oldCommand = requestBody(fetcher).commandId
  combine()
  save()
  await waitFor(() => expect(view.onSaved).toHaveBeenCalledOnce())
  expect(requestBody(fetcher, 2)).toMatchObject({ expectedVersion: 4 })
  expect(requestBody(fetcher, 2).commandId).not.toBe(oldCommand)
})

it("keeps the edit when conflict refresh fails and only the read is retried", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(json({ code: "WORK_PLAN_VERSION_CONFLICT" }, 409))
    .mockRejectedValueOnce(Error("transport diagnostic must stay private"))
    .mockResolvedValueOnce(json(latest))
  vi.stubGlobal("fetch", fetcher)
  mount()
  edit("Texto todavía aquí")
  save()
  await screen.findByText(/No pudimos consultar la versión guardada/)
  expect(audience()).toHaveValue("Texto todavía aquí")
  expect(screen.queryByText(/transport diagnostic/)).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "Ver versión guardada" }))
  await screen.findByText("Versión guardada 4")
  expect(
    fetcher.mock.calls.filter((call) => call[1]?.method === "POST"),
  ).toHaveLength(1)
})

it("reuses the command after an uncertain save and gives a local, localized outcome", async () => {
  const fetcher = vi
    .fn()
    .mockRejectedValueOnce(Error("ETIMEDOUT private details"))
    .mockResolvedValueOnce(json({ version: 4 }))
  vi.stubGlobal("fetch", fetcher)
  const view = mount()
  edit()
  save()
  await screen.findByText(/No pudimos confirmar el guardado/)
  expect(screen.queryByText(/ETIMEDOUT/)).toBeNull()
  expect(audience()).toHaveValue("Personas creativas con operaciones manuales")
  save()
  await waitFor(() => expect(view.onSaved).toHaveBeenCalledOnce())
  expect(requestBody(fetcher, 1)).toEqual(requestBody(fetcher))
  expect(fetcher.mock.calls[1]![1].headers).toMatchObject({
    "x-csrf-token": "csrf-fixture",
  })
  expect(screen.getByRole("status")).toHaveTextContent(
    "Dirección creativa guardada para la siguiente sesión.",
  )
  expect(screen.queryByRole("alert")).toBeNull()
})

it("uses a fresh command when the user changes the failed payload", async () => {
  const fetcher = vi.fn().mockRejectedValue(Error("offline"))
  vi.stubGlobal("fetch", fetcher)
  mount()
  edit("Primera versión")
  save()
  await screen.findByText(/No pudimos confirmar el guardado/)
  edit("Segunda versión")
  save()
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2))
  expect(requestBody(fetcher, 1).commandId).not.toBe(
    requestBody(fetcher).commandId,
  )
})

it("prevents duplicate submissions and freezes every editing control while saving", async () => {
  let resolve!: (value: Response) => void
  const fetcher = vi.fn().mockReturnValue(
    new Promise<Response>((done) => {
      resolve = done
    }),
  )
  vi.stubGlobal("fetch", fetcher)
  const view = mount()
  edit()
  const control = screen.getByRole("button", {
    name: "Guardar dirección creativa",
  })
  fireEvent.click(control)
  fireEvent.click(control)
  expect(fetcher).toHaveBeenCalledOnce()
  expect(audience()).toBeDisabled()
  expect(
    screen.getByRole("button", { name: "Subir Crear para cada red" }),
  ).toBeDisabled()
  expect(
    screen.getByRole("button", { name: "Cancelar cambios" }),
  ).toBeDisabled()
  resolve(json({ version: 4 }))
  await waitFor(() => expect(view.onSaved).toHaveBeenCalledOnce())
})

it("cancels to the newest saved plan with no mutation, including Escape", () => {
  const fetcher = vi.fn()
  vi.stubGlobal("fetch", fetcher)
  const view = mount()
  edit()
  view.updatePlan(latest)
  fireEvent.click(
    screen.getByRole("button", { name: "Usar la versión guardada" }),
  )
  expect(audience()).toHaveValue(latest.brief!.audience)
  expect(offer()).toHaveValue(latest.brief!.offer)
  expect(screen.queryByRole("alert")).toBeNull()
  edit("Cancelar con teclado")
  fireEvent.keyDown(audience(), { key: "Escape" })
  expect(audience()).toHaveValue(latest.brief!.audience)
  expect(screen.queryByRole("button", { name: "Cancelar cambios" })).toBeNull()
  expect(view.onEditingChange).toHaveBeenLastCalledWith(false)
  expect(fetcher).not.toHaveBeenCalled()
  expect(
    screen.getByRole("heading", { name: "Público y oferta" }),
  ).toHaveFocus()
})

it("reports malformed confirmation and validation separately from conflict without losing fields", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(json({ code: "INVALID_EDITORIAL_BRIEF" }, 400))
    .mockResolvedValueOnce(json({ unexpected: true }))
  vi.stubGlobal("fetch", fetcher)
  mount()
  edit("Público revisable")
  save()
  await screen.findByText(/Revisa el público, la oferta/)
  expect(screen.queryByText(/cambió en otra ventana/)).toBeNull()
  expect(screen.queryByText(/INVALID_EDITORIAL_BRIEF/)).toBeNull()
  save()
  await screen.findByText(/No pudimos confirmar el guardado/)
  expect(audience()).toHaveValue("Público revisable")
})

it("keeps a confirmed save confirmed when refreshing the parent fails", async () => {
  const fetcher = vi.fn().mockResolvedValue(json({ version: 4 }))
  vi.stubGlobal("fetch", fetcher)
  const view = mount()
  view.onSaved.mockRejectedValueOnce(Error("refresh unavailable"))
  edit("   Un público sin bordes vacíos   ")
  save()
  await screen.findByText(/La dirección creativa sí se guardó/)
  expect(screen.getByRole("status")).toHaveTextContent(
    "Dirección creativa guardada",
  )
  expect(audience()).toHaveValue("Un público sin bordes vacíos")
  expect(
    screen.getByRole("button", { name: "Guardar dirección creativa" }),
  ).toBeDisabled()
  expect(fetcher).toHaveBeenCalledOnce()
})

it("stays read-only and never sends edits after permission is removed", () => {
  const fetcher = vi.fn()
  vi.stubGlobal("fetch", fetcher)
  mount(initial, false)
  expect(audience()).toBeDisabled()
  expect(
    screen.queryByRole("button", { name: "Guardar dirección creativa" }),
  ).toBeNull()
  fireEvent.change(audience(), { target: { value: "No debe cambiar" } })
  expect(audience()).toHaveValue(initial.brief!.audience)
  expect(fetcher).not.toHaveBeenCalled()
})

function TabFixture({
  onSaved = vi.fn().mockResolvedValue(undefined),
}: {
  onSaved?: () => Promise<void>
}) {
  const [show, setShow] = useState(true)
  const [editing, setEditing] = useState(false)
  const onEditingChange = useCallback((open: boolean) => setEditing(open), [])
  return (
    <ManualEntriesProvider>
      <output>
        {editing ? "Plan abierto con cambios" : "Plan sin cambios abiertos"}
      </output>
      <button onClick={() => setShow(!show)}>Cambiar sección</button>
      {show && (
        <PresenceWorkPlan
          locale="es"
          plan={initial}
          canManage
          csrf="fixture"
          onSaved={onSaved}
          onEditingChange={onEditingChange}
        />
      )}
    </ManualEntriesProvider>
  )
}
const toggleTab = () =>
  fireEvent.click(screen.getByRole("button", { name: "Cambiar sección" }))

it("retains the original base and local fields and priority order across tab unmounts", async () => {
  const fetcher = vi.fn().mockResolvedValue(json({ version: 4 }))
  vi.stubGlobal("fetch", fetcher)
  render(<TabFixture />)
  edit("Público que aún estoy preparando")
  fireEvent.click(
    screen.getByRole("button", { name: "Subir Crear para cada red" }),
  )
  toggleTab()
  toggleTab()
  expect(audience()).toHaveValue("Público que aún estoy preparando")
  expect(screen.getByRole("status")).toHaveTextContent(
    "Plan abierto con cambios",
  )
  save()
  await waitFor(() => expect(fetcher).toHaveBeenCalledOnce())
  expect(requestBody(fetcher)).toMatchObject({
    expectedVersion: 3,
    order: ["ADAPT", "RESEARCH", "REVIEW", "PUBLISH", "LEARN"],
    brief: { audience: "Público que aún estoy preparando" },
  })
})

it("retains an uncertain command and its CAS version across tab unmounts", async () => {
  const fetcher = vi.fn().mockRejectedValue(Error("uncertain network outcome"))
  vi.stubGlobal("fetch", fetcher)
  render(<TabFixture />)
  edit("Ajustes sin confirmar")
  save()
  await screen.findByText(/No pudimos confirmar el guardado/)
  const original = requestBody(fetcher)
  toggleTab()
  toggleTab()
  expect(audience()).toHaveValue("Ajustes sin confirmar")
  save()
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2))
  expect(requestBody(fetcher, 1)).toEqual(original)
})

it("a late plan receipt cannot clear newer edits or close a remounted editor", async () => {
  let done!: (value: Response) => void
  const fetcher = vi.fn().mockReturnValue(
    new Promise<Response>((resolve) => {
      done = resolve
    }),
  )
  vi.stubGlobal("fetch", fetcher)
  const onSaved = vi.fn().mockResolvedValue(undefined)
  render(<TabFixture onSaved={onSaved} />)
  edit("Plan A enviado")
  save()
  await waitFor(() => expect(fetcher).toHaveBeenCalledOnce())
  toggleTab()
  toggleTab()
  edit("Plan B que todavía no guardo")
  await act(async () => done(json({ version: 4 })))
  expect(onSaved).toHaveBeenCalledOnce()
  expect(audience()).toHaveValue("Plan B que todavía no guardo")
  expect(screen.getByRole("status")).toHaveTextContent(
    "Plan abierto con cambios",
  )
  toggleTab()
  toggleTab()
  expect(audience()).toHaveValue("Plan B que todavía no guardo")
})

it("cancel clears only this page's cached plan and never submits it later", () => {
  const fetcher = vi.fn()
  vi.stubGlobal("fetch", fetcher)
  render(<TabFixture />)
  edit("Ajustes que voy a cancelar")
  toggleTab()
  toggleTab()
  fireEvent.click(screen.getByRole("button", { name: "Cancelar cambios" }))
  toggleTab()
  toggleTab()
  expect(audience()).toHaveValue(initial.brief!.audience)
  expect(screen.queryByRole("button", { name: "Cancelar cambios" })).toBeNull()
  expect(fetcher).not.toHaveBeenCalled()
})
