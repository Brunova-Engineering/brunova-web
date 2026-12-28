import { fireEvent, render, screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  Exploration,
  radarTrack,
  projectScope,
  type Finding,
} from "@/components/presence/exploration"
vi.mock("@/components/presence/use-editorial-memory", () => ({
  useEditorialMemory: (_section: string, channel: string) => ({
    memory: { fields: { objective: `Objetivo guardado de ${channel}` } },
    status: "shared",
  }),
}))
vi.mock("@/components/presence/floating-editorial", () => ({
  FloatingEditorial: ({
    channel,
    context,
  }: {
    channel: string
    context: unknown
  }) => (
    <output data-testid="context">
      {JSON.stringify({ channel, context })}
    </output>
  ),
}))
const base = {
  angle: "Una observación útil para resolver un problema concreto.",
  source_note: "Contexto original",
  status: "BACKLOG",
  created_at: "2026-12-10T12:00:00Z",
  source_url: "https://example.com/original",
}
const items: Finding[] = [
  {
    ...base,
    id: "hq",
    title: "Integración del proyecto HQ",
    origin: "DEV01_HQ",
  },
  {
    ...base,
    id: "personal",
    title: "Producto propio",
    origin: "JORGE",
    evidence: "Brunia/docs/CONTROL_IA.md: entrega personal verificada",
  },
  {
    ...base,
    id: "other",
    title: "Proyecto de otra empresa",
    research_track: "PROJECT",
    project_scope: "BRUNOVA",
    company: "Nueva empresa",
  },
  {
    ...base,
    id: "topic",
    platform: "LINKEDIN",
    title: "Tema de servicios",
    research_track: "SERVICE_TREND",
    trend_signal: "Señal observada",
    observed_at: new Date(Date.now() - 3600000).toISOString(),
  },
  {
    ...base,
    id: "format",
    title: "Formato de Instagram",
    research_track: "CHANNEL_TREND",
    platform: "INSTAGRAM",
    trend_signal: "Señal de formato",
    observed_at: new Date(Date.now() - 3600000).toISOString(),
  },
  { ...base, id: "legacy", title: "Lectura antigua" },
]
beforeEach(() => localStorage.clear())
function view(
  records: Finding[] = items,
  options: Partial<
    Pick<
      Parameters<typeof Exploration>[0],
      | "schedule"
      | "loading"
      | "researching"
      | "researchScope"
      | "researchPaused"
      | "sampleFrames"
      | "incomplete"
    >
  > = {},
) {
  const interest = vi.fn().mockResolvedValue(true)
  render(
    <Exploration
      locale="es"
      items={records}
      activePlatforms={["LINKEDIN", "INSTAGRAM"]}
      loading={false}
      busy={false}
      archived={false}
      canManage
      onArchived={vi.fn()}
      onInterest={interest}
      recovery={() => null}
      intake={<p>Añadir pista</p>}
      more={null}
      onDirection={vi.fn()}
      onAdapt={vi.fn()}
      {...options}
    />,
  )
  return { interest }
}
describe("Radar", () => {
  it("does not flash a previous run's findings or complete counts while refreshing the view", () => {
    localStorage.setItem("presence:radar-track", "formats")
    localStorage.setItem("presence:last-direction-channel", "INSTAGRAM")
    view(items, {
      loading: true,
      researching: true,
      sampleFrames: [
        { key: "INSTAGRAM:CHANNEL_TREND", current: 10, baseline: 10 },
      ],
    })
    expect(screen.getByText("Cargando…")).toBeInTheDocument()
    expect(
      screen.queryByRole("heading", { name: "Formato de Instagram" }),
    ).not.toBeInTheDocument()
    expect(screen.queryByText(/Actuales: 10 de 10/)).not.toBeInTheDocument()
    expect(screen.getByTestId("context")).toHaveTextContent(
      '"visibleItemCount":0',
    )
  })
  it("separates Brunova, personal projects and companies, and sends only visible findings to Brío", () => {
    view()
    expect(
      screen.getByRole("heading", { name: "Integración del proyecto HQ" }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("heading", { name: "Producto propio" }),
    ).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Nueva empresa" }))
    expect(
      screen.getByRole("heading", { name: "Proyecto de otra empresa" }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("heading", { name: "Integración del proyecto HQ" }),
    ).not.toBeInTheDocument()
    expect(screen.getByTestId("context")).toHaveTextContent(
      '"visibleItemCount":1',
    )
    fireEvent.click(screen.getByRole("button", { name: "Personal" }))
    expect(
      screen.getByRole("heading", { name: "Producto propio" }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("heading", { name: "Proyecto de otra empresa" }),
    ).not.toBeInTheDocument()
    expect(localStorage.getItem("presence:radar-project")).toBe("PERSONAL")
  })
  it("separates topic trends from per-channel formats and retains Rumbo context", () => {
    view()
    fireEvent.click(screen.getByRole("button", { name: /Temas en tendencia/ }))
    expect(
      screen.getByRole("heading", { name: "Tema de servicios" }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("heading", { name: "Formato de Instagram" }),
    ).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: /Tendencias por red/ }))
    expect(
      screen.getByRole("heading", {
        name: "Todavía no hay evidencia suficiente de LinkedIn",
      }),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Instagram" }))
    expect(
      screen.getByRole("heading", { name: "Formato de Instagram" }),
    ).toBeInTheDocument()
    expect(screen.getByTestId("context")).toHaveTextContent(
      '"channel":"Instagram"',
    )
    expect(screen.getByTestId("context")).toHaveTextContent(
      "Objetivo guardado de Instagram",
    )
  })
  it("keeps full evidence behind details and uses the existing persistent interest command", () => {
    const { interest } = view()
    fireEvent.click(screen.getAllByRole("button", { name: "Me interesa" })[0]!)
    expect(interest).toHaveBeenCalledWith(items[0], "HIGH")
    const card = screen
      .getByRole("heading", { name: "Integración del proyecto HQ" })
      .closest("article")!
    expect(within(card).getByText("Contexto original")).not.toBeVisible()
    fireEvent.click(within(card).getByText("Ver detalle"))
    expect(within(card).getByText("Contexto original")).toBeVisible()
  })
  it("does not present historical links, expired, future or unproven observations as trends", () => {
    const now = Date.now()
    expect(radarTrack(items[5]!, now)).toBe("saved")
    expect(
      radarTrack(
        {
          ...items[3]!,
          observed_at: new Date(now - 8 * 86400000).toISOString(),
        },
        now,
      ),
    ).toBe("saved")
    expect(
      radarTrack(
        { ...items[3]!, observed_at: new Date(now + 86400000).toISOString() },
        now,
      ),
    ).toBe("saved")
    expect(radarTrack({ ...items[3]!, trend_signal: "" }, now)).toBe("saved")
    expect(
      radarTrack({ ...items[3]!, source_url: "javascript:alert(1)" }, now),
    ).toBe("saved")
    expect(projectScope({ ...items[0]!, project_scope: "PERSONAL" })).toBe(
      "PERSONAL",
    )
  })
})

it("shows verified private source excerpts without claiming the source is missing or exposing a broken internal link", () => {
  view([
    {
      ...items[0]!,
      source_url: "workspace://hq/document",
      sources: [
        {
          url: "workspace://hq/document",
          title: "Arquitectura vigente",
          excerpt: "El sistema valida antes de registrar el pago.",
          observedAt: new Date().toISOString(),
        },
      ],
    },
  ])
  const disclosure = screen.getByText("Ver detalle").closest("details")!
  fireEvent.click(screen.getByText("Ver detalle"))
  expect(
    within(disclosure).getByText("Documento interno · lectura verificada"),
  ).toBeInTheDocument()
  expect(
    within(disclosure).getByText(
      "El sistema valida antes de registrar el pago.",
    ),
  ).toBeInTheDocument()
  expect(
    within(disclosure).queryByText("Todavía falta una fuente."),
  ).not.toBeInTheDocument()
  expect(within(disclosure).queryByRole("link")).not.toBeInTheDocument()
})

it("shows only the filters relevant to each research line and never assigns a shared topic to every network", () => {
  view([
    ...items,
    {
      ...items[3]!,
      id: "unassigned",
      title: "Interés fuera de redes",
      platform: undefined,
    },
    {
      ...items[3]!,
      id: "instagram-topic",
      title: "Tema nativo Instagram",
      platform: "INSTAGRAM",
    },
  ])
  expect(
    screen.queryByRole("group", { name: "Red social" }),
  ).not.toBeInTheDocument()
  expect(
    screen.getByRole("group", { name: "Proyectos de" }),
  ).toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: /Temas en tendencia/ }))
  expect(screen.getByRole("group", { name: "Red social" })).toBeInTheDocument()
  expect(
    screen.queryByRole("group", { name: "Proyectos de" }),
  ).not.toBeInTheDocument()
  expect(
    screen.getByRole("heading", { name: "Tema de servicios" }),
  ).toBeInTheDocument()
  expect(
    screen.queryByRole("heading", { name: "Tema nativo Instagram" }),
  ).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: "Instagram" }))
  expect(
    screen.queryByRole("heading", { name: "Tema de servicios" }),
  ).not.toBeInTheDocument()
  expect(
    screen.getByRole("heading", { name: "Tema nativo Instagram" }),
  ).toBeInTheDocument()
  const unassigned = screen
    .getByText("1 tema sin verificar por red")
    .closest("details")!
  expect(
    within(unassigned).getByRole("heading", {
      name: "Interés fuera de redes",
      hidden: true,
    }),
  ).not.toBeVisible()
  fireEvent.click(screen.getByRole("button", { name: /Proyectos/ }))
  expect(
    screen.queryByRole("group", { name: "Red social" }),
  ).not.toBeInTheDocument()
  expect(
    screen.getByRole("group", { name: "Proyectos de" }),
  ).toBeInTheDocument()
  expect(screen.getByTestId("context")).toHaveTextContent(
    '"channel":"Proyectos"',
  )
})

