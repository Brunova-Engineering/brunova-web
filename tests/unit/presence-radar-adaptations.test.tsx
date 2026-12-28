import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, expect, it, vi } from "vitest"
import { RadarAdaptations } from "@/components/presence/radar-adaptations"
beforeEach(() => localStorage.clear())
const piece = {
  id: "piece",
  ideaId: "idea",
  title: "Fuente real",
  platform: "INSTAGRAM",
  status: "IN_ADAPTATION",
  drafts: [],
}
it("keeps unsent text after rejection and reopening, then clears it only after accepted review", async () => {
  const submit = vi
    .fn()
    .mockResolvedValueOnce(false)
    .mockResolvedValueOnce(true)
  const props = {
    pieces: [piece],
    selectedIdeaId: "idea",
    onSelect: vi.fn(),
    onSubmit: submit,
    busy: false,
    es: true,
  }
  const v = render(<RadarAdaptations {...props} />)
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "Un borrador que conserva la fuente original." },
  })
  fireEvent.click(screen.getByRole("button", { name: "LinkedIn" }))
  fireEvent.submit(screen.getByRole("textbox").closest("form")!)
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(1))
  expect(screen.getByRole("textbox")).toHaveValue(
    "Un borrador que conserva la fuente original.",
  )
  v.unmount()
  render(<RadarAdaptations {...props} />)
  expect(screen.getByRole("textbox")).toHaveValue(
    "Un borrador que conserva la fuente original.",
  )
  expect(screen.getByRole("button", { name: "LinkedIn" })).toHaveAttribute(
    "aria-pressed",
    "true",
  )
  fireEvent.submit(screen.getByRole("textbox").closest("form")!)
  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent("Borrador guardado"),
  )
  expect(localStorage.getItem("presence:adaptation-draft:idea")).toBeNull()
  expect(submit.mock.calls[1]![0]).toMatchObject({
    ideaId: "idea",
    platform: "LINKEDIN",
  })
})
it("prevents a second submission while the first review request is unresolved", async () => {
  let done!: (v: boolean) => void
  const submit = vi.fn(
    () =>
      new Promise<boolean>((r) => {
        done = r
      }),
  )
  render(
    <RadarAdaptations
      pieces={[piece]}
      selectedIdeaId="idea"
      onSelect={vi.fn()}
      onSubmit={submit}
      busy={false}
      es
    />,
  )
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "Texto suficientemente largo para revisión." },
  })
  const form = screen.getByRole("textbox").closest("form")!
  fireEvent.submit(form)
  fireEvent.submit(form)
  expect(submit).toHaveBeenCalledTimes(1)
  done(true)
  await waitFor(() => expect(screen.getByRole("status")).toBeInTheDocument())
})
