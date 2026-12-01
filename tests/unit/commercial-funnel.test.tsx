import { afterEach, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { CommercialFunnel } from "@/components/acquisition/commercial-funnel"
import { acquisitionApi as api } from "@/lib/acquisition-api"

afterEach(() => vi.restoreAllMocks())

const observedFunnel = {
  cycle_id: "cycle-1",
  contacted_unique_prospects: 12,
  contacted_status: "OBSERVED" as const,
  conversations: 2,
  conversations_status: "OBSERVED" as const,
  positive_responses: 1,
  positive_responses_status: "OBSERVED" as const,
  conversation_conversion: 2 / 12,
  conversation_conversion_status: "UNKNOWN_INBOUND_COVERAGE" as const,
  positive_conversion: 1 / 2,
  positive_conversion_status: "OBSERVED" as const,
  replies_observed: 2,
  replies_evidence: "ENGINE_REPLY_LEDGER_OBSERVED" as const,
  interpreted_replies: 2,
  provider_accepted_send_events: 12,
  delivery_evidence: "PROVIDER_ACCEPTED_NOT_INBOX_DELIVERY" as const,
  actionable_bottleneck: "ADVANCE_POSITIVE_CONVERSATIONS" as const,
  funnel_scope: "ENGINE_OUTBOUND_ONLY" as const,
  inbound_coverage_status: "COMPLETE" as const,
  email_channel_approved: false,
  email_grant_current: false,
  new_email_companies: 1,
  new_email_drafts: 0,
  qualified_companies: 0,
}

it("shows sparse observed stages, unknown downstream outcomes, and routes its next action", async () => {
  vi.spyOn(api, "commercialFunnel").mockResolvedValue({
    schemaVersion: "1",
    funnel: observedFunnel,
  })
  const navigate = vi.fn()
  render(
    <CommercialFunnel cycleId="cycle-1" locale="en" onNavigate={navigate} />,
  )
  expect(await screen.findByText("1")).toBeVisible()
  expect(
    screen.getByText("Companies qualified in HubSpot").parentElement,
  ).toHaveTextContent("0")
  expect(screen.getAllByText("Not measured")).toHaveLength(3)
  expect(screen.getByText(/Small sample:/)).toBeVisible()
  expect(
    screen.getByText(/Observed lower-bound rate \(coverage unverified\)/),
  ).toBeVisible()
  expect(screen.getByText(/permission prerequisite is missing/i)).toBeVisible()
  fireEvent.click(screen.getByRole("button", { name: "Open opportunities" }))
  expect(navigate).toHaveBeenCalledWith("Opportunities")
  fireEvent.click(screen.getByRole("button", { name: "Review intake" }))
  expect(navigate).toHaveBeenCalledWith("Exploration")
})

it("keeps unknown counts distinct from observed zero and validates hypothetical volume", async () => {
  vi.spyOn(api, "commercialFunnel").mockResolvedValue({
    schemaVersion: "1",
    funnel: {
      ...observedFunnel,
      contacted_unique_prospects: null,
      contacted_status: "UNKNOWN",
      positive_responses: null,
      positive_responses_status: "UNKNOWN",
      positive_conversion: null,
      positive_conversion_status: "UNKNOWN",
      inbound_coverage_status: "UNKNOWN_INBOUND_COVERAGE",
      actionable_bottleneck: "UNKNOWN",
    },
  })
  render(
    <CommercialFunnel cycleId="cycle-1" locale="es" onNavigate={vi.fn()} />,
  )
  expect(await screen.findAllByText("Desconocido")).toHaveLength(2)
  expect(screen.getByText("Verificar cobertura de respuestas")).toBeVisible()
  fireEvent.click(screen.getByText("Explorar un escenario hipotético"))
  const volume = screen.getByLabelText("Contactos hipotéticos")
  fireEvent.change(volume, { target: { value: "0" } })
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "volumen entero entre 1 y 100",
    ),
  )
})

it("routes an empty draft queue to exploration and models one thousand prospects", async () => {
  vi.spyOn(api, "commercialFunnel").mockResolvedValue({
    schemaVersion: "1",
    funnel: {
      ...observedFunnel,
      conversations: 0,
      positive_responses: 0,
      inbound_coverage_status: "UNKNOWN_INBOUND_COVERAGE",
    },
  })
  const navigate = vi.fn()
  render(
    <CommercialFunnel cycleId="cycle-1" locale="en" onNavigate={navigate} />,
  )
  fireEvent.click(
    await screen.findByRole("button", { name: "Open exploration" }),
  )
  expect(navigate).toHaveBeenCalledWith("Exploration")
  fireEvent.change(screen.getByLabelText("Hypothetical contacts"), {
    target: { value: "1000" },
  })
  fireEvent.change(screen.getByLabelText("Assumed rate per contact"), {
    target: { value: "0.001" },
  })
  expect(screen.getByText(/Hypothetical chance/)).toHaveTextContent("63.2%")
})
