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
  vertex: 14.0,
  runNet: 1.78,
  artifact: 1.15,
  secrets: 0.67,
  storage: 0.01,
  total: 17.61,
}

const mxn = (value: number) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 2 }).format(value)
const usd = (value: number) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "USD", maximumFractionDigits: 3 }).format(value)
const numeric = (value: number) => Number.isFinite(value) ? value : 0
const currentPlus = (account: Account, asOf: number) => !account.suspended_at && account.entitlement !== "free" && (account.entitlement === "complimentary" && !account.expires_at || !!account.expires_at && new Date(account.expires_at).getTime() > asOf)

export function BruniaFinops({ data }: { data: FinopsSnapshot }) {
  const [activeUsers, setActiveUsers] = useState(100)
  const [plusShare, setPlusShare] = useState(10)
  const [monthlyPrice, setMonthlyPrice] = useState(0)
  const [annualPrice, setAnnualPrice] = useState(999)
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
    <section className="brunia-ops__card">
      <h2>Gasto observado</h2>
      <p>Proyecto <strong>brunova-brunia-2026</strong>, filtrado de la cuenta de facturación de Brunova. Google puede incorporar cargos después del corte. IONOS aloja también otros servicios; su factura completa no equivale al costo incremental de Brunia.</p>
      <div className="brunia-finops__numbers">
        <div><span>Google Cloud · {cloudCut.period}</span><strong>{mxn(cloudCut.total)}</strong><small>Facturado en la consola; incluye créditos</small></div>
        <div><span>VPS IONOS L+ · mensual</span><strong>{mxn(430)}</strong><small>Contrato compartido, 8 GB RAM y 232 GB de disco</small></div>
        <div><span>IA · mes en curso</span><strong>{usd(aiEstimatedUsd)}</strong><small>Estimación interna actualizada cada 30 s; no factura</small></div>
        <div><span>Proyección operativa del mes</span><strong>{data.aiRequestsMonth == null ? "Esperando datos" : mxn(currentForecast)}</strong><small>VPS completa + IA y Cloud Run al ritmo actual + MXN 2 de otros básicos; modelo, no cargo real</small></div>
      </div>
      <details><summary>Desglose comprobado en Google Cloud</summary><p>Vertex AI {mxn(cloudCut.vertex)} · Cloud Run neto {mxn(cloudCut.runNet)} · Artifact Registry {mxn(cloudCut.artifact)} · Secret Manager {mxn(cloudCut.secrets)} · Cloud Storage {mxn(cloudCut.storage)}. En noviembre, Brunia sumó {mxn(11.07)}. El primer recibo IONOS incluye {mxn(200)} de alta, que no se repite mensualmente.</p></details>
      <p><a href="https://console.cloud.google.com/billing/010907-8C0F26-C5E4D3/reports?project=brunova-brunia-2026" target="_blank" rel="noreferrer">Abrir facturación de Google Cloud ↗</a> · <a href="https://my.ionos.mx/account/billing/invoices" target="_blank" rel="noreferrer">Abrir facturas IONOS ↗</a></p>
    </section>
    <section className="brunia-ops__card">
      <h2>Uso actual</h2>
      <p>Fuente: cuentas y consumo de la operación de Brunia. Se actualiza mientras esta vista está abierta.</p>
      <div className="brunia-finops__numbers">
        <div><span>Registradas</span><strong>{data.registered}</strong></div>
        <div><span>Activas, 30 días</span><strong>{mau}</strong><small>Actividad de IA o sincronización</small></div>
        <div><span>Con Plus</span><strong>{plus}</strong><small>Incluye cortesías; no implica cobro</small></div>
        <div><span>Consultas de IA del mes</span><strong>{data.aiRequestsMonth ?? "—"}</strong></div>
        <div><span>Comprobantes guardados</span><strong>{data.media ? `${(mediaBytes / 1024 / 1024).toFixed(2)} MB` : "Sin medición en vivo"}</strong><small>{data.media?.activeReceipts ?? 0} comprobantes activos; excluye portadas</small></div>
      </div>
      <small>Última lectura: {new Date(data.generatedAt).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" })}.</small>
      <small>Portadas en Cloud Storage: 3.36 MB al corte del 13 dic 2026; esta cifra no se actualiza en vivo.</small>
    </section>
    <section className="brunia-ops__card">
      <h2>Simulador de escala y planes</h2>
      <p>Los valores editables son supuestos, no ventas observadas. El precio mensual queda vacío hasta verificar App Store Connect. El anual de México es {mxn(999)}. El escenario toma el costo completo de la VPS y considera agotada la franquicia compartida de Cloud Run.</p>
      <div className="brunia-finops__form">
        <label>Usuarios activos al mes <input type="number" min="1" max="10000000" value={activeUsers} onChange={e => setActiveUsers(Math.max(1, numeric(Number(e.target.value))))} /></label>
        <label>Porcentaje Plus <input type="number" min="0" max="100" value={plusShare} onChange={e => setPlusShare(Math.min(100, Math.max(0, numeric(Number(e.target.value)))))} /></label>
        <label>Precio mensual, MXN <input type="number" min="0" value={monthlyPrice || ""} placeholder="Pendiente de validar" onChange={e => setMonthlyPrice(Math.max(0, numeric(Number(e.target.value))))} /></label>
        <label>Precio anual, MXN <input type="number" min="0" value={annualPrice} onChange={e => setAnnualPrice(Math.max(0, numeric(Number(e.target.value))))} /></label>
        <label>Plus anual, % de pagos <input type="number" min="0" max="100" value={annualShare} onChange={e => setAnnualShare(Math.min(100, Math.max(0, numeric(Number(e.target.value)))))} /></label>
        <label>Comisión de Apple <select value={commission} onChange={e => setCommission(Number(e.target.value) as 15 | 30)}><option value="30">30% estándar</option><option value="15">15% Small Business, si aprueban</option></select></label>
        <label>Consultas IA / Plus / mes <input type="number" min="0" value={aiRequests} onChange={e => setAiRequests(Math.max(0, numeric(Number(e.target.value))))} /></label>
        <label>Costo IA / consulta, USD <input type="number" min="0" step="0.001" value={aiUsd} onChange={e => setAiUsd(Math.max(0, numeric(Number(e.target.value))))} /></label>
        <label>Solicitudes API básicas / activo / mes <input type="number" min="0" value={baseRequests} onChange={e => setBaseRequests(Math.max(0, numeric(Number(e.target.value))))} /></label>
        <label>Multimedia / Gratis, MB <input type="number" min="0" value={mediaMb} onChange={e => setMediaMb(Math.max(0, numeric(Number(e.target.value))))} /></label>
        <label>Multimedia / Plus, MB <input type="number" min="0" value={plusMediaMb} onChange={e => setPlusMediaMb(Math.max(0, numeric(Number(e.target.value))))} /></label>
        <label>Duración Cloud Run / petición, s <input type="number" min="0" step="0.1" value={runSeconds} onChange={e => setRunSeconds(Math.max(0, numeric(Number(e.target.value))))} /></label>
        <label>MXN por USD, supuesto <input type="number" min="1" step="0.1" value={fx} onChange={e => setFx(Math.max(1, numeric(Number(e.target.value))))} /></label>
      </div>
      <div className="brunia-finops__numbers">
        <div><span>Ingreso bruto / mes</span><strong>{monthlyPrice || annualShare === 100 ? mxn(model.gross) : "Parcial"}</strong></div>
        <div><span>Después de Apple</span><strong>{monthlyPrice || annualShare === 100 ? mxn(model.net) : "Parcial"}</strong></div>
        <div><span>Costo operativo / mes</span><strong>{mxn(model.total)}</strong></div>
        <div><span>Margen / mes</span><strong>{monthlyPrice || annualShare === 100 ? mxn(model.margin) : "Pendiente de precio"}</strong></div>
      </div>
      <p>Detalle del escenario: VPS {mxn(model.vps)}, IA {mxn(model.ai)}, Cloud Run {mxn(model.run)}, almacenamiento {mxn(model.storage)}, otros básicos {mxn(2)}. Costo variable por usuario Gratis: {mxn(model.freeUnit)}; por Plus: {mxn(model.paidUnit)}. La VPS compartida se muestra solo en el total. Son escenarios antes de impuestos, reembolsos y costos de soporte.</p>
    </section>
    <section className="brunia-ops__card">
      <h2>Cuándo escalar</h2>
      <p>Los umbrales son de revisión operativa, no límites automáticos. Mirroring antes de migrar: réplica de PostgreSQL y backups probados, luego tráfico de lectura, y por último escrituras con plan de retorno.</p>
      <ul>
        <li><strong>100–500 activos:</strong> medir latencia p95, CPU de la VPS, crecimiento de medios y costo por solicitud. Mantener Cloud Run a escala cero cuando no hay tráfico.</li>
        <li><strong>500–2,000 activos:</strong> probar réplicas y restauración, separar PostgreSQL y store si CPU sostenida supera 60% o disco supera 70%; revisar concurrencia del servicio Cloud Run, hoy limitada a una instancia.</li>
        <li><strong>2,000–10,000 activos:</strong> ejecutar carga y migración gradual; mover datos a servicio administrado solo si costo y disponibilidad justifican el cambio. Dimensionar por peticiones por segundo y GB reales.</li>
        <li><strong>10,000+ activos:</strong> separar media, base de datos y API por carga; usar mirroring con verificación de consistencia, corte reversible y observabilidad.</li>
      </ul>
      <small>La franquicia de Cloud Run (2 millones de peticiones, 180 mil vCPU-s y 360 mil GiB-s al mes) se comparte por cuenta de facturación; no debe asignarse entera a Brunia.</small>
    </section>
  </div>
}