it("keeps previously collected but unqualified observations out of qualified network results", () => {
  expect(radarTrack({ ...items[4]!, quality_state: "NEEDS_REVIEW" })).toBe(
    "saved",
  )
})

it("keeps sourced references out of project filters and never labels an undated case as a confirmed trend", () => {
  const reference: Finding = {
    ...items[4]!,
    id: "bounded-case",
    title: "Caso operativo con fuente",
    quality_state: "REFERENCE_ONLY",
    qualification: {
      version: 2,
      level: "REFERENCE_ONLY",
      brunovaRelevance: "Documenta la conciliación entre sistemas.",
      audienceFit: "Responsables de operaciones.",
      market: "MX_LATAM",
      basis: "NATIVE_INTEREST",
      evidence: [{ url: base.source_url, dateLabel: null, metric: null }],
    },
    sources: [
      {
        url: base.source_url,
        title: "Fuente del caso",
        excerpt: "Conciliación de registros.",
        observedAt: new Date().toISOString(),
      },
    ],
  }
  view([reference])
  expect(
    screen.queryByRole("heading", { name: "Caso operativo con fuente" }),
  ).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: /Tendencias por red/ }))
  fireEvent.click(screen.getByRole("button", { name: "Instagram" }))
  expect(
    screen.getByRole("heading", { name: "Caso operativo con fuente" }),
  ).toBeVisible()
  expect(
    screen.getByText("Caso con fuente · tendencia sin comprobar"),
  ).toBeVisible()
  fireEvent.click(screen.getByText("Ver detalle"))
  expect(screen.getByText("Fecha no visible")).toBeVisible()
})

