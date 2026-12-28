"use client"

import { useMemo, useState } from "react"

type Account = {
  entitlement: string
  expires_at: string | null
  suspended_at?: string | null
  last_activity_at?: string | null
  last_seen_at: string | null
  last_sync_at: string | null
}

type FinopsSnapshot = {
  generatedAt: string
  registered: number
  aiRequestsMonth?: number
  usage: { month: number }
  accounts: Account[]
  archivedAccounts?: Account[]
  routes: { route: string; requests: number }[]
  media?: { receiptBytes: number; activeReceipts: number; coverBytes?: number }
}

const cloudCut = {
  date: "13 dic 2026",
  period: "1–13 dic 2026",
  vertex: 15.30,
  runNet: 1.80,
  artifact: 1.16,
  secrets: 0.68,
  storage: 0.01,
  total: 18.94,
}

const mxn = (value: number) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", currencyDisplay: "code", maximumFractionDigits: 2 }).format(value)
const usd = (value: number) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "USD", currencyDisplay: "code", maximumFractionDigits: 3 }).format(value)
const numeric = (value: number) => Number.isFinite(value) ? value : 0
const currentPlus = (account: Account, asOf: number) => !account.suspended_at && account.entitlement !== "free" && (account.entitlement === "complimentary" && !account.expires_at || !!account.expires_at && new Date(account.expires_at).getTime() > asOf)

