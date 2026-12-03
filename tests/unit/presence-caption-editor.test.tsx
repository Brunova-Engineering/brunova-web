import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import {
  CaptionEditor,
  captionCharacterLimit,
  composePublicationRevision,
  type EditablePresenceDraft,
} from "@/components/presence/caption-editor"
import { parsePostPresentation } from "@/components/presence/post-preview"

const draft: EditablePresenceDraft = {
  id: "draft-1",
  platform: "INSTAGRAM",
  status: "IN_REVIEW",
  updated_at: "2026-12-03T17:00:00.000Z",
  body: "REEL · guion\n0–4s: Mostrar el problema.\n\nTexto de publicación:\nUn cambio que sí se nota.\n\n#Brunova",
}
const caption = "Un cambio que sí se nota.\n\n#Brunova"
const edited =
  "𝗠𝗲𝗻𝗼𝘀 trabajo repetido.\n\nMás tiempo para tu equipo. <script>literal</script>"
const confirmed = (body = composePublicationRevision(draft, edited)) => ({
  ...draft,
  body,
  updated_at: "2026-12-03T17:00:01.000Z",
})
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status })
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function mount(item = draft, canManage = true) {
  const onSaved = vi.fn()
  const onOpenChange = vi.fn()
  const view = render(
    <CaptionEditor
      draft={item}
      locale="es"
      csrfToken="csrf-fixture"
      canManage={canManage}
      onSaved={onSaved}
      onOpenChange={onOpenChange}
    />,
  )
  return { ...view, onSaved, onOpenChange }
}
function open() {
  fireEvent.click(screen.getByRole("button", { name: "Editar texto" }))
}
function change(value = edited) {
  fireEvent.change(
    screen.getByRole("textbox", { name: "Texto de la publicación" }),
    { target: { value } },
  )
}
function save() {
  fireEvent.click(screen.getByRole("button", { name: "Guardar texto" }))
}

it("preserves ordinary copy exactly and keeps only parsed production notes in video revisions", () => {
  const plain = { body: "𝗛𝗼𝗹𝗮\n\nTexto **literal**", platform: "LINKEDIN" }
  expect(composePublicationRevision(plain, edited)).toBe(
    `Texto de publicación:\n${edited}`,
  )
  expect(captionCharacterLimit(plain)).toBe(5978)
  const body = composePublicationRevision(draft, edited)
  expect(body).toBe(
    `REEL · guion\n0–4s: Mostrar el problema.\n\nTexto de publicación:\n${edited}`,
  )
  expect(parsePostPresentation(body, draft.platform).caption).toBe(edited)
  expect(
    captionCharacterLimit(draft) + composePublicationRevision(draft, "").length,
  ).toBe(6000)
  const youtube = {
    platform: "YOUTUBE",
    body: "YOUTUBE SHORTS · título: Un flujo claro\n\nDescripción: Descripción anterior.\n\nCapítulos del Short: 0:00 Entrada\nVoz: cercana",
  }
  const youtubeNotes = parsePostPresentation(
    youtube.body,
    youtube.platform,
  ).productionNotes!
  expect(composePublicationRevision(youtube, edited)).toBe(
    `${youtubeNotes}\n\nTexto de publicación:\n${edited}`,
  )
  expect(
    parsePostPresentation(
      composePublicationRevision(youtube, edited),
      "YOUTUBE",
    ),
  ).toMatchObject({ caption: edited, videoTitle: "Un flujo claro" })
})

it("offers editing only for managers and pending copy; cancel makes no request", () => {
  const fetcher = vi.fn()
  vi.stubGlobal("fetch", fetcher)
  const view = mount(draft, false)
  expect(screen.queryByRole("button", { name: "Editar texto" })).toBeNull()
  view.rerender(
    <CaptionEditor
      draft={{ ...draft, status: "APPROVED" }}
      locale="es"
      csrfToken="x"
      canManage
      onSaved={vi.fn()}
    />,
  )
  expect(screen.queryByRole("button", { name: "Editar texto" })).toBeNull()
  view.unmount()
  mount()
  open()
  expect(screen.getByRole("textbox")).toHaveValue(caption)
  expect(screen.getByRole("textbox")).toHaveAttribute(
    "maxlength",
    String(captionCharacterLimit(draft)),
  )
  expect(screen.getByRole("button", { name: "Guardar texto" })).toBeDisabled()
  change()
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
  expect(screen.queryByRole("textbox")).toBeNull()
  expect(fetcher).not.toHaveBeenCalled()
})