it("links an empty topic scope to actual format evidence from the same network without relabelling it a trend", () => {
  const reference: Finding = {
    ...items[4]!,
    id: "actual-format",
    title: "Formato observado con fuente",
    quality_state: "REFERENCE_ONLY",
  }
  view([reference])
  fireEvent.click(screen.getByRole("button", { name: /Temas en tendencia/ }))
  expect(
    screen.queryByRole("button", { name: "Ver formatos encontrados" }),
  ).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: "Instagram" }))
  fireEvent.click(
    screen.getByRole("button", { name: "Ver formatos encontrados" }),
  )
  expect(
    screen.getByRole("heading", { name: "Formato observado con fuente" }),
  ).toBeVisible()
  expect(
    screen.queryByRole("group", { name: "Proyectos de" }),
  ).not.toBeInTheDocument()
})

it("applies interest and used-up views to sourced references as well as main cards", () => {
  const reference: Finding = {
    ...items[3]!,
    quality_state: "REFERENCE_ONLY",
    id: "ref-high",
    title: "Referencia elegida",
    priority: "HIGH",
  }
  view([
    reference,
    {
      ...reference,
      id: "ref-normal",
      title: "Referencia sin elegir",
      priority: "NORMAL",
    },
    {
      ...reference,
      id: "ref-used",
      title: "Referencia aprovechada",
      usage_state: "EXHAUSTED",
    },
  ])
  fireEvent.click(screen.getByRole("button", { name: /Temas en tendencia/ }))
  fireEvent.click(screen.getByRole("button", { name: "Me interesan" }))
  expect(
    screen.getByRole("heading", { name: "Referencia elegida" }),
  ).toBeVisible()
  expect(
    screen.queryByRole("heading", { name: "Referencia sin elegir" }),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole("heading", { name: "Referencia aprovechada" }),
  ).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: "Ya aprovechados" }))
  expect(screen.getByRole("button", { name: "Me interesan" })).toHaveAttribute(
    "aria-pressed",
    "false",
  )
  expect(
    screen.getByRole("heading", { name: "Referencia aprovechada" }),
  ).toBeVisible()
  expect(
    screen.queryByRole("heading", { name: "Referencia elegida" }),
  ).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: "Todos" }))
  expect(
    screen.getByRole("heading", { name: "Referencia sin elegir" }),
  ).toBeVisible()
  expect(
    screen.queryByRole("heading", { name: "Referencia aprovechada" }),
  ).not.toBeInTheDocument()
})

