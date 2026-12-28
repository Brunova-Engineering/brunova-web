import { beforeEach, describe, it, expect, vi } from "vitest"
import { render, screen, fireEvent, waitFor } from "@testing-library/react"
import { CompositionWorkshop } from "@/components/presence/composition"
import type { Composition, Script } from "@/lib/presence-composition"
vi.mock("@/components/presence/use-editorial-memory", () => ({
  useEditorialMemory: (_section: string, channel: string) => ({
    memory: {
      version: 4,
      fields: {
        objective: "Objetivo aprobado para " + channel,
        audience: "Responsables de operaciones",
      },
    },
    status: "shared",
  }),
}))
vi.mock("@/components/presence/floating-editorial", () => ({
  FloatingEditorial: ({ channel }: { channel: string }) => (
    <output data-testid="brio-channel">{channel}</output>
  ),
}))
const id = "11111111-1111-4111-8111-111111111111"
const script: Script = {
  title: "Una pregunta que costaba tres búsquedas",
  premise: "La historia parte de un cotejo documentado.",
  aha: "El problema era el recorrido.",
  ending: "Miremos el recorrido completo.",
  relationship: {
    project: "Cotejo verificado",
    topic: "Sin tema forzado",
    format: "Apertura directa",
  },
  scenes: [
    {
      id: "s1",
      title: "La pregunta",
      visual: "Pantalla de demostración",
      spoken: "¿Dónde está el dato?",
      onScreen: "Una pregunta",
      seconds: 8,
      shot: "SCREEN",
      voice: "VOICE_MODEL",
      requestId: "r2",
      sourceId: id,
    },
    {
      id: "s2",
      title: "El recorrido",
      visual: "Diagrama",
      spoken: "Tres búsquedas.",
      onScreen: "El recorrido",
      seconds: 8,
      shot: "GRAPHIC",
      voice: "VOICE_MODEL",
      requestId: null,
      sourceId: null,
    },
    {
      id: "s3",
      title: "El clic",
      visual: "Diagrama simple",
      spoken: "Ahora vemos el recorrido.",
      onScreen: "El clic",
      seconds: 8,
      shot: "GRAPHIC",
      voice: "VOICE_MODEL",
      requestId: null,
      sourceId: null,
    },
  ],
  requests: [
    {
      id: "r1",
      kind: "CONFIRMATION",
      title: "Confirma la experiencia",
      why: "No inventar recuerdos",
      instructions: "Cuéntanos qué pasó realmente.",
      location: "",
      equipment: "",
      framing: "",
      seconds: 0,
      alternative: "Reescribir la situación",
    },
    {
      id: "r2",
      kind: "RECORDING",
      title: "Una toma de pantalla",
      why: "Mostrar el recorrido",
      instructions: "Graba sólo la ventana con datos de demostración.",
      location: "Escritorio",
      equipment: "Mac",
      framing: "Pantalla completa",
      seconds: 10,
      alternative: "Una captura explicada",
    },
  ],
}
const item: Composition = {
  id,
  version: 1,
  createdAt: "2026-12-28T00:00:00Z",
  updatedAt: "2026-12-28T00:00:00Z",
  status: "PROPOSAL",
  script,
  brief: {
    platform: "LINKEDIN",
    idea: "",
    direction: { objective: "Objetivo aprobado", audience: "Operaciones" },
    directionVersion: 4,
    references: [],
    sources: [],
  },
  model: "fixture",
  answers: {},
  attachments: [],
  scriptApproved: false,
  narrationApproved: false,
  bundle: null,
}
let records: Composition[], fetcher: ReturnType<typeof vi.fn>
beforeEach(() => {
  localStorage.clear()
  records = []
  fetcher = vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === "POST") {
      const body = JSON.parse(init.body as string)
      return Response.json({
        item:
          body.action === "accept"
            ? { ...item, status: "NEEDS_HUMAN", version: 2 }
            : item,
      })
    }
    return Response.json({
      items: records,
      sources: [
        {
          id,
          title: "Proyecto comprobado",
          track: "PROJECT",
          scope: "BRUNOVA",
          evidence: "Dato observado",
          platform: null,
          classification: "SOURCE_CHECKED",
          url: "https://example.test/original",
          observedAt: null,
        },
      ],
      configured: true,
    })
  })
  vi.stubGlobal("fetch", fetcher)
})
describe("Composición presentation and human actions", () => {
  it("uses saved direction and selected real project, then asks for explicit proposal acceptance", async () => {
    render(<CompositionWorkshop />)
    await screen.findByRole("button", { name: "Proponer historia" })
    expect(
      screen.getByRole("heading", { name: "Objetivo aprobado para LinkedIn" }),
    ).toBeVisible()
    fireEvent.click(screen.getByRole("button", { name: "Proponer historia" }))
    await screen.findByRole("heading", { name: item.script.title })
    expect(
      screen.getByRole("button", { name: "Trabajar esta historia" }),
    ).toBeEnabled()
    expect(
      screen.getByLabelText("Adjuntar material: Una toma de pantalla"),
    ).toBeDisabled()
    const payload = JSON.parse(
      fetcher.mock.calls.find((c) => c[1]?.method === "POST")![1].body,
    )
    expect(payload.projectId).toBe(id)
    expect(payload.autoConnect).toBe(true)
    expect(
      fetcher.mock.calls.filter((c) => c[1]?.method === "POST"),
    ).toHaveLength(1)
  })
  it("shows the missing human input and blocks production until evidence and voice text are approved", async () => {
    records = [item]
    render(<CompositionWorkshop />)
    fireEvent.click(
      await screen.findByRole("button", { name: "Trabajar esta historia" }),
    )
    await screen.findByRole("button", { name: "Editar guion" })
    expect(
      screen.getByRole("button", { name: "Dejar lista para Producción" }),
    ).toBeDisabled()
    expect(
      screen.getByLabelText("Adjuntar material: Una toma de pantalla"),
    ).toBeEnabled()
    expect(screen.getByLabelText("Lo que pasó realmente")).toBeEnabled()
    expect(screen.getByText("EL MOMENTO AHA")).toBeVisible()
  })
  it("keeps a typed idea per channel and updates Brío to that channel", async () => {
    render(<CompositionWorkshop />)
    const field = await screen.findByLabelText(/Tu idea o el detalle/)
    fireEvent.change(field, {
      target: { value: "Una observación personal que todavía no envío" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Instagram" }))
    expect(screen.getByTestId("brio-channel")).toHaveTextContent("Instagram")
    expect(screen.getByLabelText(/Tu idea o el detalle/)).toHaveValue("")
    fireEvent.click(screen.getByRole("button", { name: "LinkedIn" }))
    expect(screen.getByLabelText(/Tu idea o el detalle/)).toHaveValue(
      "Una observación personal que todavía no envío",
    )
  })
  it("a ready package is a script/material handoff, not a publication or generated voice", async () => {
    records = [
      {
        ...item,
        status: "READY",
        bundle: "package.json",
        answers: {
          r1: { status: "DONE", text: "Experiencia confirmada" },
          r2: { status: "DONE", text: "Material listo" },
        },
        attachments: [
          {
            id: "asset-fixture",
            requestId: "r2",
            name: "demo.png",
            size: 100,
            file: "demo.bin",
            mime: "image/png",
          },
        ],
        scriptApproved: true,
        narrationApproved: true,
      },
    ]
    render(<CompositionWorkshop />)
    const link = await screen.findByRole("link", {
      name: "Descargar paquete de producción",
    })
    expect(link).toHaveAttribute(
      "href",
      "/api/presence-composition?bundle=" + id,
    )
    expect(screen.getByText(/La narración aún no se ha generado/)).toBeVisible()
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Publicar" }),
      ).not.toBeInTheDocument(),
    )
  })
})
