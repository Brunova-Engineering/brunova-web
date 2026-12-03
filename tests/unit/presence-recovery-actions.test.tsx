import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import {
  RecoveryActions,
  UndoNotice,
} from "@/components/presence/recovery-actions"

afterEach(cleanup)

it("asks which content will be discarded, and cancel or Escape never sends a command", () => {
  const onDiscard = vi.fn()
  render(
    <RecoveryActions
      locale="es"
      entityLabel="publicación"
      itemTitle="Conciliación sin perder contexto"
      onDiscard={onDiscard}
    />,
  )
  const trigger = screen.getByRole("button", { name: "Descartar publicación" })
  fireEvent.click(trigger)
  expect(
    screen.getByRole("group", { name: "Confirmar descarte" }),
  ).toHaveTextContent("Conciliación sin perder contexto")
  expect(screen.getByRole("button", { name: "Cancelar" })).toHaveFocus()
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
  expect(screen.queryByRole("group")).toBeNull()
  expect(trigger).toHaveFocus()
  fireEvent.click(trigger)
  fireEvent.keyDown(screen.getByRole("button", { name: "Cancelar" }), {
    key: "Escape",
  })
  expect(screen.queryByRole("group")).toBeNull()
  expect(trigger).toHaveFocus()
  expect(onDiscard).not.toHaveBeenCalled()
})

it("requires the explicit confirmation and prevents double submissions while pending", async () => {
  let done!: (value: boolean) => void
  const onDiscard = vi.fn(
    () =>
      new Promise<boolean>((resolve) => {
        done = resolve
      }),
  )
  render(
    <RecoveryActions
      locale="es"
      entityLabel="idea"
      itemTitle="Una idea"
      onDiscard={onDiscard}
    />,
  )
  fireEvent.click(screen.getByRole("button", { name: "Descartar idea" }))
  expect(onDiscard).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole("button", { name: "Sí, descartar idea" }))
  expect(screen.getByRole("button", { name: "Descartando…" })).toBeDisabled()
  fireEvent.click(screen.getByRole("button", { name: "Descartando…" }))
  expect(onDiscard).toHaveBeenCalledOnce()
  done(true)
  await waitFor(() => expect(screen.queryByRole("group")).toBeNull())
})

it("retains confirmation on a failed or rejected command instead of pretending success", async () => {
  const onDiscard = vi
    .fn()
    .mockResolvedValueOnce(false)
    .mockRejectedValueOnce(Error("offline"))
  render(
    <RecoveryActions
      locale="es"
      entityLabel="idea"
      itemTitle="Una idea"
      onDiscard={onDiscard}
    />,
  )
  fireEvent.click(screen.getByRole("button", { name: "Descartar idea" }))
  fireEvent.click(screen.getByRole("button", { name: "Sí, descartar idea" }))
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent("No pudimos confirmar"),
  )
  fireEvent.click(screen.getByRole("button", { name: "Sí, descartar idea" }))
  await waitFor(() => expect(onDiscard).toHaveBeenCalledTimes(2))
  expect(screen.getByRole("group")).toBeVisible()
})

it("keeps Undo available after a failure, and dismissing the notice never restores content", async () => {
  const onRestore = vi
    .fn()
    .mockResolvedValueOnce(false)
    .mockResolvedValueOnce(true)
  const onDismiss = vi.fn()
  render(
    <UndoNotice
      locale="es"
      itemTitle="Mi publicación"
      onRestore={onRestore}
      onDismiss={onDismiss}
    />,
  )
  expect(screen.getByRole("status")).toHaveTextContent("Mi publicación")
  fireEvent.click(screen.getByRole("button", { name: "Ocultar aviso" }))
  expect(onDismiss).toHaveBeenCalledOnce()
  expect(onRestore).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole("button", { name: "Deshacer descarte" }))
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "también puedes buscarlo en Descartadas",
    ),
  )
  expect(onDismiss).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByRole("button", { name: "Deshacer descarte" }))
  await waitFor(() => expect(onDismiss).toHaveBeenCalledTimes(2))
})

it("offers restore without another destructive confirmation, preserves retry on failure, and respects busy", async () => {
  const onRestore = vi.fn().mockResolvedValue(false)
  const view = render(
    <RecoveryActions
      locale="en"
      entityLabel="idea"
      itemTitle="Idea"
      discarded
      busy
      onRestore={onRestore}
    />,
  )
  expect(screen.getByRole("button", { name: "Restore idea" })).toBeDisabled()
  view.rerender(
    <RecoveryActions
      locale="en"
      entityLabel="idea"
      itemTitle="Idea"
      discarded
      onRestore={onRestore}
    />,
  )
  fireEvent.click(screen.getByRole("button", { name: "Restore idea" }))
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent("could not confirm"),
  )
  expect(onRestore).toHaveBeenCalledOnce()
})