it("shows actual sampling progress only for the selected network and research line, without presenting it as findings", async () => {
  view(items, {
    researching: true,
    researchScope: "TRENDS",
    sampleFrames: [
      { key: "LINKEDIN:SERVICE_TREND", current: 2, baseline: 1 },
      { key: "LINKEDIN:CHANNEL_TREND", current: 4, baseline: 3 },
    ],
  })
  expect(
    screen.queryByRole("status", { name: "Avance de la investigación" }),
  ).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: /Temas en tendencia/ }))
  expect(
    screen.getByRole("status", { name: "Avance de la investigación" }),
  ).toHaveTextContent("Actuales: 2 de 10 · Anteriores: 1 de 10")
  fireEvent.click(screen.getByRole("button", { name: /Tendencias por red/ }))
  expect(
    screen.getByRole("status", { name: "Avance de la investigación" }),
  ).toHaveTextContent("Actuales: 4 de 10 · Anteriores: 3 de 10")
  fireEvent.click(screen.getByRole("button", { name: "Instagram" }))
  expect(
    screen.getByRole("status", { name: "Avance de la investigación" }),
  ).toHaveTextContent("Buscando fuentes verificables de Instagram")
  expect(
    screen.getByRole("status", { name: "Avance de la investigación" }),
  ).not.toHaveTextContent("4 de 10")
})

it("reports a paused real research run without claiming to be searching", () => {
  view(items, {
    researching: true,
    researchScope: "TRENDS",
    researchPaused: true,
  })
  fireEvent.click(screen.getByRole("button", { name: /Temas en tendencia/ }))
  expect(
    screen.getByRole("status", { name: "Avance de la investigación" }),
  ).toHaveTextContent("Investigación en pausa")
  expect(
    screen.getByRole("status", { name: "Avance de la investigación" }),
  ).not.toHaveTextContent("Buscando fuentes")
})

it("distinguishes a completed negative comparison from missing samples or a proven trend", () => {
  const item: Finding = {
    ...items[3]!,
    id: "negative-comparison",
    title: "Comparación sin crecimiento",
    quality_state: "REFERENCE_ONLY",
    qualification: {
      version: 3,
      level: "EMERGING_SIGNAL",
      brunovaRelevance: "Discusión operativa observada.",
      audienceFit: "Operaciones.",
      market: "GLOBAL_B2B",
      basis: "NATIVE_INTEREST",
      evidence: [],
    },
    trend_assessment: {
      classification: "EMERGING_SIGNAL",
      adoptionGrowth: 0,
      diffusionChange: 0,
      scope: "OBSERVED_SAMPLE_ONLY",
      reason: "No se observó un aumento en esta muestra.",
      current: {
        sampledPosts: 10,
        matchedPosts: 2,
        adoptionShare: 0.2,
        independentCreators: 2,
        activeDays: 2,
      },
      baseline: {
        sampledPosts: 10,
        matchedPosts: 2,
        adoptionShare: 0.2,
        independentCreators: 2,
      },
    },
  }
  view([item])
  fireEvent.click(screen.getByRole("button", { name: /Temas en tendencia/ }))
  expect(
    screen.getByText("Comparación completa · crecimiento no demostrado"),
  ).toBeVisible()
  expect(
    screen.queryByText("Señal emergente · comparación todavía insuficiente"),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByText("Crecimiento comprobado en la muestra observada"),
  ).not.toBeInTheDocument()
  fireEvent.click(screen.getByText("Ver detalle"))
  expect(
    screen.getByText(
      "La comparación está completa y no demuestra crecimiento sostenido en esta muestra.",
    ),
  ).toBeVisible()
})

