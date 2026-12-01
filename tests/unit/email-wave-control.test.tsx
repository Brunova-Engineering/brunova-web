import { render, screen, fireEvent, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { EmailWaveControl } from "@/components/acquisition/email-wave-control"
import { acquisitionApi as api, type PortalSession } from "@/lib/acquisition-api"

afterEach(()=>vi.restoreAllMocks())
const session={actor:{capabilities:["MANAGE_CYCLE"]},csrfToken:"csrf"} as PortalSession
const active={id:"wave-1",current:true,used:6,remaining:6,state:"OBSERVATION",nextEligibleAt:"2026-12-03T23:00:00Z",expiresAt:"2026-12-31T23:00:00Z",revokedAt:null}

it("reads back the bounded standing approval and pauses only that policy",async()=>{
  const read=vi.spyOn(api,"emailWaves").mockResolvedValue({policy:null})
  vi.spyOn(api,"candidateContactChannelPolicy").mockResolvedValue({cycleId:"c",revisions:[],
    baseline:{mandateId:"m",current:true,policyHash:"hash",allowedChannels:["EMAIL"]}})
  const enable=vi.spyOn(api,"enableEmailWaves").mockImplementation(async()=>{read.mockResolvedValue({policy:active});return {status:"recorded"}})
  const stop=vi.spyOn(api,"stopEmailWaves").mockImplementation(async()=>{read.mockResolvedValue({policy:{...active,current:false}});return {status:"revoked"}})
  render(<EmailWaveControl cycleId="c" locale="es" session={session}/>)
  await screen.findByText("Envío por tandas desactivado")
  fireEvent.click(screen.getByRole("button",{name:"Autorizar tandas por 30 días"}))
  expect(await screen.findByText(/6 lugares disponibles/)).toBeVisible()
  expect(screen.getByText(/Observando respuestas de la tanda anterior/)).toHaveTextContent("Disponible desde")
  expect(enable.mock.calls[0]?.[0]).toMatchObject({cycleId:"c",expectedMandateId:"m",expectedPolicyHash:"hash"})
  fireEvent.click(screen.getByRole("button",{name:"Pausar envíos por tandas"}))
  await waitFor(()=>expect(stop).toHaveBeenCalledWith("wave-1",expect.any(String),"csrf"))
  expect(await screen.findByText("Envío por tandas desactivado")).toBeVisible()
})
