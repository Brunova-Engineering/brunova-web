import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { CommercialFunnel } from "@/components/acquisition/commercial-funnel"
import { acquisitionApi as api } from "@/lib/acquisition-api"

afterEach(() => vi.restoreAllMocks())
beforeEach(() => {
  vi.spyOn(api,"commercialRevenueTraces").mockResolvedValue({truncated:false,items:[]})
})
const session = {authenticated:true as const,actor:{email:"viewer@brunova.mx",capabilities:["VIEW_ACQUISITION"]},csrfToken:"csrf",expiresAt:"2030-01-01T00:00:00Z"}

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
    <CommercialFunnel cycleId="cycle-1" locale="en" session={session} onNavigate={navigate} />,
  )
  expect(await screen.findByText("1")).toBeVisible()
  expect(
    screen.getByText("Companies qualified in HubSpot").parentElement,
  ).toHaveTextContent("0")
  expect(screen.getAllByText("Not measured")).toHaveLength(1)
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
    <CommercialFunnel cycleId="cycle-1" locale="es" session={session} onNavigate={vi.fn()} />,
  )
  expect(await screen.findAllByText("Desconocido")).toHaveLength(4)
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
    <CommercialFunnel cycleId="cycle-1" locale="en" session={session} onNavigate={navigate} />,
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

it("shows company reply, confirmed qualification mapping, and attested revenue stages",async()=>{
  vi.spyOn(api,"commercialRevenueTraces").mockResolvedValue({truncated:false,items:[{
    companyId:"company-1",companyName:"Fixture Foods",outboundAttemptCount:1,contactChannels:["EMAIL"],intentRefs:["intent-2"],providerReceiptRefs:["provider-send-1"],contactEvidenceUrls:["https://fixture.example/contact"],replyId:"reply-7",intentId:"intent-2",channel:"EMAIL",
    receivedAt:"2026-11-30T12:00:00.000Z",replyClassification:"POSITIVE",interestSummary:"Requested a buyer discussion.",
    qualifiedProviderCompanyId:"98765",qualificationConfirmedAt:"2026-11-30T13:00:00.000Z",
    wonAttestationId:null,wonAmount:null,wonCurrency:null,wonEvidenceUrl:null,wonEvidenceNote:null,wonAttestedAt:null,
    collectedAmount:null,collectionStage:"UNKNOWN",receiptRefs:[],receiptEvidenceUrls:[],receiptAttestedAt:null,
  },{
    companyId:"company-2",companyName:"Fixture Logistics",outboundAttemptCount:2,contactChannels:["EMAIL","WHATSAPP"],intentRefs:["intent-a","intent-b"],providerReceiptRefs:["send-a","send-b"],contactEvidenceUrls:["https://fixture.example/logistics"],
    replyId:null,intentId:null,channel:null,receivedAt:null,replyClassification:null,interestSummary:null,
    qualifiedProviderCompanyId:null,qualificationConfirmedAt:null,wonAttestationId:null,wonAmount:null,wonCurrency:null,
    wonEvidenceUrl:null,wonEvidenceNote:null,wonAttestedAt:null,collectedAmount:null,collectionStage:"UNKNOWN",
    receiptRefs:[],receiptEvidenceUrls:[],receiptAttestedAt:null,
  }]})
  vi.spyOn(api,"commercialFunnel").mockResolvedValue({schemaVersion:"1",funnel:observedFunnel})
  const operatorSession={...session,actor:{...session.actor,capabilities:["VIEW_ACQUISITION","MANAGE_CRM_BOUNDARY"]}}
  render(<CommercialFunnel cycleId="cycle-1" locale="en" session={operatorSession} onNavigate={vi.fn()}/>)
  expect(await screen.findByRole("heading",{name:"Fixture Foods"})).toBeVisible()
  expect(screen.getByRole("heading",{name:"Fixture Logistics"})).toBeVisible()
  expect(screen.getByText(/Confirmed · CRM company 98765/)).toBeVisible()
  expect(screen.getAllByText(/Unknown · no won attestation/)).toHaveLength(2)
  expect(screen.getByText(/Unknown; no reply in Engine ledger/)).toBeVisible()
  fireEvent.click(screen.getByText("Record verified won deal"))
  expect(screen.getByLabelText("Confirmed amount")).toBeVisible()
  const fetchMock=vi.spyOn(global,"fetch").mockResolvedValue({ok:true} as Response)
  fireEvent.change(screen.getByLabelText("Confirmed amount"),{target:{value:"1500"}})
  fireEvent.change(screen.getByLabelText("HTTPS evidence link"),{target:{value:"https://evidence.example/contract"}})
  fireEvent.change(screen.getByLabelText("What you verified"),{target:{value:"Reviewed the signed agreement and confirmed the won status."}})
  fireEvent.click(screen.getByRole("button",{name:"Save attestation"}))
  await waitFor(()=>expect(fetchMock).toHaveBeenCalled())
  const [url,request]=fetchMock.mock.calls[0]!
  expect(url).toBe("/api/acquisition/v1/commercial-revenue/confirmed-win")
  const payload=JSON.parse(String(request?.body))
  expect(payload).toMatchObject({cycleId:"cycle-1",companyId:"company-1",replyId:"reply-7",amount:"1500",currency:"MXN"})
})