it("keeps a stopped partial review scoped to each network instead of hiding its saved counts", () => {
  view(items, {
    incomplete: true,
    sampleFrames: [
      { key: "LINKEDIN:SERVICE_TREND", current: 10, baseline: 0 },
      { key: "INSTAGRAM:SERVICE_TREND", current: 10, baseline: 10 },
    ],
  })
  fireEvent.click(screen.getByRole("button", { name: /Temas en tendencia/ }))
  expect(
    screen
      .getByText("La comparación de LinkedIn quedó incompleta.")
      .closest("p"),
  ).toHaveTextContent("Actuales: 10 de 10 · Anteriores: 0 de 10.")
  expect(
    screen.queryByText("Comparando publicaciones de LinkedIn."),
  ).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: "Instagram" }))
  expect(
    screen.getByText("Muestra completa de Instagram.").closest("p"),
  ).toHaveTextContent("Actuales: 10 de 10 · Anteriores: 10 de 10.")
  expect(
    screen.queryByText("La comparación de LinkedIn quedó incompleta."),
  ).not.toBeInTheDocument()
  expect(
    screen.getByText("Muestra completa de Instagram.").closest("p"),
  ).toHaveTextContent(
    "La muestra completa no implica crecimiento demostrado. Revisa el resultado y sus fuentes.",
  )
})

it("shows an incomplete weekly review without implying the retained inventory is current", () => {
  view(items, {
    schedule: {
      intervalDays: 7,
      lastSuccessfulReviewAt: "2026-12-12T12:00:00Z",
      nextDueAt: "2027-01-02T12:00:00Z",
      lastResult: "FAILED",
    },
  })
  expect(
    screen.getByText(
      "La última revisión no se completó. Se conserva el inventario anterior.",
    ),
  ).toBeInTheDocument()
})

it("opens the complete comparison denominator, including non-matching original posts from both periods", () => {
  const samples = (period: string) =>
    Array.from({ length: 10 }, (_, i) => ({
      url: `https://www.linkedin.com/posts/${period}-${i}/`,
      creator: `Autor ${i}`,
      dateLabel: "2026-12-12T12:00:00Z",
      publishedAt: "2026-12-12T12:00:00Z",
      matched: i < 2,
    }))
  const current = samples("actual"),
    baseline = samples("anterior")
  const item: Finding = {
    ...items[3]!,
    id: "auditable-comparison",
    title: "Comparación auditable",
    trend_assessment: {
      classification: "EMERGING_SIGNAL",
      adoptionGrowth: 0,
      diffusionChange: 0,
      scope: "OBSERVED_SAMPLE_ONLY",
      reason: "Sin crecimiento demostrado",
      current: {
        samples: current,
        sampledPosts: 10,
        matchedPosts: 2,
        adoptionShare: 0.2,
        independentCreators: 2,
        activeDays: 2,
      },
      baseline: {
        samples: baseline,
        sampledPosts: 10,
        matchedPosts: 2,
        adoptionShare: 0.2,
        independentCreators: 2,
      },
    },
  }
  view([item])
  fireEvent.click(screen.getByRole("button", { name: /Temas en tendencia/ }))
  fireEvent.click(screen.getByText("Ver detalle"))
  const summary = screen.getByText("Ver las 20 publicaciones de la comparación")
  fireEvent.click(summary)
  const evidence = summary.closest("details")!
  const links = within(evidence).getAllByRole("link")
  expect(links).toHaveLength(20)
  expect(
    links.some((link) => link.getAttribute("href") === baseline[9]!.url),
  ).toBe(true)
  expect(
    within(evidence).getByRole("region", { name: "Periodo anterior" }),
  ).toHaveTextContent("No se observó (8)")
  for (const link of links)
    expect(link).toHaveAttribute("rel", "noopener noreferrer")
})

it("does not report an already complete network sample as still being collected during another network's research", () => {
  view(items, {
    researching: true,
    researchScope: "TRENDS",
    sampleFrames: [
      { key: "LINKEDIN:SERVICE_TREND", current: 10, baseline: 10 },
    ],
  })
  fireEvent.click(screen.getByRole("button", { name: /Temas en tendencia/ }))
  const progress = screen.getByRole("status", {
    name: "Avance de la investigación",
  })
  expect(progress).toHaveTextContent("Muestra completa de LinkedIn.")
  expect(progress).toHaveTextContent(
    "La investigación continúa con las comparaciones pendientes.",
  )
  expect(progress).not.toHaveTextContent("Comparando publicaciones de LinkedIn")
})
