import { directionPreset } from "@/lib/presence-direction-presets"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ChannelDirection } from "@/components/presence/channel-direction"
import { SectionAssistant } from "@/components/presence/section-assistant"
import {
  FloatingEditorial,
  EditorialWidgetProvider,
} from "@/components/presence/floating-editorial"
import { setEditorialOpen } from "@/components/presence/editorial-open-state"
import type { WorkPlan } from "@/components/presence/work-plan"
const sharedMock = vi.hoisted(() => ({ save: vi.fn() }))
vi.mock("@/components/presence/use-editorial-memory", () => ({
  useEditorialMemory: () => ({
    memory: null,
    status: "shared",
    save: sharedMock.save,
  }),
}))
const plan: WorkPlan = {
  version: 3,
  order: ["RESEARCH", "ADAPT", "REVIEW", "PUBLISH", "LEARN"],
  actor: null,
  updatedAt: null,
  brief: {
    audience: "Personas que dirigen equipos",
    offer: "Automatizar tareas repetidas",
    objective: "Iniciar una conversación",
    channels: ["LINKEDIN", "INSTAGRAM"],
    weeklyTarget: 2,
    requireVisual: true,
  },
}
const context = {
  audience: "Personas que dirigen equipos",
  offer: "Automatizar tareas repetidas",
  objective: "Iniciar una conversación",
}
const answer = {
  reply: "Podemos concretarlo así.",
  model: "test",
  suggestion: {
    field: "offer",
    text: "Quitar el trabajo repetido para que tu equipo pueda atender mejor a sus clientes.",
    reason: "Conecta el cambio con un beneficio cotidiano.",
  },
}
const response = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status })
let fetcher: ReturnType<typeof vi.fn>
beforeEach(() => {
  setEditorialOpen(false)
  sharedMock.save.mockReset().mockImplementation(async (command) => ({
    version: 1,
    fields: { ...command.seedFields, [command.field]: command.value },
    turns: [],
    decisions: [],
    commands: [],
    updatedAt: null,
  }))
  const memory = new Map<string, string>()
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => memory.set(key, value),
    removeItem: (key: string) => memory.delete(key),
    clear: () => memory.clear(),
  })
  fetcher = vi.fn(async (_url: unknown, options?: RequestInit) =>
    options?.method === "POST"
      ? response(answer)
      : response({ configured: true }),
  )
  vi.stubGlobal("fetch", fetcher)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})