it("saves a CSRF-protected CAS revision, never approves, and accepts only a confirmed saved row", async () => {
  const fetcher = vi.fn().mockResolvedValue(
    json({
      draft: confirmed(),
      revision: { id: "revision-1", draft_id: draft.id },
    }),
  )
  vi.stubGlobal("fetch", fetcher)
  const { container, onSaved, onOpenChange } = mount()
  open()
  change()
  save()
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith(confirmed()))
  expect(fetcher).toHaveBeenCalledOnce()
  const [path, request] = fetcher.mock.calls[0]!
  expect(path).toBe("/api/presence/v1/drafts/draft-1/revision")
  expect(request.headers["x-csrf-token"]).toBe("csrf-fixture")
  expect(JSON.parse(request.body)).toEqual({
    commandId: expect.stringMatching(/^[\da-f-]{36}$/),
    body: composePublicationRevision(draft, edited),
    expectedUpdatedAt: draft.updated_at,
    reason: "Edición manual del texto de publicación desde el portal.",
  })
  expect(onOpenChange).toHaveBeenCalledWith(draft.id, true)
  expect(onOpenChange).toHaveBeenCalledWith(draft.id, false)
  expect(screen.getByRole("status")).toHaveTextContent(
    "Texto guardado. Sigue por revisar.",
  )
  expect(container.querySelector("script")).toBeNull()
})

it("keeps edits through stale conflicts and polling, and rebases only after an explicit latest-version review", async () => {
  const latest = {
    ...confirmed(
      "Guion: Producción actualizada\n\nTexto de publicación:\nTexto de otra persona.",
    ),
    updated_at: "2026-12-03T17:00:02.000Z",
  }
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(json({ code: "DRAFT_REVISION_CONFLICT" }, 409))
    .mockResolvedValueOnce(json({ items: [latest] }))
    .mockResolvedValueOnce(
      json({
        draft: {
          ...latest,
          body: composePublicationRevision(latest, edited),
          updated_at: "2026-12-03T17:00:03.000Z",
        },
        revision: { id: "revision-2", draft_id: draft.id },
      }),
    )
  vi.stubGlobal("fetch", fetcher)
  const { onSaved, rerender, onOpenChange } = mount()
  open()
  change()
  save()
  await screen.findByRole("alert")
  expect(screen.getByRole("textbox")).toHaveValue(edited)
  expect(screen.getByRole("button", { name: "Guardar texto" })).toBeDisabled()
  expect(onSaved).not.toHaveBeenCalled()
  rerender(
    <CaptionEditor
      draft={latest}
      locale="es"
      csrfToken="csrf-fixture"
      canManage
      onSaved={onSaved}
      onOpenChange={onOpenChange}
    />,
  )
  expect(screen.getByRole("textbox")).toHaveValue(edited)
  fireEvent.click(screen.getByRole("button", { name: "Ver versión actual" }))
  await screen.findByText("Texto de otra persona.")
  expect(fetcher).toHaveBeenCalledTimes(2)
  expect(screen.getByRole("button", { name: "Guardar texto" })).toBeDisabled()
  fireEvent.click(
    screen.getByRole("button", { name: "Conservar mi texto y continuar" }),
  )
  expect(screen.getByRole("textbox")).toHaveValue(edited)
  expect(fetcher).toHaveBeenCalledTimes(2)
  save()
  await waitFor(() => expect(onSaved).toHaveBeenCalledOnce())
  const request = JSON.parse(fetcher.mock.calls[2]![1].body)
  expect(request.expectedUpdatedAt).toBe(latest.updated_at)
  expect(request.body).toBe(composePublicationRevision(latest, edited))
})

