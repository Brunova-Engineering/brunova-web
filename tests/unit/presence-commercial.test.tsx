import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { CommercialResults } from "@/components/presence/commercial-results"
import { PresenceWorkPlan, workSteps } from "@/components/presence/work-plan"
const session = {
  authenticated: true as const,
  csrfToken: "synthetic",
  expiresAt: "later",
  actor: {
    email: "test@example.invalid",
    capabilities: ["VIEW_ACQUISITION", "MANAGE_PRESENCE"],
  },
}
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
it("persists the buyer, offer, weekly limit, selected channels and visual requirement", async () => {
  const brief = {
    audience: "Finanzas",
    offer: "Diagnóstico",
    objective: "Solicitar llamada",
    channels: ["LINKEDIN", "INSTAGRAM"],
    weeklyTarget: 2,
    requireVisual: false,
  }
  const fetcher = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }))
  vi.stubGlobal("fetch", fetcher)
  render(
    <PresenceWorkPlan
      locale="es"
      plan={{
        version: 4,
        brief,
        order: workSteps.map((s) => s.key),
        actor: null,
        updatedAt: null,
      }}
      csrf="example"
      canManage
      onSaved={async () => {}}
    />,
  )
  fireEvent.change(screen.getByLabelText("¿A quién queremos llegar?"), {
    target: { value: "Tesorería" },
  })
  fireEvent.change(screen.getByLabelText("¿Qué ofrecemos?"), {
    target: { value: "Revisión de cobros" },
  })
  fireEvent.click(screen.getByLabelText("INSTAGRAM"))
  fireEvent.click(screen.getByLabelText("Exigir material visual para publicar"))
  fireEvent.change(
    screen.getByLabelText("Máximo de piezas nuevas cada siete días"),
    { target: { value: 4 } },
  )
  fireEvent.click(
    screen.getByRole("button", { name: "Guardar dirección creativa" }),
  )
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1))
  expect(JSON.parse(fetcher.mock.calls[0]![1].body)).toMatchObject({
    expectedVersion: 4,
    brief: {
      audience: "Tesorería",
      offer: "Revisión de cobros",
      weeklyTarget: 4,
      channels: ["LINKEDIN"],
      requireVisual: true,
    },
  })
})
it("accepts a decimal amount as typed and reuses the command after network failure", async () => {
  const record = {
    attribution_id: "a",
    draft_id: "p",
    interaction_id: "i",
    account_id: "acc",
    deal_attestation_id: "won",
    deal_currency: "MXN",
    deal_amount: "1600",
    next_action: "AWAITING_HUMAN_RECEIPT",
  }
  const posts: Record<string, unknown>[] = []
  const fetcher = vi.fn(async (url: string, req?: RequestInit) => {
    if (req?.method === "POST") {
      posts.push(JSON.parse(String(req.body)))
      if (posts.length === 1) throw Error("Desconectado")
      return Response.json({ status: "RECORDED" })
    }
    if (url.endsWith("/attributions")) return Response.json({ items: [record] })
    if (url.endsWith("/opportunities"))
      return Response.json({
        items: [
          {
            account_id: "acc",
            cycle_id: "cycle",
            display_name: "Cuenta de prueba",
          },
        ],
      })
    return Response.json({
      summary: {
        attributed_interactions: 1,
        human_attested_won: 1,
        attested_collected_by_currency: {},
      },
    })
  })
  vi.stubGlobal("fetch", fetcher)
  render(
    <CommercialResults session={session} es drafts={[]} interactions={[]} />,
  )
  await screen.findByText("Cuenta de prueba")
  fireEvent.change(screen.getByLabelText("Folio único del comprobante"), {
    target: { value: "TEST-REF-01" },
  })
  fireEvent.change(screen.getByLabelText("Importe"), {
    target: { value: "123.45" },
  })
  fireEvent.change(screen.getByLabelText("Enlace al comprobante"), {
    target: { value: "https://example.invalid/receipt" },
  })
  fireEvent.change(screen.getByLabelText("Qué verificaste"), {
    target: { value: "Comprobante de prueba contrastado" },
  })
  const form = screen.getByLabelText("Importe").closest("form")!
  fireEvent.submit(form)
  await screen.findByRole("alert")
  fireEvent.submit(form)
  await screen.findByText("Registro guardado.")
  expect(posts).toHaveLength(2)
  expect(posts[0]).toEqual(posts[1])
  expect(posts[0]).toMatchObject({
    amount: "123.45",
    currency: "MXN",
    dealAttestationId: "won",
  })
})

it("uses outcomes from comparable published pieces and preserves the current target", async () => {
  const { recommendPiece } =
    await import("@/components/presence/recommendation")
  const idea = {
    id: "i",
    audience: "Finanzas",
    offer: "Diagnóstico",
    origin: "DEV01_HQ",
    plan_version: 3,
  }
  const other = { ...idea, id: "j", origin: "JORGE" }
  const pieces = ["a", "b", "prior1", "prior2"].map((id, index) => ({
    id,
    idea_id: id === "a" ? "j" : "i",
    platform: "LINKEDIN",
    status: index < 2 ? "IN_REVIEW" : "PUBLISHED",
    created_at: String(index),
  }))
  const outcomes = ["prior1", "prior2"].map((draft_id) => ({
    draft_id,
    attributed_interactions: 1,
    human_attested_won: 1,
    attested_collected_by_currency: { MXN: "100.00" },
  }))
  expect(
    recommendPiece(pieces, [idea, other], [], ["LINKEDIN"], 3, new Set())?.piece
      .id,
  ).toBe("a")
  expect(
    recommendPiece(pieces, [idea, other], outcomes, ["LINKEDIN"], 3, new Set())
      ?.piece.id,
  ).toBe("b")
  expect(
    recommendPiece(pieces, [idea, other], outcomes, ["FACEBOOK"], 3, new Set()),
  ).toBeUndefined()
})