function mount() {
  return render(<ChannelDirection plan={plan} drafts={[]} onReview={vi.fn()} />)
}
function openOffer() {
  fireEvent.click(
    screen.getByRole("button", { name: "Editar Oferta de LinkedIn" }),
  )
  return screen.getByRole("textbox", { name: "El valor que aportamos" })
}
describe("direct editing and AI acceptance", () => {
  it("enables saving only for a real change and cancels without leaving a hidden draft", () => {
    mount()
    fireEvent.click(
      screen.getByRole("button", { name: "Editar Prioridad de LinkedIn" }),
    )
    expect(
      screen.getByRole("button", { name: "Guardar cambios" }),
    ).toBeDisabled()
    expect(screen.getByText("Sin cambios")).toBeVisible()
    fireEvent.click(screen.getByRole("radio", { name: "Normal" }))
    expect(
      screen.getByRole("button", { name: "Guardar cambios" }),
    ).toBeEnabled()
    expect(screen.getByText("Cambios sin guardar")).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
    expect(sharedMock.save).not.toHaveBeenCalled()
    fireEvent.click(
      screen.getByRole("button", { name: "Editar Prioridad de LinkedIn" }),
    )
    expect(screen.getByRole("radio", { name: "Alta" })).toBeChecked()
    expect(
      screen.getByRole("button", { name: "Guardar cambios" }),
    ).toBeDisabled()
  })
  it("describes each channel's strategic purpose rather than publication backlog", () => {
    mount()
    expect(
      screen.getByRole("button", {
        name: "LinkedIn: Oportunidades comerciales",
      }),
    ).toBeVisible()
    expect(
      screen.getByRole("button", { name: "Instagram: Visibilidad de marca" }),
    ).toBeVisible()
    expect(
      screen.getByRole("button", { name: "TikTok: Descubrimiento de marca" }),
    ).toBeVisible()
    expect(
      screen.getByRole("button", {
        name: "Facebook: Confianza y conversación",
      }),
    ).toBeVisible()
  })
  it("hides every zero-count shortcut instead of rendering inert statistics", () => {
    mount()
    expect(
      screen.getByText("Piezas de LinkedIn que están registradas en Presence."),
    ).toBeVisible()
    expect(
      screen.queryByRole("button", {
        name: /publicaciones por revisar en LinkedIn/,
      }),
    ).toBeNull()
    expect(
      screen.queryByRole("button", {
        name: /publicación con cambios pedidos en LinkedIn/,
      }),
    ).toBeNull()
    expect(
      screen.queryByRole("button", { name: /desde Presence en LinkedIn/ }),
    ).toBeNull()
    expect(
      screen.getByText(
        "Cuando haya piezas por revisar, con cambios o publicadas, las verás aquí.",
      ),
    ).toBeVisible()
  })
  it("opens exactly the selected channel and state for each nonzero count", () => {
    const onReview = vi.fn()
    const fixture = [
      "IN_REVIEW",
      "IN_REVIEW",
      "IN_REVIEW",
      "CHANGES_REQUESTED",
      "PUBLISHED",
    ].map((status, i) => ({
      id: String(i),
      platform: "LINKEDIN",
      status,
      body: "Ejemplo",
      published_url: null,
    }))
    fixture.push({
      id: "other",
      platform: "INSTAGRAM",
      status: "IN_REVIEW",
      body: "Otra red",
      published_url: null,
    })
    render(
      <ChannelDirection plan={plan} drafts={fixture} onReview={onReview} />,
    )
    fireEvent.click(
      screen.getByRole("button", {
        name: "3 publicaciones por revisar en LinkedIn",
      }),
    )
    expect(onReview).toHaveBeenLastCalledWith("LINKEDIN", "IN_REVIEW")
    fireEvent.click(
      screen.getByRole("button", {
        name: "1 publicación con cambios pedidos en LinkedIn",
      }),
    )
    expect(onReview).toHaveBeenLastCalledWith("LINKEDIN", "CHANGES_REQUESTED")
    fireEvent.click(
      screen.getByRole("button", {
        name: "1 publicación desde Presence en LinkedIn",
      }),
    )
    expect(onReview).toHaveBeenLastCalledWith("LINKEDIN", "PUBLISHED")
  })
  it("edits by clicking content, previews before accepting, and supports undo", async () => {
    mount()
    expect(screen.queryByRole("button", { name: /^Ajustar$/ })).toBeNull()
    const input = openOffer()
    fireEvent.change(input, {
      target: { value: "quiero quitar el trabajo repetido" },
    })
    fireEvent.click(screen.getByRole("button", { name: /Mejorar con IA/ }))
    await screen.findByRole("region", { name: "Propuesta para Oferta" })
    expect(input).toHaveValue("quiero quitar el trabajo repetido")
    expect(localStorage.getItem("presence:local-channel-direction")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Usar y guardar" }))
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Editar Oferta de LinkedIn" }),
      ).toHaveTextContent(answer.suggestion.text),
    )
    expect(
      JSON.parse(localStorage.getItem("presence:local-channel-direction")!)
        .LINKEDIN.offer,
    ).toBe(answer.suggestion.text)
    fireEvent.click(screen.getByRole("button", { name: "Deshacer" }))
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Editar Oferta de LinkedIn" }),
      ).toHaveTextContent(directionPreset("LINKEDIN").offer),
    )
  })
  it("keeps a rough draft across channel changes and remounts without leaking it to another channel", () => {
    const view = mount()
    fireEvent.change(openOffer(), { target: { value: "borrador sin guardar" } })
    fireEvent.click(
      screen.getByRole("button", { name: /Instagram.*Visibilidad de marca/ }),
    )
    expect(
      screen.getByRole("button", { name: "Editar Oferta de Instagram" }),
    ).toHaveTextContent(directionPreset("INSTAGRAM").offer)
    view.unmount()
    mount()
    fireEvent.click(
      screen.getByRole("button", {
        name: /LinkedIn.*Oportunidades comerciales/,
      }),
    )
    expect(openOffer()).toHaveValue("borrador sin guardar")
  })
  it("blocks a late proposal after the human changes the editor", async () => {
    let resolve!: (r: Response) => void
    fetcher.mockImplementation(async (_url: unknown, options?: RequestInit) =>
      options?.method === "POST"
        ? new Promise<Response>((r) => {
            resolve = r
          })
        : response({ configured: true }),
    )
    mount()
    const input = openOffer()
    fireEvent.change(input, { target: { value: "primera idea" } })
    fireEvent.click(screen.getByRole("button", { name: /Mejorar con IA/ }))
    fireEvent.change(input, {
      target: { value: "idea nueva que no debe perderse" },
    })
    resolve(response(answer))
    await screen.findByRole("region", { name: "Propuesta para Oferta" })
    expect(
      screen.getByRole("button", { name: "Usar y guardar" }),
    ).toBeDisabled()
    expect(input).toHaveValue("idea nueva que no debe perderse")
  })
  it("keeps original text on provider failure", async () => {
    fetcher.mockImplementation(async (_url: unknown, options?: RequestInit) =>
      options?.method === "POST"
        ? response({ code: "TIMEOUT" }, 504)
        : response({ configured: true }),
    )
    mount()
    const input = openOffer()
    fireEvent.change(input, { target: { value: "una idea útil" } })
    fireEvent.click(screen.getByRole("button", { name: /Mejorar con IA/ }))
    await screen.findByRole("alert")
    expect(input).toHaveValue("una idea útil")
    expect(localStorage.getItem("presence:local-channel-direction")).toBeNull()
  })
  it("rejects a stale chat suggestion after the field has changed", async () => {
    const onApply = vi.fn(() => true)
    const view = render(
      <SectionAssistant
        section="Rumbo"
        channel="LinkedIn"
        context={context}
        onApply={onApply}
      />,
    )
    fireEvent.click(
      screen.getByRole("button", { name: /Dame una mirada crítica/ }),
    )
    await screen.findByRole("region", { name: "Propuesta para Oferta" })
    view.rerender(
      <SectionAssistant
        section="Rumbo"
        channel="LinkedIn"
        context={{ ...context, offer: "decisión más reciente" }}
        onApply={onApply}
      />,
    )
    expect(
      screen.getByRole("button", { name: "Usar propuesta" }),
    ).toBeDisabled()
    expect(onApply).not.toHaveBeenCalled()
  })
})
describe("contextual conversation", () => {
  it("keeps the message draft while a new view is still loading and never sends stale visible items", () => {
    render(
      <SectionAssistant
        section="Adaptación"
        channel="LinkedIn"
        context={{ loading: true, visibleItems: [] }}
      />,
    )
    const input = screen.getByRole("textbox", { name: "Tu mensaje" })
    fireEvent.change(input, {
      target: { value: "Analiza la publicación que estoy viendo" },
    })
    expect(
      screen.getByRole("button", { name: "Enviar mensaje" }),
    ).toBeDisabled()
    fireEvent.keyDown(input, { key: "Enter" })
    expect(input).toHaveValue("Analiza la publicación que estoy viendo")
    expect(
      fetcher.mock.calls.filter(([, options]) => options?.method === "POST"),
    ).toHaveLength(0)
  })
  it("sends starter intent immediately with context and applies a proposal only on acceptance", async () => {
    const onApply = vi.fn(() => true)
    render(
      <SectionAssistant
        section="Rumbo"
        channel="LinkedIn"
        context={context}
        onApply={onApply}
      />,
    )
    fireEvent.click(
      screen.getByRole("button", { name: /Dame una mirada crítica/ }),
    )
    await screen.findByRole("region", { name: "Propuesta para Oferta" })
    const call = fetcher.mock.calls.find(
      ([, options]) => options?.method === "POST",
    )!
    expect(JSON.parse(call[1].body).context).toEqual(context)
    expect(onApply).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Usar propuesta" }))
    await waitFor(() =>
      expect(onApply).toHaveBeenCalledWith(answer.suggestion, context.offer),
    )
    await screen.findByText("Propuesta aplicada anteriormente")
  })
  it("restores unsent input and conversation after a remount", async () => {
    const view = render(
      <SectionAssistant section="Rumbo" channel="LinkedIn" context={context} />,
    )
    fireEvent.change(screen.getByRole("textbox", { name: "Tu mensaje" }), {
      target: { value: "No quiero sonar técnico" },
    })
    view.unmount()
    render(
      <SectionAssistant section="Rumbo" channel="LinkedIn" context={context} />,
    )
    expect(screen.getByRole("textbox", { name: "Tu mensaje" })).toHaveValue(
      "No quiero sonar técnico",
    )
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }))
    await screen.findByText(answer.reply)
    expect(
      JSON.parse(localStorage.getItem("presence:conversation:Rumbo:LinkedIn")!),
    ).toHaveLength(2)
  })
  it("preserves a failed prompt for retry without duplicating the user turn", async () => {
    fetcher.mockImplementation(async (_url: unknown, options?: RequestInit) =>
      options?.method === "POST"
        ? response({ code: "PROVIDER_UNAVAILABLE" }, 502)
        : response({ configured: true }),
    )
    render(
      <SectionAssistant section="Rumbo" channel="LinkedIn" context={context} />,
    )
    fireEvent.change(screen.getByRole("textbox", { name: "Tu mensaje" }), {
      target: { value: "Quiero explicar mi idea" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }))
    await screen.findByRole("alert")
    expect(screen.getByRole("textbox", { name: "Tu mensaje" })).toHaveValue(
      "Quiero explicar mi idea",
    )
    expect(
      JSON.parse(localStorage.getItem("presence:conversation:Rumbo:LinkedIn")!),
    ).toEqual([])
  })
  it("does not send while the user is composing an IME character", async () => {
    render(
      <SectionAssistant section="Rumbo" channel="LinkedIn" context={context} />,
    )
    const input = screen.getByRole("textbox", { name: "Tu mensaje" })
    fireEvent.change(input, { target: { value: "Una idea" } })
    fireEvent.compositionStart(input)
    fireEvent.keyDown(input, { key: "Enter" })
    expect(
      fetcher.mock.calls.filter(([, o]) => o?.method === "POST"),
    ).toHaveLength(0)
  })
})

