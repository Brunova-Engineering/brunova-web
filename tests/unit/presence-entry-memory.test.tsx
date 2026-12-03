import { useState } from "react"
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
  ManualEntriesProvider,
  ManualEntry,
} from "@/components/presence/manual-entry"
import { CaptionEditor } from "@/components/presence/caption-editor"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function ManualFixture({
  removed = false,
  onSubmit = vi.fn(),
}: {
  removed?: boolean
  onSubmit?: (form: HTMLFormElement) => void
}) {
  const [show, setShow] = useState(true)
  return (
    <ManualEntriesProvider locale="es">
      <button onClick={() => setShow(!show)}>Cambiar sección</button>
      {show && (
        <ManualEntry
          id="manual-memory"
          title="Mi idea"
          description="Una idea propia"
          savedLabel="Idea guardada"
        >
          <form
            onSubmit={(event) => {
              event.preventDefault()
              onSubmit(event.currentTarget)
            }}
          >
            <label>
              Título
              <input name="title" required />
            </label>
            <label>
              Publicación
              <select name="draftId" required>
                <option value="one">Uno</option>
                {!removed && <option value="two">Dos</option>}
              </select>
            </label>
            <label>
              Texto
              <textarea name="body" />
            </label>
            <button type="submit">Guardar idea</button>
          </form>
        </ManualEntry>
      )}
    </ManualEntriesProvider>
  )
}

function openManual() {
  fireEvent.click(screen.getByText("Mi idea", { exact: true }))
}
function fillManual() {
  fireEvent.input(screen.getByRole("textbox", { name: "Título" }), {
    target: { value: "Texto que quiero conservar" },
  })
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "two" } })
  fireEvent.input(screen.getByRole("textbox", { name: "Texto" }), {
    target: { value: "Explicar un caso sin llenar campos técnicos" },
  })
}

it("keeps manual input through Cancel, Escape and tab unmount without sending anything", () => {
  const submit = vi.fn()
  render(<ManualFixture onSubmit={submit} />)
  openManual()
  fillManual()
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
  expect(
    screen.getByText("Mi idea", { exact: true }).closest("details"),
  ).not.toHaveAttribute("open")
  openManual()
  expect(screen.getByRole("textbox", { name: "Título" })).toHaveValue(
    "Texto que quiero conservar",
  )
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Texto" }), {
    key: "Escape",
  })
  openManual()
  fireEvent.click(screen.getByRole("button", { name: "Cambiar sección" }))
  fireEvent.click(screen.getByRole("button", { name: "Cambiar sección" }))
  expect(screen.getByRole("textbox", { name: "Texto" })).toHaveValue(
    "Explicar un caso sin llenar campos técnicos",
  )
  expect(screen.getByRole("combobox")).toHaveValue("two")
  expect(submit).not.toHaveBeenCalled()
})

it("clears cached input only after a confirmed receipt, including a tab left during save", async () => {
  let submitted!: HTMLFormElement
  render(
    <ManualFixture
      onSubmit={(form) => {
        submitted = form
      }}
    />,
  )
  openManual()
  fillManual()
  fireEvent.click(screen.getByRole("button", { name: "Guardar idea" }))
  expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled()
  fireEvent.click(screen.getByRole("button", { name: "Cambiar sección" }))
  act(() => {
    submitted.dispatchEvent(
      new CustomEvent("presence-entry-result", {
        bubbles: true,
        detail: { saved: true },
      }),
    )
  })
  fireEvent.click(screen.getByRole("button", { name: "Cambiar sección" }))
  openManual()
  expect(screen.getByRole("textbox", { name: "Título" })).toHaveValue("")
  expect(screen.getByRole("textbox", { name: "Texto" })).toHaveValue("")
})

it("does not silently reassign a cached post when its option disappeared", () => {
  const view = render(<ManualFixture />)
  openManual()
  fillManual()
  fireEvent.click(screen.getByRole("button", { name: "Cambiar sección" }))
  view.rerender(<ManualFixture removed />)
  fireEvent.click(screen.getByRole("button", { name: "Cambiar sección" }))
  expect(screen.getByRole("alert")).toHaveTextContent("Una opción cambió")
  expect(screen.getByRole("textbox", { name: "Texto" })).toHaveValue(
    "Explicar un caso sin llenar campos técnicos",
  )
  expect(screen.getByRole("combobox")).toBeInvalid()
})

it("a different signed-in page instance cannot inherit the previous person's input", () => {
  const first = render(<ManualFixture />)
  openManual()
  fillManual()
  first.unmount()
  render(<ManualFixture />)
  openManual()
  expect(screen.getByRole("textbox", { name: "Título" })).toHaveValue("")
})

it("retains caption copy and its original CAS version when switching tabs after an uncertain request", async () => {
  const draft = {
    id: "caption-1",
    platform: "INSTAGRAM",
    body: "Texto original",
    status: "IN_REVIEW",
    updated_at: "2026-12-03T17:00:00.000Z",
  }
  const fetcher = vi.fn().mockRejectedValue(Error("network"))
  vi.stubGlobal("fetch", fetcher)
  function Fixture() {
    const [show, setShow] = useState(true)
    return (
      <ManualEntriesProvider>
        <button onClick={() => setShow(!show)}>Cambiar sección</button>
        {show && (
          <CaptionEditor
            locale="es"
            draft={draft}
            canManage
            csrfToken="test"
            onSaved={vi.fn()}
          />
        )}
      </ManualEntriesProvider>
    )
  }
  render(<Fixture />)
  fireEvent.click(screen.getByRole("button", { name: "Editar texto" }))
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "Mi edición todavía sin confirmar" },
  })
  fireEvent.click(screen.getByRole("button", { name: "Guardar texto" }))
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent("Tu texto sigue aquí"),
  )
  const command = JSON.parse(fetcher.mock.calls[0]![1].body)
  fireEvent.click(screen.getByRole("button", { name: "Cambiar sección" }))
  fireEvent.click(screen.getByRole("button", { name: "Cambiar sección" }))
  expect(screen.getByRole("textbox")).toHaveValue(
    "Mi edición todavía sin confirmar",
  )
  fireEvent.click(screen.getByRole("button", { name: "Guardar texto" }))
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2))
  expect(JSON.parse(fetcher.mock.calls[1]![1].body)).toEqual(command)
})
