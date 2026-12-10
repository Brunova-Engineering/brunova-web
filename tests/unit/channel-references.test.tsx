import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { ChannelReferences } from "@/components/presence/channel-references"
import type { EditorialMemory } from "@/lib/editorial-memory"
const memory: EditorialMemory = {
  version: 1,
  fields: {},
  turns: [],
  decisions: [],
  commands: [],
  updatedAt: null,
  references: [],
}
beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
  cleanup()
  localStorage.clear()
})
it("adds a reference with optional guided context and preserves a draft per channel", async () => {
  const save = vi.fn().mockResolvedValue({ ...memory, references: [] })
  const props = { memory, status: "shared", save }
  const view = render(
    <ChannelReferences key="LinkedIn" channel="LinkedIn" {...props} />,
  )
  fireEvent.click(
    screen.getByRole("button", { name: "Añadir referencia de LinkedIn" }),
  )
  fireEvent.change(
    screen.getByRole("textbox", { name: "Enlace de LinkedIn" }),
    { target: { value: "https://www.linkedin.com/in/example/" } },
  )
  view.rerender(
    <ChannelReferences key="Instagram" channel="Instagram" {...props} />,
  )
  expect(
    screen.queryByRole("textbox", { name: "Enlace de Instagram" }),
  ).not.toBeInTheDocument()
  view.rerender(
    <ChannelReferences key="LinkedIn" channel="LinkedIn" {...props} />,
  )
  expect(
    screen.getByRole("textbox", { name: "Enlace de LinkedIn" }),
  ).toHaveValue("https://www.linkedin.com/in/example/")
  fireEvent.click(screen.getByText("Qué te gusta · opcional"))
  fireEvent.click(screen.getByRole("button", { name: "Gancho" }))
  fireEvent.change(screen.getByRole("textbox", { name: "Tu comentario" }), {
    target: { value: "Va directo al problema" },
  })
  fireEvent.click(screen.getByRole("button", { name: "Guardar enlace" }))
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "reference-upsert",
        expectedUpdatedAt: null,
        reference: expect.objectContaining({
          note: "Va directo al problema",
          aspects: ["Gancho"],
        }),
      }),
    ),
  )
})
it("does not save a URL from a different social network", () => {
  const save = vi.fn()
  render(
    <ChannelReferences
      channel="LinkedIn"
      memory={memory}
      status="shared"
      save={save}
    />,
  )
  fireEvent.click(
    screen.getByRole("button", { name: "Añadir referencia de LinkedIn" }),
  )
  fireEvent.change(
    screen.getByRole("textbox", { name: "Enlace de LinkedIn" }),
    { target: { value: "https://www.instagram.com/p/abc/" } },
  )
  fireEvent.click(screen.getByRole("button", { name: "Guardar enlace" }))
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Pega un enlace https de LinkedIn",
  )
  expect(save).not.toHaveBeenCalled()
})
it("shows one carousel item at a time and removes with its revision", async () => {
  const references = [1, 2].map((n) => ({
    id: `id-${n}`,
    url: `https://www.linkedin.com/in/test${n}/`,
    note: `Nota ${n}`,
    aspects: [],
    actor: "Jorge",
    updatedAt: "2026-12-10T12:00:00.000Z",
  }))
  const save = vi.fn().mockResolvedValue(memory)
  render(
    <ChannelReferences
      channel="LinkedIn"
      memory={{ ...memory, references }}
      status="shared"
      save={save}
    />,
  )
  expect(screen.getByText("Nota 1")).toBeInTheDocument()
  expect(screen.queryByText("Nota 2")).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: "Referencia siguiente" }))
  expect(screen.getByText("Nota 2")).toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: /Eliminar referencia/ }))
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith({
      operation: "reference-remove",
      referenceId: "id-2",
      expectedUpdatedAt: references[1]!.updatedAt,
    }),
  )
  fireEvent.click(await screen.findByRole("button", { name: "Deshacer" }))
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "reference-upsert",
        expectedUpdatedAt: null,
      }),
    ),
  )
})
it("hides navigation and count for a single reference", () => {
  render(
    <ChannelReferences
      channel="Instagram"
      memory={{
        ...memory,
        references: [
          {
            id: "one",
            url: "https://www.instagram.com/reel/Dgk_TxyuXDT/",
            note: "Comparativa",
            aspects: [],
            actor: "Jorge",
            updatedAt: "2026-12-10T12:00:00.000Z",
          },
        ],
      }}
      status="shared"
      save={vi.fn()}
    />,
  )
  expect(
    screen.queryByRole("button", { name: "Referencia anterior" }),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole("button", { name: "Referencia siguiente" }),
  ).not.toBeInTheDocument()
  expect(screen.queryByText("1 de 1")).not.toBeInTheDocument()
  expect(
    screen.getByRole("button", { name: "Añadir referencia de Instagram" }),
  ).toHaveTextContent("Agregar otra referencia")
})
it("identifies the viewer's own selections and separates them from the comment", () => {
  const reference = {
    id: "one",
    url: "https://www.linkedin.com/in/test/",
    note: "Una comparación clara",
    aspects: ["Estilo visual" as const],
    actor: "jorgeaveraf@gmail.com",
    updatedAt: "2026-12-10T12:00:00.000Z",
  }
  render(
    <ChannelReferences
      channel="LinkedIn"
      viewer="jorgeaveraf@gmail.com"
      memory={{ ...memory, references: [reference] }}
      status="shared"
      save={vi.fn()}
    />,
  )
  expect(screen.getByText("Guardado por ti")).toBeVisible()
  expect(
    screen.getByRole("heading", { name: "Elegiste destacar" }),
  ).toBeVisible()
  expect(screen.getByRole("heading", { name: "Tu comentario" })).toBeVisible()
  expect(screen.getByText("Una comparación clara").tagName).toBe("BLOCKQUOTE")
})
