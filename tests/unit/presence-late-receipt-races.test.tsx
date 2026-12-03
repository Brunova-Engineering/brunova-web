import { useCallback, useState } from "react"
import "@testing-library/jest-dom/vitest"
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
import {
  CaptionEditor,
  composePublicationRevision,
} from "@/components/presence/caption-editor"
import { RecoveryActions } from "@/components/presence/recovery-actions"
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
const toggle = () =>
  fireEvent.click(screen.getByRole("button", { name: "Toggle" }))

it("late receipt A must not erase a new manual draft B entered after remount", () => {
  let submitted!: HTMLFormElement
  function Fixture() {
    const [show, setShow] = useState(true)
    return (
      <ManualEntriesProvider>
        <button onClick={() => setShow(!show)}>Toggle</button>
        {show && (
          <ManualEntry id="same-entry" title="Add idea" description="Fixture">
            <form
              onSubmit={(e) => {
                e.preventDefault()
                submitted = e.currentTarget
              }}
            >
              <label>
                Title
                <input name="title" />
              </label>
              <button>Save</button>
            </form>
          </ManualEntry>
        )}
      </ManualEntriesProvider>
    )
  }
  render(<Fixture />)
  fireEvent.click(screen.getByText("Add idea"))
  fireEvent.input(screen.getByRole("textbox"), {
    target: { value: "Submitted A" },
  })
  fireEvent.click(screen.getByRole("button", { name: "Save" }))
  toggle()
  toggle()
  fireEvent.input(screen.getByRole("textbox"), {
    target: { value: "New unsaved B" },
  })
  act(() =>
    submitted.dispatchEvent(
      new CustomEvent("presence-entry-result", {
        bubbles: true,
        detail: { saved: true },
      }),
    ),
  )
  toggle()
  toggle()
  fireEvent.click(screen.getByText("Add idea"))
  expect(screen.getByRole("textbox")).toHaveValue("New unsaved B")
})

it("late caption receipt A must not erase a new caption B entered after remount", async () => {
  const draft = {
    id: "draft-a",
    platform: "INSTAGRAM",
    status: "IN_REVIEW",
    updated_at: "2026-12-03T17:00:00.000Z",
    body: "Original caption",
  }
  let done!: (value: Response) => void
  const fetcher = vi.fn(
    () =>
      new Promise<Response>((resolve) => {
        done = resolve
      }),
  )
  vi.stubGlobal("fetch", fetcher)
  function Fixture() {
    const [show, setShow] = useState(true)
    return (
      <ManualEntriesProvider>
        <button onClick={() => setShow(!show)}>Toggle</button>
        {show && (
          <CaptionEditor
            locale="es"
            draft={draft}
            canManage
            csrfToken="synthetic"
            onSaved={async () => {}}
          />
        )}
      </ManualEntriesProvider>
    )
  }
  render(<Fixture />)
  fireEvent.click(screen.getByRole("button", { name: "Editar texto" }))
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "Submitted caption A" },
  })
  fireEvent.click(screen.getByRole("button", { name: "Guardar texto" }))
  await waitFor(() => expect(fetcher).toHaveBeenCalledOnce())
  toggle()
  toggle()
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "New unsaved caption B" },
  })
  await act(async () =>
    done(
      new Response(
        JSON.stringify({
          draft: {
            ...draft,
            body: composePublicationRevision(draft, "Submitted caption A"),
            updated_at: "2026-12-03T17:00:01.000Z",
          },
          revision: { id: "receipt-a", draft_id: draft.id },
        }),
        { status: 200 },
      ),
    ),
  )
  expect(screen.getByRole("textbox")).toHaveValue("New unsaved caption B")
  toggle()
  toggle()
  expect(screen.getByRole("textbox")).toHaveValue("New unsaved caption B")
})

it("a confirmation opened for A must not silently switch its action to B", () => {
  const a = vi.fn().mockResolvedValue(true),
    b = vi.fn().mockResolvedValue(true)
  const view = render(
    <RecoveryActions
      locale="es"
      entityLabel="publicación"
      itemTitle="Piece A"
      onDiscard={a}
    />,
  )
  fireEvent.click(screen.getByRole("button", { name: "Descartar publicación" }))
  view.rerender(
    <RecoveryActions
      locale="es"
      entityLabel="publicación"
      itemTitle="Piece B"
      onDiscard={b}
    />,
  )
  fireEvent.click(
    screen.getByRole("button", { name: "Sí, descartar publicación" }),
  )
  expect(b).not.toHaveBeenCalled()
})

it("late caption receipt must not mark a newer mounted editor as closed", async () => {
  const draft = {
    id: "draft-a",
    platform: "INSTAGRAM",
    status: "IN_REVIEW",
    updated_at: "2026-12-03T17:00:00.000Z",
    body: "Original caption",
  }
  let done!: (value: Response) => void
  const fetcher = vi.fn(
    () =>
      new Promise<Response>((resolve) => {
        done = resolve
      }),
  )
  vi.stubGlobal("fetch", fetcher)
  function Fixture() {
    const [show, setShow] = useState(true)
    const [editing, setEditing] = useState(false)
    const onOpenChange = useCallback(
      (_id: string, open: boolean) => setEditing(open),
      [],
    )
    return (
      <ManualEntriesProvider>
        <output>
          {editing ? "editor registered open" : "editor registered closed"}
        </output>
        <button onClick={() => setShow(!show)}>Toggle</button>
        {show && (
          <CaptionEditor
            locale="es"
            draft={draft}
            canManage
            csrfToken="synthetic"
            onSaved={async () => {}}
            onOpenChange={onOpenChange}
          />
        )}
      </ManualEntriesProvider>
    )
  }
  render(<Fixture />)
  fireEvent.click(screen.getByRole("button", { name: "Editar texto" }))
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "Submitted caption A" },
  })
  fireEvent.click(screen.getByRole("button", { name: "Guardar texto" }))
  await waitFor(() => expect(fetcher).toHaveBeenCalledOnce())
  toggle()
  toggle()
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "New unsaved caption B" },
  })
  expect(screen.getByRole("status")).toHaveTextContent("editor registered open")
  await act(async () =>
    done(
      new Response(
        JSON.stringify({
          draft: {
            ...draft,
            body: composePublicationRevision(draft, "Submitted caption A"),
            updated_at: "2026-12-03T17:00:01.000Z",
          },
          revision: { id: "receipt-a", draft_id: draft.id },
        }),
        { status: 200 },
      ),
    ),
  )
  expect(screen.getByRole("textbox")).toHaveValue("New unsaved caption B")
  expect(screen.getByRole("status")).toHaveTextContent("editor registered open")
})