describe("edge cases that must not lose human work", () => {
  it.each([
    ["Público", "audience", "A quién queremos llegar"],
    ["Oferta", "offer", "El valor que aportamos"],
    ["Objetivo", "objective", "Lo que queremos conseguir"],
  ])(
    "improves %s in its own editor and accepts only explicitly",
    async (label, field, question) => {
      fetcher.mockImplementation(
        async (_url: unknown, options?: RequestInit) =>
          options?.method === "POST"
            ? response({
                ...answer,
                suggestion: { ...answer.suggestion, field },
              })
            : response({ configured: true }),
      )
      mount()
      fireEvent.click(
        screen.getByRole("button", { name: `Editar ${label} de LinkedIn` }),
      )
      fireEvent.change(screen.getByRole("textbox", { name: question }), {
        target: { value: "mi idea en bruto" },
      })
      fireEvent.click(screen.getByRole("button", { name: /Mejorar con IA/ }))
      await screen.findByRole("region", { name: `Propuesta para ${label}` })
      const call = fetcher.mock.calls.find(
        ([, options]) => options?.method === "POST",
      )!
      expect(JSON.parse(call[1].body).field).toBe(field)
      fireEvent.click(
        screen.getByRole("button", { name: "Seguir con mi texto" }),
      )
      expect(screen.getByRole("textbox", { name: question })).toHaveValue(
        "mi idea en bruto",
      )
    },
  )
  it("keeps a new composed message when the previous request fails", async () => {
    let resolve!: (r: Response) => void
    fetcher.mockImplementation(async (_url: unknown, options?: RequestInit) =>
      options?.method === "POST"
        ? new Promise<Response>((r) => {
            resolve = r
          })
        : response({ configured: true }),
    )
    render(
      <SectionAssistant section="Rumbo" channel="LinkedIn" context={context} />,
    )
    const input = screen.getByRole("textbox", { name: "Tu mensaje" })
    fireEvent.change(input, { target: { value: "primera pregunta" } })
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }))
    fireEvent.change(input, {
      target: { value: "segunda pregunta que estoy redactando" },
    })
    resolve(response({ code: "TIMEOUT" }, 504))
    await screen.findByRole("alert")
    expect(input).toHaveValue("segunda pregunta que estoy redactando")
  })
  it("ignores a cancelled response after a newer conversation starts", async () => {
    const resolves: ((r: Response) => void)[] = []
    fetcher.mockImplementation(async (_url: unknown, options?: RequestInit) =>
      options?.method === "POST"
        ? new Promise<Response>((r) => resolves.push(r))
        : response({ configured: true }),
    )
    render(
      <SectionAssistant section="Rumbo" channel="LinkedIn" context={context} />,
    )
    const input = screen.getByRole("textbox", { name: "Tu mensaje" })
    fireEvent.change(input, { target: { value: "pregunta vieja" } })
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }))
    fireEvent.click(screen.getByRole("button", { name: "Detener" }))
    fireEvent.change(input, { target: { value: "pregunta nueva" } })
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }))
    resolves[0]!(response({ ...answer, reply: "respuesta vieja cancelada" }))
    resolves[1]!(response({ ...answer, reply: "respuesta nueva correcta" }))
    await screen.findByText("respuesta nueva correcta")
    expect(screen.queryByText("respuesta vieja cancelada")).toBeNull()
  })
  it("recovers an unfinished turn after a reload", () => {
    localStorage.setItem(
      "presence:conversation:Rumbo:LinkedIn",
      JSON.stringify([
        { role: "user", content: "pregunta que quedó en camino" },
      ]),
    )
    render(
      <SectionAssistant section="Rumbo" channel="LinkedIn" context={context} />,
    )
    expect(screen.getByRole("textbox", { name: "Tu mensaje" })).toHaveValue(
      "pregunta que quedó en camino",
    )
  })
  it("keeps editing open if shared memory refuses a save", async () => {
    mount()
    const input = openOffer()
    fireEvent.change(input, { target: { value: "no debe perderse" } })
    sharedMock.save.mockRejectedValueOnce(
      Error("No se pudo guardar. Tu texto sigue aquí."),
    )
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }))
    expect(input).toHaveValue("no debe perderse")
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "No se pudo guardar",
      ),
    )
  })
})

