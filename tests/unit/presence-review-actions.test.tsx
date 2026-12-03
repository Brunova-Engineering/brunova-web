import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import {
  ReviewActions,
  ReviewNotesProvider,
} from "@/components/presence/review-actions"

afterEach(cleanup)
const label = "¿Qué te gustaría cambiar?"

it("toggles feedback, offers a distinct cancel action, and Escape/cancel never submit", () => {
  const decide = vi.fn()
  render(<ReviewActions locale="es" busy={false} onReview={decide} />)
  const trigger = screen.getByRole("button", { name: "Pedir cambios" })
  fireEvent.click(trigger)
  expect(trigger).toHaveAttribute("aria-expanded", "true")
  expect(screen.queryByRole("button", { name: "Aprobar" })).toBeNull()
  fireEvent.change(screen.getByLabelText(label), {
    target: { value: "Un inicio más cercano." },
  })
  fireEvent.click(trigger)
  expect(screen.queryByLabelText(label)).toBeNull()
  fireEvent.click(trigger)
  expect(screen.getByLabelText(label)).toHaveValue("Un inicio más cercano.")
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
  expect(trigger).toHaveFocus()
  fireEvent.click(trigger)
  expect(screen.getByLabelText(label)).toHaveValue("")
  fireEvent.keyDown(screen.getByLabelText(label), { key: "Escape" })
  expect(screen.queryByLabelText(label)).toBeNull()
  expect(trigger).toHaveFocus()
  expect(decide).not.toHaveBeenCalled()
})

it("sends only the explicit decision and preserves notes if saving fails", async () => {
  const decide = vi
    .fn()
    .mockResolvedValueOnce(false)
    .mockResolvedValueOnce({ ok: true })
  render(<ReviewActions locale="es" busy={false} onReview={decide} />)
  fireEvent.click(screen.getByRole("button", { name: "Pedir cambios" }))
  fireEvent.change(screen.getByLabelText(label), {
    target: { value: "  Un inicio más cercano.  " },
  })
  fireEvent.click(screen.getByRole("button", { name: "Enviar cambios" }))
  await screen.findByRole("alert")
  expect(decide).toHaveBeenCalledWith(
    "CHANGES_REQUESTED",
    "Un inicio más cercano.",
  )
  expect(screen.getByLabelText(label)).toHaveValue("  Un inicio más cercano.  ")
  expect(screen.queryByRole("button", { name: "Aprobar" })).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "Enviar cambios" }))
  await waitFor(() => expect(screen.queryByLabelText(label)).toBeNull())
  expect(decide).toHaveBeenCalledTimes(2)
})

it("keeps temporary feedback across child unmounts and clears it when the page provider leaves", () => {
  const decide = vi.fn()
  const child = (
    <ReviewActions
      locale="es"
      busy={false}
      onReview={decide}
      storageKey="actor:draft"
    />
  )
  const view = render(<ReviewNotesProvider>{child}</ReviewNotesProvider>)
  fireEvent.click(screen.getByRole("button", { name: "Pedir cambios" }))
  fireEvent.change(screen.getByLabelText(label), {
    target: { value: "No perder esta observación." },
  })
  view.rerender(<ReviewNotesProvider>{null}</ReviewNotesProvider>)
  view.rerender(<ReviewNotesProvider>{child}</ReviewNotesProvider>)
  expect(screen.getByLabelText(label)).toHaveValue(
    "No perder esta observación.",
  )
  view.unmount()
  render(<ReviewNotesProvider>{child}</ReviewNotesProvider>)
  expect(screen.queryByLabelText(label)).toBeNull()
  fireEvent.click(screen.getByRole("button", { name: "Pedir cambios" }))
  expect(screen.getByLabelText(label)).toHaveValue("")
  expect(decide).not.toHaveBeenCalled()
})

it("keeps approval as one explicit click and prevents duplicate requests while pending", async () => {
  let finish!: (value: boolean) => void
  const decide = vi.fn(
    () =>
      new Promise<boolean>((resolve) => {
        finish = resolve
      }),
  )
  render(
    <ReviewActions
      locale="en"
      busy={false}
      onReview={decide}
      approveLabel="Approve post"
    />,
  )
  const approve = screen.getByRole("button", { name: "Approve post" })
  fireEvent.click(approve)
  fireEvent.click(approve)
  expect(decide).toHaveBeenCalledOnce()
  expect(decide).toHaveBeenCalledWith("APPROVED", "Approved from the preview.")
  expect(approve).toBeDisabled()
  finish(true)
  await waitFor(() => expect(approve).toBeEnabled())
})