it("preserves user text when a piece was already approved; it cannot overwrite that status", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(json({ code: "DRAFT_NOT_REVISABLE" }, 409))
    .mockResolvedValueOnce(
      json({ items: [{ ...confirmed(), status: "APPROVED" }] }),
    )
  vi.stubGlobal("fetch", fetcher)
  const { onSaved } = mount()
  open()
  change()
  save()
  await screen.findByRole("alert")
  fireEvent.click(screen.getByRole("button", { name: "Ver versión actual" }))
  await screen.findByText(/La pieza ya no está por revisar/)
  expect(screen.getByRole("textbox")).toHaveValue(edited)
  expect(
    screen.queryByRole("button", { name: "Conservar mi texto y continuar" }),
  ).toBeNull()
  expect(screen.getByRole("button", { name: "Guardar texto" })).toBeDisabled()
  expect(onSaved).not.toHaveBeenCalled()
})

it("reuses the exact command for a human retry after uncertain transport, with no silent retries", async () => {
  const fetcher = vi
    .fn()
    .mockRejectedValueOnce(Error("offline"))
    .mockResolvedValueOnce(
      json({
        draft: confirmed(),
        revision: { id: "revision-1", draft_id: draft.id },
      }),
    )
  vi.stubGlobal("fetch", fetcher)
  const { onSaved } = mount()
  open()
  change()
  save()
  await screen.findByRole("alert")
  expect(fetcher).toHaveBeenCalledOnce()
  expect(screen.getByRole("textbox")).toHaveValue(edited)
  save()
  await waitFor(() => expect(onSaved).toHaveBeenCalledOnce())
  expect(fetcher.mock.calls[0]![1].body).toBe(fetcher.mock.calls[1]![1].body)
})

it("never substitutes created_at or accepts an unconfirmed response as a save", async () => {
  const fetcher = vi.fn().mockResolvedValue(json({ ok: true }))
  vi.stubGlobal("fetch", fetcher)
  const view = mount({ ...draft, updated_at: undefined })
  open()
  change()
  expect(screen.getByRole("button", { name: "Guardar texto" })).toBeDisabled()
  expect(
    screen.getByRole("button", { name: "Ver versión actual" }),
  ).toBeVisible()
  expect(fetcher).not.toHaveBeenCalled()
  view.unmount()
  const { onSaved } = mount()
  open()
  change()
  save()
  await screen.findByRole("alert")
  expect(onSaved).not.toHaveBeenCalled()
  expect(screen.getByRole("textbox")).toHaveValue(edited)
})

it("round-trips literal production-like prefixes as public copy while preserving the prior notes and title", () => {
  const publicCopy =
    "Guion: una historia que sí conecta.\n\nCaption: El cambio se nota.\nDescripción: no es una instrucción.\nCapítulos del Short: esto también es texto público.\nTítulo: un ejemplo literal.\nTexto de publicación: se conserva completo."
  const originals = [
    { platform: "LINKEDIN", body: "Texto anterior." },
    { platform: "INSTAGRAM", body: draft.body },
    {
      platform: "YOUTUBE",
      body: "YOUTUBE SHORTS · título: Un flujo claro\n\nDescripción: Texto anterior.\n\nCapítulos del Short: 0:00 Entrada\nVoz: cercana",
    },
  ]
  for (const original of originals) {
    const before = parsePostPresentation(original.body, original.platform)
    const body = composePublicationRevision(original, publicCopy)
    const after = parsePostPresentation(body, original.platform)
    expect(after.caption).toBe(publicCopy)
    expect(after.productionNotes).toBe(before.productionNotes)
    expect(after.videoTitle).toBe(before.videoTitle)
    expect(
      parsePostPresentation(
        composePublicationRevision({ ...original, body }, publicCopy),
        original.platform,
      ),
    ).toEqual(after)
    expect(
      body.length + captionCharacterLimit(original) - publicCopy.length,
    ).toBe(6000)
  }
})

it("does not enable or submit a revision for surrounding whitespace alone", () => {
  const fetcher = vi.fn()
  vi.stubGlobal("fetch", fetcher)
  for (const original of [
    draft,
    { ...draft, platform: "LINKEDIN", body: "Texto anterior." },
  ]) {
    const view = mount(original)
    open()
    const initial = String(
      (screen.getByRole("textbox") as HTMLTextAreaElement).value,
    )
    change(`\n ${initial}\n`)
    expect(screen.getByRole("button", { name: "Guardar texto" })).toBeDisabled()
    fireEvent.submit(
      screen.getByRole("form", { name: "Editar texto de publicación" }),
    )
    expect(fetcher).not.toHaveBeenCalled()
    view.unmount()
  }
})