export function BruniaFinops({ data }: { data: FinopsSnapshot }) {
  const [activeUsers, setActiveUsers] = useState(100)
  const [plusShare, setPlusShare] = useState(10)
  // Prices displayed by StoreKit for Mexico in the iPhone plan screen on 13 Dec 2026.
  // These are editable scenario inputs; Apple remains the purchase-time authority.
  const [monthlyPrice, setMonthlyPrice] = useState(109)
  const [annualPrice, setAnnualPrice] = useState(1069)
  const [annualShare, setAnnualShare] = useState(50)
  const [commission, setCommission] = useState<15 | 30>(30)
  const [fx, setFx] = useState(18)
  const [aiRequests, setAiRequests] = useState(10)
  const [aiUsd, setAiUsd] = useState(0.008)
  const [baseRequests, setBaseRequests] = useState(30)
  const [mediaMb, setMediaMb] = useState(10)
  const [plusMediaMb, setPlusMediaMb] = useState(30)
  const [runSeconds, setRunSeconds] = useState(2)

  const accounts = [...data.accounts, ...(data.archivedAccounts ?? [])]
  const now = new Date(data.generatedAt).getTime()
  const mau = accounts.filter((account) => {
    const last = account.last_activity_at ?? account.last_seen_at ?? account.last_sync_at
    return !!last && now - new Date(last).getTime() <= 30 * 86400_000
  }).length
  const plus = accounts.filter((account) => currentPlus(account, now)).length
  const aiEstimatedUsd = numeric(data.usage.month) / 1_000_000
  const mediaBytes = numeric(data.media?.receiptBytes ?? 0) + numeric(data.media?.coverBytes ?? 0)
  const asOf = new Date(data.generatedAt)
  const monthDays = new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth() + 1, 0)).getUTCDate()
  const elapsedDays = Math.max(1, asOf.getUTCDate() - 1 + (asOf.getUTCHours() + asOf.getUTCMinutes() / 60) / 24)
  const monthFactor = monthDays / elapsedDays
  const currentRunUsd = numeric(data.aiRequestsMonth ?? 0) * 2 * (0.000024 + 0.5 * 0.0000025) + numeric(data.aiRequestsMonth ?? 0) / 1_000_000 * 0.4
  const currentForecast = 430 + (aiEstimatedUsd + currentRunUsd) * monthFactor * fx + 2

  const model = useMemo(() => {
    const paid = activeUsers * plusShare / 100
    const annual = paid * annualShare / 100
    const monthly = paid - annual
    const gross = monthly * monthlyPrice + annual * annualPrice / 12
    const net = gross * (1 - commission / 100)
    const ai = paid * aiRequests * aiUsd * fx
    const requests = activeUsers * baseRequests + paid * aiRequests
    const cpuSeconds = requests * runSeconds
    // The Cloud Run free allowance is shared by the whole billing account.
    // This scenario assumes it is unavailable to Brunia, so it is conservative.
    const run = (cpuSeconds * 0.000024 + cpuSeconds * 0.5 * 0.0000025 + requests / 1_000_000 * 0.4) * fx
    const storage = ((activeUsers - paid) * mediaMb + paid * plusMediaMb) / 1024 * 0.02 * fx
    const vps = 430
    const total = vps + ai + run + storage + 2
    return { paid, gross, net, ai, run, storage, vps, total, margin: net - total,
      freeUnit: baseRequests * runSeconds * (0.000024 + 0.5 * 0.0000025) * fx + mediaMb / 1024 * 0.02 * fx,
      paidUnit: aiRequests * aiUsd * fx + (baseRequests + aiRequests) * runSeconds * (0.000024 + 0.5 * 0.0000025) * fx + plusMediaMb / 1024 * 0.02 * fx }
  }, [activeUsers, plusShare, monthlyPrice, annualPrice, annualShare, commission, fx, aiRequests, aiUsd, baseRequests, mediaMb, plusMediaMb, runSeconds])

  return <div className="brunia-finops">
    <header className="brunia-finops__intro">
      <span className="brunia-finops__eyebrow">BRUNIA · COSTOS Y ESCALA</span>
      <h2>¿Cuánto cuesta hoy y qué pasaría al crecer?</h2>
      <p>Primero mira los cargos comprobados. Después cambia el número de usuarios para estimar el costo y decidir cuándo revisar la infraestructura.</p>
      <p className="brunia-finops__currency-note"><strong>Monedas:</strong> ingresos, costos y cargo de GCP e IONOS en MXN. El consumo estimado de IA se muestra en USD y se convierte para los escenarios a 1 USD = {mxn(fx)} (supuesto editable).</p>
      <nav aria-label="Recorrido de costos" className="brunia-finops__jump">
        <a href="#brunia-costo-hoy">1 · Hoy</a>
        <a href="#brunia-simular">2 · Simular</a>
        <a href="#brunia-escalar">3 · Decidir</a>
      </nav>
    </header>
    <section className="brunia-ops__card brunia-finops__section" id="brunia-costo-hoy" aria-labelledby="brunia-hoy-title">
      <div className="brunia-finops__section-heading">
        <span className="brunia-finops__eyebrow">01 / SITUACIÓN ACTUAL</span>
        <h2 id="brunia-hoy-title">Brunia hoy, de un vistazo</h2>
        <p>Con {mau} usuarios activos y {data.aiRequestsMonth ?? "—"} consultas de IA este mes, este es el costo que conviene vigilar.</p>
      </div>
      <div className="brunia-finops__overview">
        <div className="brunia-finops__forecast">
          <span className="brunia-finops__signal"><span aria-hidden="true" className="brunia-finops__signal-dot" /> Proyección viva · cierre de mes · MXN</span>
          <strong>{data.aiRequestsMonth == null ? "Esperando datos" : mxn(currentForecast)}</strong>
          <p>Si el uso sigue al ritmo actual. Incluye la VPS completa, IA, Cloud Run y MXN 2 de otros básicos. Es una estimación, no una factura.</p>
          <small>Actualizado {new Date(data.generatedAt).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" })} · lectura automática cada 30 s</small>
        </div>
        <div className="brunia-finops__verified">
          <div><span>CARGO COMPROBADO · GOOGLE CLOUD · MXN</span><strong>{mxn(cloudCut.total)}</strong><small>{cloudCut.period} · proyecto Brunia · después de créditos · corte manual</small></div>
          <div><span>CONTRATO COMPARTIDO · IONOS</span><strong>{mxn(430)} <em>/ mes</em></strong><small>VPS L+ para Brunia y otros servicios</small></div>
        </div>
      </div>
      <div className="brunia-finops__usage" aria-label="Uso actual de Brunia">
        <div><span>Activos · 30 días</span><strong>{mau}</strong><small>de {data.registered} registrados</small></div>
        <div><span>Consultas de IA · mes</span><strong>{data.aiRequestsMonth ?? "—"}</strong><small>{usd(aiEstimatedUsd)} estimados internamente</small></div>
        <div><span>Acceso Plus</span><strong>{plus}</strong><small>incluye cortesías; no son ventas</small></div>
        <div><span>Comprobantes</span><strong>{data.media?.activeReceipts ?? "—"}</strong><small>{data.media ? `${(mediaBytes / 1024 / 1024).toFixed(2)} MB` : "sin lectura"} almacenados</small></div>
      </div>
      <details className="brunia-finops__disclosure"><summary>Ver desglose, fuentes y límites de estos datos</summary>
        <p>La cuenta de Google Cloud factura en MXN: Vertex AI {mxn(cloudCut.vertex)}, Cloud Run neto {mxn(cloudCut.runNet)}, Artifact Registry {mxn(cloudCut.artifact)}, Secret Manager {mxn(cloudCut.secrets)} y Cloud Storage {mxn(cloudCut.storage)}. Los renglones visibles están redondeados por servicio y pueden diferir un centavo del total. En noviembre, el proyecto sumó {mxn(11.07)}. Este corte de facturación es manual y no se actualiza con la lectura automática de uso; Google puede incorporar cargos después.</p>
        <p>La primera factura de IONOS incluye {mxn(200)} de alta no recurrente. La VPS tiene 8 GB de RAM y 232 GB de disco; su factura completa no equivale al costo incremental de Brunia. Los comprobantes se miden en vivo, mientras que las portadas en Cloud Storage eran 3.36 MB al {cloudCut.date}.</p>
        <div className="brunia-finops__source-links"><a href="https://console.cloud.google.com/billing/010907-8C0F26-C5E4D3/reports;projects=795341457215?organizationId=563463373640&project=brunova-brunia-2026" target="_blank" rel="noreferrer">Facturación de Google Cloud · solo Brunia ↗</a><a href="https://my.ionos.mx/account/billing/invoices" target="_blank" rel="noreferrer">Facturas de IONOS ↗</a></div>
      </details>
    </section>
    <section className="brunia-ops__card brunia-finops__section" id="brunia-simular" aria-labelledby="brunia-sim-title">
      <div className="brunia-finops__section-heading">
        <span className="brunia-finops__eyebrow">02 / ESCENARIO</span>
        <h2 id="brunia-sim-title">¿Qué pasa si Brunia crece?</h2>
        <p>Empieza por un tamaño. Cambia la proporción Plus o los precios y verás el costo mensual sin hacer cálculos.</p>
        <p>Precios de México mostrados por la app el 13 dic 2026: {mxn(109)} al mes y {mxn(1069)} al año. Puedes cambiarlos para simular otro precio; Apple confirma el importe vigente al comprar.</p>
      </div>
      <div className="brunia-finops__presets" aria-label="Escenarios rápidos de usuarios activos">
        {[100, 500, 2000, 10000].map((users) => <button key={users} type="button" aria-pressed={activeUsers === users} onClick={() => setActiveUsers(users)}>{new Intl.NumberFormat("es-MX").format(users)} activos</button>)}
      </div>
      <div className="brunia-finops__form brunia-finops__form--primary">
        <label>Usuarios activos al mes <input type="number" min="1" max="10000000" value={activeUsers} onChange={e => setActiveUsers(Math.max(1, numeric(Number(e.target.value))))} /></label>
        <label>Porcentaje Plus <input type="number" min="0" max="100" value={plusShare} onChange={e => setPlusShare(Math.min(100, Math.max(0, numeric(Number(e.target.value)))))} /></label>
        <label>Precio mensual, MXN <input type="number" min="0" value={monthlyPrice} onChange={e => setMonthlyPrice(Math.max(0, numeric(Number(e.target.value))))} /></label>
        <label>Precio anual, MXN <input type="number" min="0" value={annualPrice} onChange={e => setAnnualPrice(Math.max(0, numeric(Number(e.target.value))))} /></label>
        <label>Plus anual, % de pagos <input type="number" min="0" max="100" value={annualShare} onChange={e => setAnnualShare(Math.min(100, Math.max(0, numeric(Number(e.target.value)))))} /></label>
        <label>Comisión de Apple <select value={commission} onChange={e => setCommission(Number(e.target.value) as 15 | 30)}><option value="30">30% estándar</option><option value="15">15% Small Business, si aprueban</option></select></label>
      </div>
      <details className="brunia-finops__disclosure brunia-finops__advanced"><summary>Ajustar uso de IA, API, multimedia y tipo de cambio</summary>
        <div className="brunia-finops__form">
        <label>Consultas IA / Plus / mes <input type="number" min="0" value={aiRequests} onChange={e => setAiRequests(Math.max(0, numeric(Number(e.target.value))))} /></label>
        <label>Costo IA / consulta, USD <input type="number" min="0" step="0.001" value={aiUsd} onChange={e => setAiUsd(Math.max(0, numeric(Number(e.target.value))))} /></label>
        <label>Solicitudes API básicas / activo / mes <input type="number" min="0" value={baseRequests} onChange={e => setBaseRequests(Math.max(0, numeric(Number(e.target.value))))} /></label>
        <label>Multimedia / Gratis, MB <input type="number" min="0" value={mediaMb} onChange={e => setMediaMb(Math.max(0, numeric(Number(e.target.value))))} /></label>
        <label>Multimedia / Plus, MB <input type="number" min="0" value={plusMediaMb} onChange={e => setPlusMediaMb(Math.max(0, numeric(Number(e.target.value))))} /></label>
        <label>Duración Cloud Run / petición, s <input type="number" min="0" step="0.1" value={runSeconds} onChange={e => setRunSeconds(Math.max(0, numeric(Number(e.target.value))))} /></label>
        <label>Tipo de cambio supuesto · MXN por 1 USD <input type="number" min="1" step="0.1" value={fx} onChange={e => setFx(Math.max(1, numeric(Number(e.target.value))))} /></label>
        </div>
      </details>
      <div className="brunia-finops__result" aria-live="polite">
        <div className="brunia-finops__result-main"><span>COSTO OPERATIVO ESTIMADO · MES</span><strong>{mxn(model.total)}</strong><small>Para {new Intl.NumberFormat("es-MX").format(activeUsers)} activos; incluye la VPS compartida completa.</small></div>
        <div className="brunia-finops__result-side">
          <div><span>Ingreso después de Apple</span><strong>{mxn(model.net)}</strong></div>
          <div><span>Margen estimado</span><strong>{mxn(model.margin)}</strong></div>
        </div>
      </div>
      <div className="brunia-finops__unit-costs">
        <div><span>GRATIS · COSTO VARIABLE POR USUARIO</span><strong>{mxn(model.freeUnit)} <em>/ mes</em></strong></div>
        <div><span>PLUS · COSTO VARIABLE POR USUARIO</span><strong>{mxn(model.paidUnit)} <em>/ mes</em></strong></div>
      </div>
      <details className="brunia-finops__disclosure"><summary>Cómo se forma el costo del escenario</summary><p>VPS {mxn(model.vps)} · IA {mxn(model.ai)} · Cloud Run {mxn(model.run)} · almacenamiento {mxn(model.storage)} · otros básicos {mxn(2)}. Los costos por usuario excluyen la VPS compartida. El modelo considera agotado el free tier compartido de Cloud Run y no incluye impuestos, reembolsos ni soporte. Los precios mensual y anual son valores editables del escenario, precargados con lo mostrado por la app para México el 13 dic 2026.</p></details>
    </section>
    <section className="brunia-ops__card brunia-finops__section" id="brunia-escalar" aria-labelledby="brunia-escala-title">
      <div className="brunia-finops__section-heading">
        <span className="brunia-finops__eyebrow">03 / DECISIÓN</span>
        <h2 id="brunia-escala-title">¿Cuándo cambiar la infraestructura?</h2>
        <p>Con {mau} activos hoy, la siguiente acción útil es medir latencia, CPU y crecimiento de medios. Los umbrales siguientes invitan a revisar; no activan una migración por sí solos.</p>
      </div>
      <ol className="brunia-finops__milestones">
        <li><span>100–500 activos</span><strong>Medir antes de mover</strong><p>Seguir latencia p95, CPU de la VPS, medios y costo por solicitud.</p></li>
        <li><span>500–2,000 activos</span><strong>Preparar una salida reversible</strong><p>Probar restauración y réplica. Revisar separación de PostgreSQL si CPU sostenida supera 60% o disco llega a 70%.</p></li>
        <li><span>2,000–10,000 activos</span><strong>Ensayar el cambio con carga real</strong><p>Dimensionar por solicitudes por segundo y GB. Migrar gradualmente solo si disponibilidad y costo lo justifican.</p></li>
        <li><span>Más de 10,000</span><strong>Separar por carga</strong><p>Evaluar media, base y API por separado, con consistencia comprobada y retorno posible.</p></li>
      </ol>
      <details className="brunia-finops__disclosure"><summary>Cómo sería una migración segura</summary><p>Primero réplica de PostgreSQL y copias restauradas; después tráfico de lectura; al final escrituras con plan de retorno. Cloud Run permite 2 millones de solicitudes, 180 mil vCPU-s y 360 mil GiB-s gratis al mes, pero esa franquicia se comparte por cuenta de facturación y no puede asignarse entera a Brunia.</p><a href="https://docs.google.com/document/d/1TiGNt2MDH4sZ7Q55EbcYi1rJkEXtUx3lalGNwUmrigc/edit" target="_blank" rel="noreferrer">Ver estrategia y costos de migración ↗</a></details>
    </section>
  </div>
}