describe("floating Brío workspace", () => {
  it("shows memory information without losing the draft and Escape closes only that information", () => {
    render(
      <FloatingEditorial
        section="Rumbo"
        channel="LinkedIn"
        context={context}
      />,
    )
    fireEvent.click(
      screen.getByRole("button", { name: "Abrir Brío · IA Brunova" }),
    )
    const input = screen.getByRole("textbox", { name: "Tu mensaje" })
    fireEvent.change(input, { target: { value: "Mi idea todavía sin enviar" } })
    const info = screen.getByRole("button", { name: "Quién puede verlo" })
    fireEvent.click(info)
    expect(screen.getByRole("note", { name: "Memoria de Brío" })).toBeVisible()
    expect(
      screen.getByRole("note", { name: "Memoria de Brío" }),
    ).not.toHaveTextContent("Redis")
    fireEvent.keyDown(info, { key: "Escape" })
    expect(screen.queryByRole("note", { name: "Memoria de Brío" })).toBeNull()
    expect(screen.getByRole("dialog")).toBeVisible()
    expect(input).toHaveValue("Mi idea todavía sin enviar")
    expect(info).toHaveFocus()
  })
  it("keeps the same open dialog across remounted views and restores each private draft", () => {
    const workspace = (section: string, channel: string) => (
      <EditorialWidgetProvider>
        <FloatingEditorial
          key={`${section}:${channel}`}
          section={section}
          channel={channel}
          context={context}
        />
      </EditorialWidgetProvider>
    )
    const view = render(workspace("Rumbo", "LinkedIn"))
    fireEvent.click(
      screen.getByRole("button", { name: "Abrir Brío · IA Brunova" }),
    )
    const dialog = screen.getByRole("dialog", {
      name: "Brío · Rumbo · LinkedIn",
    })
    fireEvent.change(screen.getByRole("textbox", { name: "Tu mensaje" }), {
      target: { value: "Mi idea pendiente de LinkedIn" },
    })
    view.rerender(workspace("Investigación", "General"))
    expect(
      screen.getByRole("dialog", { name: "Brío · Investigación · General" }),
    ).toBe(dialog)
    expect(screen.getAllByRole("dialog")).toHaveLength(1)
    expect(screen.getByRole("textbox", { name: "Tu mensaje" })).toHaveValue("")
    view.rerender(workspace("Rumbo", "Instagram"))
    expect(
      screen.getByRole("dialog", { name: "Brío · Rumbo · Instagram" }),
    ).toBe(dialog)
    expect(screen.getByRole("textbox", { name: "Tu mensaje" })).toHaveValue("")
    view.rerender(workspace("Rumbo", "LinkedIn"))
    expect(
      screen.getByRole("dialog", { name: "Brío · Rumbo · LinkedIn" }),
    ).toBe(dialog)
    expect(screen.getByRole("textbox", { name: "Tu mensaje" })).toHaveValue(
      "Mi idea pendiente de LinkedIn",
    )
  })
  it("remembers open state across page remounts but respects an explicit close", () => {
    const workspace = (
      <EditorialWidgetProvider>
        <FloatingEditorial
          section="Rumbo"
          channel="LinkedIn"
          context={context}
        />
      </EditorialWidgetProvider>
    )
    const first = render(workspace)
    fireEvent.click(
      screen.getByRole("button", { name: "Abrir Brío · IA Brunova" }),
    )
    first.unmount()
    const second = render(workspace)
    expect(screen.getByRole("dialog")).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Cerrar conversación" }))
    second.unmount()
    render(workspace)
    expect(screen.queryByRole("dialog")).toBeNull()
  })
  it("sends the current filters and visible content after navigation, never the previous view", async () => {
    const workspace = (section: string, current: Record<string, unknown>) => (
      <EditorialWidgetProvider>
        <FloatingEditorial
          section={section}
          channel="LinkedIn"
          context={current}
        />
      </EditorialWidgetProvider>
    )
    const view = render(workspace("Rumbo", context))
    fireEvent.click(
      screen.getByRole("button", { name: "Abrir Brío · IA Brunova" }),
    )
    const latest = {
      currentView: "Adaptación",
      filters: { channel: "LINKEDIN", status: "CHANGES_REQUESTED" },
      visibleItems: [{ id: "actual", text: "La pieza que se está revisando" }],
      visibleItemCount: 1,
    }
    view.rerender(workspace("Adaptación", latest))
    fireEvent.change(screen.getByRole("textbox", { name: "Tu mensaje" }), {
      target: { value: "Qué estoy viendo" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }))
    await screen.findByText(answer.reply)
    const call = fetcher.mock.calls.find(
      ([, options]) => options?.method === "POST",
    )!
    expect(JSON.parse(call[1].body).context).toEqual(latest)
    expect(JSON.parse(call[1].body).section).toBe("Adaptación")
  })
  it("opens from a clearly named bubble and keeps an unsent draft when minimized", () => {
    render(
      <FloatingEditorial
        section="Rumbo"
        channel="LinkedIn"
        context={context}
      />,
    )
    expect(screen.queryByRole("dialog")).toBeNull()
    fireEvent.click(
      screen.getByRole("button", { name: "Abrir Brío · IA Brunova" }),
    )
    const input = screen.getByRole("textbox", { name: "Tu mensaje" })
    expect(input).toHaveFocus()
    fireEvent.change(input, { target: { value: "Mi idea sin enviar" } })
    fireEvent.click(screen.getByRole("button", { name: "Cerrar conversación" }))
    expect(screen.queryByRole("dialog")).toBeNull()
    const launcher = screen.getByRole("button", {
      name: "Abrir Brío · IA Brunova",
    })
    expect(launcher).toHaveFocus()
    fireEvent.click(launcher)
    expect(screen.getByRole("textbox", { name: "Tu mensaje" })).toHaveValue(
      "Mi idea sin enviar",
    )
  })
  it("closes with Escape and restores keyboard focus", () => {
    render(
      <FloatingEditorial
        section="Rumbo"
        channel="LinkedIn"
        context={context}
      />,
    )
    fireEvent.click(
      screen.getByRole("button", { name: "Abrir Brío · IA Brunova" }),
    )
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Tu mensaje" }), {
      key: "Escape",
    })
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(
      screen.getByRole("button", { name: "Abrir Brío · IA Brunova" }),
    ).toHaveFocus()
  })
})
