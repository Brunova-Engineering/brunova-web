"use client"
import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import Image from "next/image"
import { BruniaFinops } from "./finops"
import type { PortalSession } from "@/lib/acquisition-api"
import "./panel.css"

type Account = {
  id: string
  email: string
  suspended_at?: string | null
  courtesy_paused_at?: string | null
  suspension_reason?: string | null
  entitlement: string
  expires_at: string | null
  trial_claimed_at?: string | null
  trial_expires_at?: string | null
  apple_environment?: string | null
  apple_checked_at?: string | null
  apple_product_id?: string | null
  apple_next_product_id?: string | null
  apple_offer_discount_type?: string | null
  apple_subscription_status?: number | null
  apple_verification_source?: string | null
  apple_auto_renew?: boolean | null
  apple_renewal_at?: string | null
  cooldown_until: string | null
  created_at: string
  last_seen_at: string | null
  last_sync_at: string | null
  last_sync_status: number | null
  app_version: string | null
  devices: number
  sessions?: number
  month_micro: number
  requests_day: number
  quota_reset_at?: string | null
  visibility_mode?: "auto" | "visible" | "archived"
  archive_source?: "manual" | "automatic" | null
  archived_at?: string | null
  last_activity_at?: string | null
}
type Event = {
  id: number
  account_id: string | null
  kind: string
  reason: string | null
  actor: string
  created_at: string
  email?: string | null
  details?: Record<string, { before: number; after: number }> | null
}
type Route = {
  route: string
  requests: number
  cost_micro: number
  errors: number
  latency_ms: number | null
}
type Trace = {
  id: string
  account_id: string | null
  route: string
  status: string
  cost_micro: number
  provider_calls: number
  input_tokens: number | null
  output_tokens: number | null
  duration_ms: number | null
  created_at: string
}
type Snapshot = {
  registered: number
  aiRequestsMonth?: number
  media?: { receiptBytes: number; activeReceipts: number }
  archivedAccounts?: Account[]
  archivedCount?: number
  trialSummary?: { active: number; ended: number; complimentary: number }
  recentEndedTrials?: { email: string; ended_at: string }[]
  appleConfigured: boolean
  generatedAt: string
  policy: {
    paused: boolean
    version: number
    account_concurrency: number
    global_concurrency: number
    cooldown_first: number
    cooldown_second: number
    cooldown_third: number
    day_micro: number
    month_micro: number
    account_day_micro: number
    account_month_micro: number
    per_minute: number
    text_month: number
    speech_month: number
    image_month: number
    credit_month: number
    credit_day: number
    trial_days: number
    inactive_archive_days?: number
  }
  usage: { day: number; month: number; inflight: number; minute: number }
  accounts: Account[]
  events: Event[]
  routes: Route[]
  requests: Trace[]
}
const endpoint = "/api/brunia/v1/operations"
const money = (n: number) =>
  new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 4,
  }).format(n / 1_000_000)
const when = (s: string | null) =>
  s
    ? new Date(s).toLocaleString("es-MX", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "Sin actividad registrada"
const applePlan = (id?: string | null) =>
  id?.endsWith(".annual") ? "Anual" : id?.endsWith(".monthly") ? "Mensual" : "Plan por verificar"
const applePhase = (account: Account) =>
  account.apple_offer_discount_type === "FREE_TRIAL"
    ? "Prueba gratis de Apple"
    : account.apple_product_id ? "Período regular · sin prueba gratis en esta transacción" : "Oferta por verificar"
const appleVerification = (account: Account) =>
  account.apple_verification_source === "subscription_status" && [1, 4].includes(account.apple_subscription_status ?? 0)
    ? "Estado activo confirmado por Apple"
    : account.apple_verification_source === "transaction"
      ? "Transacción firmada · estado de suscripción pendiente"
      : "Estado de Apple por verificar"
const appleEndLabel = (account: Account) => {
  const date = account.apple_auto_renew && account.apple_renewal_at
    ? account.apple_renewal_at : account.expires_at
  if (!date) return "Fecha por verificar"
  if (new Date(date) <= new Date()) return `Finalizó ${when(date)}`
  if (account.apple_subscription_status === 1 && account.apple_auto_renew && account.apple_renewal_at)
    return `Renueva el ${when(date)}`
  return `Acceso hasta el ${when(date)}`
}
const hasActivePlus = (account: Account) =>
  account.entitlement !== "free" &&
  !account.courtesy_paused_at &&
  ((account.entitlement === "complimentary" && !account.expires_at) ||
    (!!account.expires_at && new Date(account.expires_at) > new Date()))
const localCalendarDate = (value: string) => {
  const date = new Date(value)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}
type AccessKind = "free" | "trial" | "trial-ended" | "complimentary" | "courtesy-ended" | "apple" | "suspended"
type BulkAction = "reset_usage" | "grant_complimentary" | "suspend" | "restore" | "release" | "archive_account" | "show_account"
const accessKinds: { id: AccessKind; label: string }[] = [
  { id: "free", label: "Gratis" },
  { id: "trial", label: "En prueba" },
  { id: "trial-ended", label: "Prueba terminada" },
  { id: "complimentary", label: "Con cortesía" },
  { id: "courtesy-ended", label: "Cortesía terminada" },
  { id: "apple", label: "Apple" },
  { id: "suspended", label: "Plus suspendido" },
]
const accessKind = (account: Account): AccessKind => {
  if (account.suspended_at) return "suspended"
  if (account.entitlement === "trial") return hasActivePlus(account) ? "trial" : "trial-ended"
  if (account.entitlement === "complimentary") return account.courtesy_paused_at ? "courtesy-ended" : hasActivePlus(account) ? "complimentary" : "courtesy-ended"
  if (account.entitlement === "apple") return "apple"
  return "free"
}
const names: Record<string, string> = {
  budget_estimate_exceeded: "Diferencia de coste detectada",
  admin_policy: "Protecciones actualizadas",
  policy_calibration: "Presupuesto de protección actualizado",
  completed: "Completada",
  reserved: "En curso",
  failed: "Fallida",
  uncertain: "Sin confirmación",
  "/v1/agent": "Conversación",
  "/v1/plan": "Planes",
  "/v1/speak": "Voz",
  "/v1/avatar": "Retratos",
  denied: "Solicitud detenida",
  cooldown: "Espera automática",
  budget_cutoff: "Protección de presupuesto",
  provider_error: "Error del proveedor",
  admin_pause: "IA pausada",
  admin_resume: "IA reactivada",
  admin_release: "Espera levantada",
  admin_usage_reset: "Cupo de IA restablecido",
  admin_suspend: "Acceso Plus suspendido",
  admin_restore: "Suspensión de Plus retirada",
  admin_archive: "Cuenta movida al archivo",
  admin_show: "Cuenta movida a activas",
  admin_visibility_auto: "Regla de archivo automático activada",
  plus_suspended: "Plus suspendido por políticas de uso",
  trial_granted: "Prueba autorizada",
  admin_complimentary_grant: "Plus de cortesía otorgado",
  admin_complimentary_end: "Cortesía terminada",
  plan_apple_start: "Plan de Apple activado",
  plan_apple_end: "Plan de Apple terminado",
  plan_apple_change: "Plan de Apple cambiado",
  apple_verified: "Suscripción verificada",
}
export function BruniaPanel({ session }: { session: PortalSession }) {
  const [data, setData] = useState<Snapshot | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [tab, setTab] = useState("general"),
    [query, setQuery] = useState(""),
    [reason, setReason] = useState("")
  const [selectedAccounts, setSelectedAccounts] = useState<string[]>([])
  const [archiveView, setArchiveView] = useState(false)
  const [batchProgress, setBatchProgress] = useState(0)
  const [accountFilters, setAccountFilters] = useState<AccessKind[]>([])
  const [filtersRevealed, setFiltersRevealed] = useState(false)
  const [pending, setPending] = useState<{
    action: "pause" | "release" | "policy" | "suspend" | "restore" | "reset_usage" | "grant_complimentary" | "end_complimentary" | "archive_account" | "show_account" | "auto_visibility" | "account"
    expectedVersion?: number
    paused?: boolean
    accountID?: string
    accountIDs?: string[]
  } | null>(null)
  const [policyDraft, setPolicyDraft] = useState<Record<string, string>>({})
  const [courtesyIndefinite, setCourtesyIndefinite] = useState(true)
  const [courtesyDate, setCourtesyDate] = useState("")
  const [notice, setNotice] = useState("")
  const [planHistoryResponse, setPlanHistoryResponse] = useState<{
    accountID: string; events: Event[] | null; nextCursor: number | null; error: boolean
  } | null>(null)
  const [historyExpanded, setHistoryExpanded] = useState(false)
  const [historyLoadingMore, setHistoryLoadingMore] = useState(false)
  const [historyMoreError, setHistoryMoreError] = useState(false)
  const matchingPlanHistory = planHistoryResponse !== null && pending?.action === "account"
    && planHistoryResponse.accountID === pending.accountID
  const planHistory = matchingPlanHistory ? planHistoryResponse.events : null
  const planHistoryError = matchingPlanHistory && planHistoryResponse.error
  const planHistoryNextCursor = matchingPlanHistory ? planHistoryResponse.nextCursor : null
  useEffect(() => {
    if (pending?.action !== "account" || !pending.accountID) return
    const accountID = pending.accountID
    const controller = new AbortController()
    void fetch(`${endpoint}?view=plan_history&accountID=${encodeURIComponent(accountID)}`, {
      cache: "no-store", signal: controller.signal,
    }).then(async response => {
      if (!response.ok) throw Error("history_unavailable")
      const result = await response.json() as { events: Event[]; nextCursor?: number | null }
      setPlanHistoryResponse({ accountID, events: result.events, nextCursor: result.nextCursor ?? null, error: false })
    }).catch(error => {
      if (error?.name !== "AbortError") setPlanHistoryResponse({ accountID, events: null, nextCursor: null, error: true })
    })
    return () => controller.abort()
  }, [pending?.action, pending?.accountID])
  async function loadOlderPlanHistory() {
    if (!pending?.accountID || !planHistoryNextCursor || historyLoadingMore || !planHistory) return
    const accountID = pending.accountID
    setHistoryLoadingMore(true)
    setHistoryMoreError(false)
    try {
      const response = await fetch(`${endpoint}?view=plan_history&accountID=${encodeURIComponent(accountID)}&before=${planHistoryNextCursor}`, { cache: "no-store" })
      if (!response.ok) throw Error("history_unavailable")
      const result = await response.json() as { events: Event[]; nextCursor?: number | null }
      setPlanHistoryResponse(previous => previous?.accountID === accountID && previous.events
        ? { accountID, events: [...previous.events, ...result.events.filter(entry => !previous.events?.some(old => old.id === entry.id))], nextCursor: result.nextCursor ?? null, error: false }
        : previous)
    } catch { setHistoryMoreError(true) }
    finally { setHistoryLoadingMore(false) }
  }
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(""), 4800)
    return () => window.clearTimeout(timer)
  }, [notice])
  const dialog = useRef<HTMLElement>(null)
  const dialogTrigger = useRef<HTMLButtonElement | null>(null)
  const bulkMenu = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (bulkMenu.current?.open && !bulkMenu.current.contains(event.target as Node)) bulkMenu.current.open = false
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && bulkMenu.current?.open) bulkMenu.current.open = false
    }
    document.addEventListener("pointerdown", closeOnOutsideClick)
    document.addEventListener("keydown", closeOnEscape)
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick)
      document.removeEventListener("keydown", closeOnEscape)
    }
  }, [])
  useEffect(() => {
    if (!pending) return
    const previous =
      dialogTrigger.current ?? (document.activeElement as HTMLElement | null)
    const overflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    // Opening a long form must not scroll its title away or open the mobile keyboard.
    dialog.current
      ?.querySelector<HTMLElement>(".brunia-ops__close")
      ?.focus({ preventScroll: true })
    const viewport = window.visualViewport
    const backdrop = dialog.current?.parentElement
    const fitViewport = () => {
      backdrop?.style.setProperty(
        "--brunia-dialog-height",
        `${viewport?.height ?? window.innerHeight}px`,
      )
      backdrop?.style.setProperty(
        "--brunia-dialog-top",
        `${viewport?.offsetTop ?? 0}px`,
      )
    }
    fitViewport()
    viewport?.addEventListener("resize", fitViewport)
    viewport?.addEventListener("scroll", fitViewport)
    window.addEventListener("resize", fitViewport)
    return () => {
      viewport?.removeEventListener("resize", fitViewport)
      viewport?.removeEventListener("scroll", fitViewport)
      window.removeEventListener("resize", fitViewport)
      document.body.style.overflow = overflow
      previous?.focus({ preventScroll: true })
    }
  }, [pending])
  useEffect(() => {
    if (!pending) return
    const handle = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) {
        event.preventDefault()
        setPending(null)
        setReason("")
      }
      if (event.key !== "Tab") return
      const controls = dialog.current?.querySelectorAll<HTMLElement>(
        "input,textarea,button:not([disabled])",
      )
      const first = controls?.[0],
        last = controls?.[controls.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      }
      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }
    document.addEventListener("keydown", handle)
    return () => {
      document.removeEventListener("keydown", handle)
    }
  }, [pending, busy])
  const canManage = session.actor.capabilities.includes("MANAGE_BRUNIA")
  const load = useCallback(async () => {
    try {
      const r = await fetch(endpoint, {
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      })
      if (!r.ok)
        throw Error(
          r.status === 401
            ? "Tu sesión terminó. Vuelve al portal para iniciar sesión."
            : r.status === 403
              ? "Tu cuenta no tiene acceso a esta sección."
              : "No pudimos actualizar el panel. Los controles del servidor siguen activos.",
        )
      const d = (await r.json()) as Snapshot
      setData(d)
      setError("")
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No pudimos actualizar el panel.",
      )
    }
  }, [])
  useEffect(() => {
    const timer = setTimeout(() => void load(), 0)
    const poll = setInterval(() => {
      if (document.visibilityState === "visible") void load()
    }, 30000)
    return () => {
      clearTimeout(timer)
      clearInterval(poll)
    }
  }, [load])
  async function confirm() {
    if (!pending || reason.trim().length < 3) return
    setBusy(true)
    try {
      if (pending.accountIDs && pending.action !== "reset_usage") {
        const { accountIDs, ...singleAction } = pending
        let completed = 0
        for (const accountID of accountIDs) {
          const response = await fetch(endpoint, {
            method: "POST",
            headers: { "content-type": "application/json", "x-csrf-token": session.csrfToken },
            body: JSON.stringify({ ...singleAction, accountID, reason: reason.trim(),
              ...(pending.action === "grant_complimentary" ? { expiresAt: courtesyIndefinite ? null : new Date(`${courtesyDate}T23:59:59`).toISOString() } : {}) }),
          })
          if (!response.ok) {
            const remaining = accountIDs.slice(completed)
            setPending({ ...pending, accountIDs: remaining })
            setSelectedAccounts(remaining)
            await load()
            setError(`${completed} de ${accountIDs.length} cambios aplicados. La cuenta ${allAccounts.find((a) => a.id === accountID)?.email ?? accountID} no cambió; revisa su estado antes de reintentar. Las cuentas pendientes siguen seleccionadas.`)
            return
          }
          completed += 1
          setBatchProgress(completed)
        }
        setNotice(`${completed} ${completed === 1 ? "cuenta actualizada" : "cuentas actualizadas"}. El detalle y los eventos quedan registrados por cuenta.`)
        setSelectedAccounts([])
        setPending(null)
        setReason("")
        await load()
        return
      }
      const r = await fetch(endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-csrf-token": session.csrfToken,
        },
        body: JSON.stringify({
          ...pending,
          reason: reason.trim(),
          ...(pending.action === "policy" ? { values: policyValues } : {}),
          ...(pending.action === "grant_complimentary" ? {
            expiresAt: courtesyIndefinite ? null : new Date(`${courtesyDate}T23:59:59`).toISOString(),
          } : {}),
        }),
      })
      if (!r.ok) {
        const failure = await r.json().catch(() => null) as { error?: string; code?: string } | null
        const code = failure?.error ?? failure?.code ?? "unknown_error"
        throw Error(
          r.status === 409
            ? pending.action === "reset_usage"
              ? "Una cuenta tiene una solicitud en curso. Espera a que termine y vuelve a intentarlo."
              : pending.action === "grant_complimentary"
                ? code === "suspension_requires_review"
                  ? "Esta cuenta tiene una suspensión de acceso. Revisa su motivo antes de cambiar la cortesía."
                  : "La cuenta tiene una suscripción de Apple vigente. Revisa ese acceso antes de otorgar una cortesía."
              : pending.action === "suspend"
                ? "Esta cuenta ya no tiene acceso Plus activo. Actualiza la lista antes de intentar de nuevo."
              : "Otra persona cambió las protecciones. Cierra este formulario, actualiza el panel y revisa los valores nuevos."
            : r.status === 404 && pending.action === "reset_usage"
              ? "Alguna cuenta ya no está disponible. Actualiza la lista y vuelve a seleccionarla."
            : code === "invalid_expiry"
              ? "La fecha final no es válida para la cortesía. Elige una fecha futura e inténtalo de nuevo."
            : code === "origin_required" || code === "csrf_required" || code === "authentication_required" || code === "CSRF_FAILED" || code === "AUTHENTICATION_REQUIRED"
              ? "Tu sesión del portal ya no permite este cambio. Vuelve a iniciar sesión y reinténtalo."
            : code === "access_denied" || code === "forbidden"
              ? "Tu cuenta no tiene permiso para activar esta cortesía."
            : code === "store_unavailable" || r.status >= 500
              ? "El servicio de Brunia no pudo guardar el cambio. Inténtalo más tarde."
            : `No se aplicó el cambio (${code}, ${r.status}). Actualiza el panel antes de reintentar.`,
        )
      }
      const success = await r.json().catch(() => null) as { notification?: string } | null
      setNotice(pending.action === "reset_usage"
        ? `Cupo de IA restablecido para ${pending.accountIDs?.length ?? 0} cuenta(s). El gasto histórico y la protección global se conservan.`
        : pending.action === "end_complimentary"
          ? "La cortesía terminó. La cuenta usa Gratis y puede recibir otra cortesía en el futuro."
        : pending.action === "grant_complimentary"
          ? courtesyAccount?.entitlement === "complimentary" && hasActivePlus(courtesyAccount)
            ? "Duración de la cortesía actualizada."
          : courtesyAccount?.courtesy_paused_at
            ? "Se otorgó una nueva cortesía con la duración elegida."
          : success?.notification === "accepted"
            ? "Plus de cortesía activado. Apple aceptó el aviso push para los dispositivos registrados."
            : success?.notification === "no_devices"
              ? "Plus de cortesía activado. La cuenta aún no tiene dispositivos registrados para push."
              : success?.notification === "unavailable"
                ? "Plus de cortesía activado. No se pudo enviar el aviso push; la app mostrará el acceso al actualizarse."
                : "Plus de cortesía activado. La app mostrará el acceso al actualizarse."
        : pending.action === "archive_account"
          ? "Cuenta movida al archivo. Su acceso y sus datos siguen intactos."
        : pending.action === "show_account"
          ? "Cuenta de nuevo en la lista activa."
        : pending.action === "auto_visibility"
          ? "La cuenta vuelve a seguir la regla automática."
        : "Cambio guardado. Se aplica en el servidor a las nuevas solicitudes.")
      if (pending.action === "reset_usage") setSelectedAccounts([])
      setPending(null)
      setReason("")
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar.")
    } finally {
      setBusy(false)
    }
  }
  const policyValues = Object.fromEntries(
    policyFields
      .map((f) => [
        f.key,
        Number(policyDraft[f.key]) * (f.money ? 1_000_000 : 1),
      ])
      .map(([k, v]) => [k, Math.round(Number(v))]),
  )
  const validPolicy =
    policyFields.every(
      (f) =>
        policyDraft[f.key]?.trim() &&
        Number.isFinite(Number(policyDraft[f.key])) &&
        Number(policyDraft[f.key]) >= f.min &&
        Number(policyDraft[f.key]) <= f.max &&
        (f.money || Number.isInteger(Number(policyDraft[f.key]))),
    ) &&
    policyValues.day_micro <= policyValues.month_micro &&
    policyValues.account_day_micro <= policyValues.account_month_micro &&
    policyValues.credit_day <= policyValues.credit_month &&
    policyValues.account_concurrency <= policyValues.global_concurrency &&
    policyValues.cooldown_first <= policyValues.cooldown_second &&
    policyValues.cooldown_second <= policyValues.cooldown_third
  function editPolicy(trigger: HTMLButtonElement) {
    dialogTrigger.current = trigger
    if (!data) return
    setPolicyDraft(
      Object.fromEntries(
        policyFields.map((f) => [
          f.key,
          String(
            Number(data.policy[f.key as keyof Snapshot["policy"]] ?? (f.key === "inactive_archive_days" ? 90 : 0)) /
              (f.money ? 1_000_000 : 1),
          ),
        ]),
      ),
    )
    setReason("")
    setPending({ action: "policy", expectedVersion: data.policy.version })
  }
  const listedAccounts = archiveView ? data?.archivedAccounts ?? [] : data?.accounts ?? []
  const searchedAccounts =
    listedAccounts.filter(
      (a) =>
        a.email.toLowerCase().includes(query.toLowerCase()) ||
        a.id.includes(query),
    ) ?? []
  const visibleKinds = accessKinds.filter(({ id }) => listedAccounts.some((account) => accessKind(account) === id))
  const accounts = accountFilters.length ? searchedAccounts.filter((account) => accountFilters.includes(accessKind(account))) : searchedAccounts
  const remainingKinds = visibleKinds.filter(({ id }) => !accountFilters.includes(id))
  function toggleAccountFilter(kind: AccessKind) {
    setAccountFilters((current) => {
      const next = current.includes(kind) ? current.filter((id) => id !== kind) : [...current, kind]
      return next.length === visibleKinds.length ? [] : next
    })
    setFiltersRevealed(false)
  }
  const allAccounts = [...(data?.accounts ?? []), ...(data?.archivedAccounts ?? [])]
  const selectedNames = allAccounts.filter((a) => (pending?.accountIDs ?? selectedAccounts).includes(a.id)).map((a) => a.email)
  const selectedRows = allAccounts.filter((a) => selectedAccounts.includes(a.id))
  const eligible = {
    reset_usage: selectedRows,
    grant_complimentary: selectedRows.filter((a) => !a.suspended_at && (!hasActivePlus(a) || a.entitlement === "complimentary")),
    suspend: selectedRows.filter((a) => !a.suspended_at && hasActivePlus(a)),
    restore: selectedRows.filter((a) => !!a.suspended_at),
    release: selectedRows.filter((a) => !!a.cooldown_until && new Date(a.cooldown_until) > new Date()),
    archive_account: selectedRows.filter((a) => !a.archive_source),
    show_account: selectedRows.filter((a) => !!a.archive_source),
  }
  const openAccount = pending?.action === "account" ? allAccounts.find((a) => a.id === pending.accountID) : null
  const courtesyAccount = pending?.action === "grant_complimentary" ? allAccounts.find((a) => a.id === pending.accountID) : null
  const courtesyExpiry = courtesyDate ? new Date(`${courtesyDate}T23:59:59`) : null
  const courtesyNow = new Date()
  const validCourtesyExpiry = courtesyIndefinite || !!courtesyExpiry &&
    Number.isFinite(courtesyExpiry.getTime()) && courtesyExpiry > courtesyNow &&
    courtesyExpiry.getTime() - courtesyNow.getTime() <= 5 * 366 * 24 * 60 * 60 * 1000
  const courtesyUnchanged = courtesyAccount?.entitlement === "complimentary" && !courtesyAccount.suspended_at && !courtesyAccount.courtesy_paused_at &&
    (courtesyIndefinite ? !courtesyAccount.expires_at : !!courtesyAccount.expires_at && courtesyDate === courtesyAccount.expires_at.slice(0, 10))
  const allVisibleSelected = accounts.length > 0 && accounts.every((a) => selectedAccounts.includes(a.id))
  function openBulk(action: BulkAction, trigger: HTMLButtonElement) {
    const accountIDs = eligible[action].map((account) => account.id)
    if (!accountIDs.length) return
    if (bulkMenu.current) bulkMenu.current.open = false
    dialogTrigger.current = trigger
    setReason("")
    setError("")
    setBatchProgress(0)
    if (action === "grant_complimentary") {
      setCourtesyIndefinite(true)
      setCourtesyDate("")
    }
    setPending({ action, accountIDs })
  }
  function toggleSelectedAccount(accountID: string) {
    setSelectedAccounts((ids) => ids.includes(accountID) ? ids.filter((id) => id !== accountID) : [...ids, accountID])
  }
  return (
    <main className="brunia-ops" id="main-content" lang="es">
      <header className="brunia-ops__header">
        <div>
          <Link href="/es/portal">← Portal Brunova</Link>
          <p className="brunia-ops__eyebrow">BRUNIA · CENTRO DE OPERACIÓN</p>
          <div className="brunia-ops__product-title">
            <Image src="/brunia/mark-cream.svg" alt="" aria-hidden="true" width={64} height={64} className="brunia-ops__product-mark" />
            <h1>Operación de Brunia</h1>
          </div>
          <p>Actividad, consumo y protecciones de la aplicación.</p>
        </div>
        <div className="brunia-ops__status">
          <span className="brunia-ops__status-label">Estado del servicio</span>
          <button
            onClick={(event) => editPolicy(event.currentTarget)}
            disabled={!data || !canManage}
            aria-label="Configurar protecciones"
            className={
              data?.policy.paused
                ? "brunia-ops__badge warning"
                : "brunia-ops__badge"
            }
          >
            {!data
              ? "Conectando"
              : data.policy.paused
                ? "IA en pausa"
                : "Protecciones activas"}
          </button>
          <small>
            {data
              ? `Actualizado ${when(data.generatedAt)}`
              : "Leyendo el servidor…"}
          </small>
          <button className="brunia-ops__refresh" onClick={() => void load()} disabled={busy}>
            <span aria-hidden="true">↻</span> Actualizar datos
          </button>
        </div>
      </header>
      {notice && <div role="status" className="brunia-ops__notice"><span aria-hidden="true">✓</span><p>{notice}</p><button type="button" aria-label="Cerrar aviso" onClick={() => setNotice("")}>×</button></div>}
      {error && !pending && (
        <p className="brunia-ops__alert" role="alert">
          {error}
        </p>
      )}
      <nav aria-label="Secciones de Brunia" className="brunia-ops__tabs">
        {(
          [
            ["general", "Panorama general"],
            ["consumption", "Consumo de IA"],
            ["finops", "Costos y escala"],
            ["users", "Usuarios"],
            ["events", "Alertas y trazabilidad"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            aria-current={tab === id ? "page" : undefined}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </nav>
      {!data ? (
        <p role="status">Cargando operación de Brunia…</p>
      ) : (
        <>
          {data.usage.day >= data.policy.day_micro * 0.8 && (
            <p className="brunia-ops__alert">
              El consumo reservado de hoy alcanzó el 80% del presupuesto. El
              corte automático impedirá nuevas solicitudes que lo excedan.
            </p>
          )}
          {tab === "general" && (
            <>
              <section
                className="brunia-ops__metrics"
                aria-label="Indicadores principales"
              >
                <Metric
                  label="Usuarios registrados"
                  value={String(data.registered)}
                  detail="Cuentas de la aplicación"
                />
                <Metric
                  label="Gasto protegido de hoy"
                  value={money(data.usage.day)}
                  detail={`de ${money(data.policy.day_micro)} diarios`}
                />
                <Metric
                  label="Gasto protegido del mes"
                  value={money(data.usage.month)}
                  detail={`de ${money(data.policy.month_micro)} mensuales`}
                />
                <Metric
                  label="Solicitudes en curso"
                  value={String(data.usage.inflight)}
                  detail={`${data.usage.minute} solicitudes en el último minuto`}
                />
              </section>
              <section className="brunia-ops__card">
                <h2>Protección antes de cada solicitud</h2>
                <p>
                  El servidor comprueba acceso, presupuesto y concurrencia antes
                  de llamar a la IA. Las esperas y el corte de emergencia dejan
                  disponibles los cuidados, recordatorios, historial y
                  sincronización.
                </p>
                <div className="brunia-ops__limits">
                  <span>
                    <strong>{data.policy.per_minute}</strong> solicitudes /
                    minuto por cuenta
                  </span>
                  <span>
                    <strong>{data.policy.account_concurrency}</strong>{" "}
                    {data.policy.account_concurrency === 1
                      ? "solicitud simultánea por cuenta"
                      : "solicitudes simultáneas por cuenta"}
                    <small>
                      Hasta {data.policy.global_concurrency} globales
                    </small>
                  </span>
                  <span>
                    <strong>
                      {data.policy.cooldown_first} s →{" "}
                      {data.policy.cooldown_second} s →{" "}
                      {data.policy.cooldown_third} s
                    </strong>{" "}
                    espera progresiva por ráfagas repetidas
                  </span>
                </div>
                {canManage && (
                  <button
                    className="brunia-ops__danger"
                    onClick={(event) => {
                      dialogTrigger.current = event.currentTarget
                      setPending({
                        action: "pause",
                        paused: !data.policy.paused,
                      })
                    }}
                  >
                    {data.policy.paused
                      ? "Reactivar IA"
                      : "Pausar nuevas solicitudes de IA"}
                  </button>
                )}
              </section>
              <section className="brunia-ops__card">
                <h2>Suscripciones de Apple</h2>
                <p>
                  La prueba gratuita de 14 días y los precios de los planes mensual y anual se configuran en App Store Connect. Apple presenta los términos antes de confirmar la suscripción y realiza el cobro al terminar la prueba, salvo que la cancelen antes.
                </p>
                <p>La app y el servidor de Brunia verifican cada compra con Apple. Este panel no determina si una compra está disponible.</p>
              </section>
            </>
          )}
          {tab === "consumption" && (
            <>
              <section className="brunia-ops__card">
                <h2>Consumo estimado, no factura</h2>
                <p>
                  Importes en USD. Cada llamada reserva una cantidad
                  conservadora y la ajusta con los tokens o caracteres medidos.
                  Las llamadas sin medición fiable y los fallos inciertos
                  conservan su reserva. No son cargos al usuario ni sustituyen
                  la factura de Google. Los reintentos con resultado guardado no
                  vuelven a llamar al proveedor.
                </p>
                <Meter
                  label="Hoy"
                  used={data.usage.day}
                  limit={data.policy.day_micro}
                />
                <Meter
                  label="Este mes"
                  used={data.usage.month}
                  limit={data.policy.month_micro}
                />
              </section>
              <section className="brunia-ops__card">
                <h2>Por función · últimas 24 horas</h2>
                <div
                  className="brunia-ops__scroll"
                  role="region"
                  aria-label="Consumo por función"
                  tabIndex={0}
                >
                  <table>
                    <thead>
                      <tr>
                        <th>Función</th>
                        <th>Solicitudes</th>
                        <th>Gasto estimado</th>
                        <th>Errores / inciertas</th>
                        <th>Tiempo medio</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.routes.map((r) => (
                        <tr key={r.route}>
                          <td>{names[r.route] ?? r.route}</td>
                          <td>{r.requests}</td>
                          <td>{money(r.cost_micro)}</td>
                          <td>{r.errors}</td>
                          <td>
                            {r.latency_ms === null
                              ? "—"
                              : `${(r.latency_ms / 1000).toFixed(1)} s`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {data.routes.length === 0 && (
                  <p>
                    Aún no hay consumo registrado. Las métricas comienzan con
                    esta implementación.
                  </p>
                )}
              </section>
              <section className="brunia-ops__card">
                <h2>Cupo mensual por cuenta · prueba actual</h2>
                <p>
                  {data.policy.credit_month} créditos al mes, máximo{" "}
                  {data.policy.credit_day} por día. Conversación o plan: 3 ·
                  audio: 4. La voz combina conversación y audio. Los fallos no
                  descuentan créditos, aunque pueden generar gasto del
                  proveedor. La generación de avatares está retirada. El
                  presupuesto de protección por cuenta es{" "}
                  {money(data.policy.account_day_micro)} USD diarios y{" "}
                  {money(data.policy.account_month_micro)} USD mensuales. El uso
                  combinado puede alcanzar esa protección antes del cupo por
                  función.
                </p>
                <p>
                  Los cupos se renuevan al inicio del mes UTC. La oferta de pago
                  debe publicar sus límites antes de habilitar compras.
                </p>
              </section>
            </>
          )}
          {tab === "finops" && <BruniaFinops data={data} />}
          {tab === "users" && (
            <section className="brunia-ops__card">
              <h2>Usuarios de la aplicación</h2>
              <p>
                {archiveView
                  ? `Cuentas sin actividad durante ${data.policy.inactive_archive_days ?? 90} días o movidas aquí manualmente. Las suscripciones vigentes siguen visibles en Activas.`
                  : "Acceso, vencimiento y uso de IA por cuenta."}
              </p>
              <div className="brunia-ops__list-tabs" aria-label="Vista de cuentas">
                <button type="button" aria-pressed={!archiveView} onClick={() => { setArchiveView(false); setSelectedAccounts([]); setAccountFilters([]); setQuery("") }}>Activas</button>
                <button type="button" aria-pressed={archiveView} onClick={() => { setArchiveView(true); setSelectedAccounts([]); setAccountFilters([]); setQuery("") }}>Archivadas <span>{data.archivedCount ?? 0}</span></button>
              </div>
              <div className="brunia-ops__user-controls">
              <div className="brunia-ops__user-summary" aria-label="Filtrar cuentas por acceso" onMouseEnter={(event) => { if (accountFilters.length && !(event.target instanceof Element && event.target.closest(".brunia-ops__filter-stack"))) setFiltersRevealed(true) }} onMouseMove={(event) => { if (accountFilters.length && !filtersRevealed && !(event.target instanceof Element && event.target.closest(".brunia-ops__filter-stack"))) setFiltersRevealed(true) }} onMouseLeave={() => setFiltersRevealed(false)}>
                {!accountFilters.length && <span className="brunia-ops__all-pill" aria-label={`${searchedAccounts.length} Todas`}><strong>{searchedAccounts.length}</strong><span>Todas</span></span>}
                {(accountFilters.length ? visibleKinds.filter(({ id }) => accountFilters.includes(id)) : visibleKinds).map(({ id, label }) =>
                  <button key={id} type="button" aria-label={`${searchedAccounts.filter((account) => accessKind(account) === id).length} ${label}`} aria-pressed={accountFilters.includes(id)} onClick={() => toggleAccountFilter(id)}><strong>{searchedAccounts.filter((account) => accessKind(account) === id).length}</strong><span>{label}</span></button>)}
                {!!accountFilters.length && !!remainingKinds.length && <button className="brunia-ops__filter-stack" type="button" title={`${remainingKinds.length} filtros más`} aria-label={filtersRevealed ? "Ocultar filtros no seleccionados" : `Mostrar ${remainingKinds.length} filtros no seleccionados`} aria-expanded={filtersRevealed} onClick={() => setFiltersRevealed((shown) => !shown)}><span aria-hidden="true">›</span></button>}
                {!!accountFilters.length && remainingKinds.map(({ id, label }) =>
                  <button key={id} className={`brunia-ops__filter-option${filtersRevealed ? " is-revealed" : ""}`} type="button" aria-hidden={!filtersRevealed} tabIndex={filtersRevealed ? 0 : -1} aria-label={`${searchedAccounts.filter((account) => accessKind(account) === id).length} ${label}`} aria-pressed={false} onClick={() => toggleAccountFilter(id)}><strong>{searchedAccounts.filter((account) => accessKind(account) === id).length}</strong><span>{label}</span></button>)}
              </div>
              <label className="brunia-ops__search">
                <span>Buscar cuenta</span>
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Correo o identificador"
                  type="search"
                />
              </label>
              </div>
              {!!data.recentEndedTrials?.length && <details className="brunia-ops__ended-trials"><summary>Ver pruebas que terminaron recientemente</summary>
                <ul>{data.recentEndedTrials.map((trial) => <li key={trial.email}>{trial.email} · {when(trial.ended_at)}</li>)}</ul>
                {data.trialSummary && data.trialSummary.ended > data.recentEndedTrials.length && <small>Se muestran las {data.recentEndedTrials.length} más recientes.</small>}
              </details>}
              {canManage && (
                <div className="brunia-ops__selection-bar">
                  <button
                    className="brunia-ops__select-all"
                    disabled={!accounts.length || busy}
                    title={allVisibleSelected ? "Quita la selección de todas las cuentas" : "Selecciona todas las cuentas que coinciden con los filtros y la búsqueda"}
                    onClick={() => setSelectedAccounts((ids) => allVisibleSelected ? [] : [...new Set([...ids, ...accounts.map((a) => a.id)])])}
                  >{allVisibleSelected ? "Deseleccionar todos" : "Seleccionar todos"}</button>
                  {selectedAccounts.length > 0 && <span>{selectedAccounts.length} {selectedAccounts.length === 1 ? "usuario seleccionado" : "usuarios seleccionados"}</span>}
                  {selectedAccounts.length > 0 && <details ref={bulkMenu} className="brunia-ops__bulk-menu"><summary>Gestionar selección</summary><div>
                    <button type="button" onClick={(event) => openBulk("reset_usage", event.currentTarget)}>Restablecer uso de IA <span>{eligible.reset_usage.length}</span></button>
                    {eligible.grant_complimentary.length > 0 && <button type="button" onClick={(event) => openBulk("grant_complimentary", event.currentTarget)}>Plus de cortesía <span>{eligible.grant_complimentary.length}</span></button>}
                    {eligible.suspend.length > 0 && <button type="button" onClick={(event) => openBulk("suspend", event.currentTarget)}>Suspender Plus <span>{eligible.suspend.length}</span></button>}
                    {eligible.restore.length > 0 && <button type="button" onClick={(event) => openBulk("restore", event.currentTarget)}>Retirar suspensión <span>{eligible.restore.length}</span></button>}
                    {eligible.release.length > 0 && <button type="button" onClick={(event) => openBulk("release", event.currentTarget)}>Levantar espera <span>{eligible.release.length}</span></button>}
                    {!archiveView && eligible.archive_account.length > 0 && <button type="button" onClick={(event) => openBulk("archive_account", event.currentTarget)}>Mover al archivo <span>{eligible.archive_account.length}</span></button>}
                    {archiveView && eligible.show_account.length > 0 && <button type="button" onClick={(event) => openBulk("show_account", event.currentTarget)}>Mover a activas <span>{eligible.show_account.length}</span></button>}
                  </div></details>}
                  {selectedAccounts.length > 0 && !allVisibleSelected && <button className="brunia-ops__clear-selected" onClick={() => setSelectedAccounts([])}>Limpiar selección</button>}
                </div>
              )}
              <div
                className="brunia-ops__scroll"
                role="region"
                aria-label="Usuarios de la aplicación"
                tabIndex={0}
              >
                <table className="brunia-ops__account-table">
                  <thead>
                    <tr>
                      <th>Cuenta</th>
                      <th>Acceso</th>
                      <th>Hasta cuándo</th>
                      <th>{archiveView ? "Última actividad" : "Última IA"}</th>
                      <th>Uso del mes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accounts.map((a) => (
                      <tr
                        key={a.id}
                        className={`brunia-ops__account-row${canManage ? " is-selectable" : ""}${selectedAccounts.includes(a.id) ? " is-selected" : ""}`}
                        aria-selected={canManage ? selectedAccounts.includes(a.id) : undefined}
                        tabIndex={canManage ? 0 : undefined}
                        onClick={canManage ? () => toggleSelectedAccount(a.id) : undefined}
                        onKeyDown={canManage ? (event) => {
                          if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
                            event.preventDefault()
                            toggleSelectedAccount(a.id)
                          }
                        } : undefined}
                      >
                        <td data-label="Cuenta">
                          <button className="brunia-ops__account-email" aria-label={`Ver cuenta de ${a.email}`} onClick={(event) => {
                            event.stopPropagation()
                            dialogTrigger.current = event.currentTarget
                            setHistoryExpanded(false)
                            setHistoryMoreError(false)
                            setPending({ action: "account", accountID: a.id })
                          }}>{a.email}</button>
                          {archiveView && <small>{a.archive_source === "manual" ? "Archivada manualmente" : "Archivada por inactividad"}</small>}
                        </td>
                        <td data-label="Acceso">
                          <span className={`brunia-ops__access ${a.suspended_at || a.courtesy_paused_at || a.expires_at && new Date(a.expires_at) <= new Date() ? "is-ended" : a.entitlement === "free" ? "is-free" : "is-active"}`}>{a.suspended_at
                            ? "Gratis · Plus suspendido"
                            : a.entitlement === "trial"
                              ? a.expires_at && new Date(a.expires_at) <= new Date() ? "Prueba terminada" : "Prueba"
                              : a.entitlement === "apple"
                                ? `Apple · ${applePlan(a.apple_product_id)}`
                                : a.entitlement === "complimentary"
                                  ? a.courtesy_paused_at ? "Cortesía terminada" : a.expires_at && new Date(a.expires_at) <= new Date() ? "Cortesía terminada" : "Plus de cortesía"
                                : "Gratis"}</span>
                          {a.entitlement === "free" && <small>{a.trial_claimed_at ? "Prueba utilizada" : "Puede iniciar prueba"}</small>}
                          {a.entitlement === "apple" && <small>{applePhase(a)}</small>}
                        </td>
                        <td data-label="Hasta cuándo">{a.entitlement === "apple" ? appleEndLabel(a) : a.entitlement === "complimentary" && !a.expires_at ? "Indefinido" : a.expires_at ? when(a.expires_at) : "—"}
                          {a.entitlement === "apple" && <small>{appleVerification(a)}{a.apple_environment === "Sandbox" ? " · Sandbox" : ""}</small>}
                          {a.trial_expires_at && a.entitlement !== "trial" && <small>Prueba: {when(a.trial_expires_at)}</small>}
                        </td>
                        <td data-label={archiveView ? "Última actividad" : "Última IA"}>{when(archiveView ? a.last_activity_at ?? null : a.last_seen_at)}</td>
                        <td data-label="Uso del mes">
                          {money(a.month_micro)}
                          <small>{a.requests_day} solicitudes hoy</small>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!accounts.length && <p className="brunia-ops__empty-users" role="status">{archiveView && !listedAccounts.length ? "El archivo está vacío. Las cuentas inactivas aparecerán aquí automáticamente." : `No hay cuentas que coincidan con este filtro${query ? " y la búsqueda" : ""}.`}</p>}
            </section>
          )}
          {tab === "events" && (
            <section className="brunia-ops__card">
              <h2>Alertas y decisiones del sistema</h2>
              <p>
                Conservamos 90 días de métricas y eventos. Los resultados para
                evitar duplicados están cifrados y se eliminan después de 24
                horas. Aquí no se muestran conversaciones, documentos ni audio.
              </p>
              <EventsPanel
                accounts={data.accounts}
                revision={data.generatedAt}
              />
              <h2>Últimas solicitudes de IA · todas las cuentas</h2>
              <p>
                Identificadores y métricas técnicas, sin contenido personal. Las
                cuentas eliminadas se muestran desvinculadas.
              </p>
              <div
                className="brunia-ops__scroll"
                role="region"
                aria-label="Últimas solicitudes de IA"
                tabIndex={0}
              >
                <table>
                  <thead>
                    <tr>
                      <th>Solicitud</th>
                      <th>Función</th>
                      <th>Resultado</th>
                      <th>Proveedor</th>
                      <th>Entrada / salida</th>
                      <th>Estimado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.requests ?? []).map((r) => (
                      <tr key={r.id}>
                        <td>
                          <strong>{when(r.created_at)}</strong>
                          <small>{r.id}</small>
                          <small>{r.account_id ?? "Cuenta desvinculada"}</small>
                        </td>
                        <td>{names[r.route] ?? r.route}</td>
                        <td>
                          {names[r.status] ?? r.status}
                          <small>
                            {r.duration_ms === null
                              ? ""
                              : `${(r.duration_ms / 1000).toFixed(1)} s`}
                          </small>
                        </td>
                        <td>{r.provider_calls} llamadas</td>
                        <td>
                          {r.input_tokens === null ? "—" : r.input_tokens} /{" "}
                          {r.output_tokens === null ? "—" : r.output_tokens}{" "}
                          tokens
                        </td>
                        <td>{money(r.cost_micro)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!data.requests?.length && (
                <p>Aún no hay solicitudes registradas.</p>
              )}
            </section>
          )}
        </>
      )}
      {pending && (
        <div className="brunia-ops__modal-backdrop">
          <section
            ref={dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="operation-title"
            className="brunia-ops__modal"
          >
            <div className="brunia-ops__modal-head">
              <button
                className="brunia-ops__close"
                aria-label="Cerrar configuración"
                disabled={busy}
                onClick={() => {
                  setPending(null)
                  setReason("")
                }}
              >
                ×
              </button>
              <h2 id="operation-title">
                {openAccount ? openAccount.email
                  : pending.action === "policy"
                  ? "Configurar protecciones"
                  : pending.action === "reset_usage"
                    ? "Restablecer uso de IA"
                  : pending.action === "grant_complimentary"
                    ? "Plus de cortesía"
                  : pending.action === "archive_account"
                    ? "Mover al archivo"
                  : pending.action === "show_account"
                    ? "Mover a cuentas activas"
                  : pending.action === "auto_visibility"
                    ? "Volver al archivo automático"
                  : pending.action === "end_complimentary"
                    ? "Terminar cortesía"
                  : pending.action === "suspend"
                    ? "Suspender acceso Plus"
                    : pending.action === "restore"
                      ? "Retirar suspensión de Plus"
                      : pending.action === "release"
                        ? "Levantar espera de la cuenta"
                        : pending.paused
                          ? "Pausar la IA de Brunia"
                          : "Reactivar la IA de Brunia"}
              </h2>
            </div>
            <div className="brunia-ops__modal-body">
              {error && <p role="alert">{error}</p>}
              {openAccount && <div className="brunia-ops__account-panel">
                <div className="brunia-ops__account-hero">
                  <span className={`brunia-ops__access ${openAccount.suspended_at || openAccount.courtesy_paused_at || openAccount.expires_at && new Date(openAccount.expires_at) <= new Date() ? "is-ended" : openAccount.entitlement === "free" ? "is-free" : "is-active"}`}>{openAccount.suspended_at ? "Plus suspendido" : openAccount.entitlement === "trial" ? openAccount.expires_at && new Date(openAccount.expires_at) <= new Date() ? "Prueba terminada" : "Prueba" : openAccount.entitlement === "complimentary" ? openAccount.courtesy_paused_at ? "Cortesía terminada" : "Plus de cortesía" : openAccount.entitlement === "apple" ? `Apple · ${applePlan(openAccount.apple_product_id)}` : "Gratis"}</span>
                  <strong>{openAccount.courtesy_paused_at ? "Sin Plus: la cortesía terminó" : openAccount.entitlement === "apple" ? appleEndLabel(openAccount) : openAccount.entitlement === "complimentary" && !openAccount.expires_at ? "Sin fecha de fin" : openAccount.expires_at ? `${new Date(openAccount.expires_at) <= new Date() ? "Finalizó" : "Hasta"} ${when(openAccount.expires_at)}` : "Sin acceso Plus activo"}</strong>
                </div>
                {openAccount.suspended_at && <p className="brunia-ops__account-warning">Motivo de suspensión: {openAccount.suspension_reason}</p>}
                <dl className="brunia-ops__account-facts">
                  <div><dt>Prueba interna</dt><dd>{openAccount.trial_claimed_at ? openAccount.trial_expires_at ? `${new Date(openAccount.trial_expires_at) <= new Date() ? "Terminó" : "Termina"} ${when(openAccount.trial_expires_at)}` : "Ya utilizada" : openAccount.entitlement === "apple" ? "No iniciada; separada de la oferta de Apple" : "Disponible para aceptar en la app"}</dd></div>
                  {openAccount.entitlement === "apple" && <>
                    <div><dt>Plan actual</dt><dd>{applePlan(openAccount.apple_product_id)}</dd></div>
                    <div><dt>Oferta aplicada</dt><dd>{applePhase(openAccount)}</dd></div>
                    <div><dt>Renovación</dt><dd>{openAccount.apple_auto_renew === true ? "Automática" : openAccount.apple_auto_renew === false ? "Cancelada" : "Por verificar"}{openAccount.apple_next_product_id && openAccount.apple_next_product_id !== openAccount.apple_product_id ? ` · próximo plan ${applePlan(openAccount.apple_next_product_id)}` : ""}</dd></div>
                    <div><dt>Verificación de Apple</dt><dd>{appleVerification(openAccount)}{openAccount.apple_environment === "Sandbox" ? " · Entorno de pruebas" : ""}{openAccount.apple_checked_at ? ` · ${when(openAccount.apple_checked_at)}` : ""}</dd></div>
                  </>}
                  <div><dt>Uso del mes</dt><dd>{money(openAccount.month_micro)} · {openAccount.requests_day} solicitudes hoy</dd></div>
                  <div><dt>Última IA</dt><dd>{when(openAccount.last_seen_at)}</dd></div>
                  <div><dt>Última actividad en la app</dt><dd>{when(openAccount.last_activity_at ?? openAccount.last_sync_at ?? openAccount.last_seen_at)}</dd></div>
                  {openAccount.archive_source && <div><dt>Lista</dt><dd>{openAccount.archive_source === "manual" ? "Archivo manual" : "Archivo automático por inactividad"}</dd></div>}
                  <div><dt>App y dispositivos</dt><dd>{openAccount.app_version || "No reportada"} · {openAccount.devices} recientes</dd></div>
                  <div><dt>Última sincronización</dt><dd>{when(openAccount.last_sync_at)}{openAccount.last_sync_status ? ` · HTTP ${openAccount.last_sync_status}` : ""}</dd></div>
                  {openAccount.quota_reset_at && <div><dt>Cupo restablecido</dt><dd>{when(openAccount.quota_reset_at)}</dd></div>}
                  <div><dt>ID de cuenta</dt><dd><code>{openAccount.id}</code></dd></div>
                </dl>
                <section className="brunia-ops__plan-history" aria-label="Historial de planes">
                  <h3>Historial de planes</h3>
                  {planHistory === null && !planHistoryError && <p>Cargando cambios…</p>}
                  {planHistoryError && <p role="alert">No pudimos cargar el historial. Cierra y vuelve a abrir esta cuenta.</p>}
                  {planHistory?.length === 0 && <p>Aún no hay cambios de plan registrados.</p>}
                  {!!planHistory?.length && <>
                    <p className="brunia-ops__plan-history-summary">Último cambio: {names[planHistory[0]!.kind] ?? planHistory[0]!.kind} · {when(planHistory[0]!.created_at)}</p>
                    <ol className={historyExpanded ? "is-expanded" : ""}>
                    {(historyExpanded ? planHistory : planHistory.slice(0, 3)).map(entry => <li key={entry.id}>
                      <strong>{names[entry.kind] ?? entry.kind}</strong>
                      <time dateTime={entry.created_at}>{when(entry.created_at)}</time>
                      {entry.actor !== "system" && <small>Por {entry.actor}</small>}
                      {entry.reason && entry.actor !== "system" && <details><summary>Ver motivo</summary><p>{entry.reason}</p></details>}
                    </li>)}
                    </ol>
                    <div className="brunia-ops__plan-history-controls">
                      {!historyExpanded && (planHistory.length > 3 || planHistoryNextCursor) && <button type="button" onClick={() => setHistoryExpanded(true)}>Ver historial completo</button>}
                      {historyExpanded && planHistoryNextCursor && <button type="button" disabled={historyLoadingMore} onClick={() => void loadOlderPlanHistory()}>{historyLoadingMore ? "Cargando…" : "Cargar 25 cambios anteriores"}</button>}
                      {historyExpanded && <button type="button" onClick={() => setHistoryExpanded(false)}>Mostrar solo recientes</button>}
                    </div>
                    {historyMoreError && <p role="alert">No pudimos cargar cambios anteriores. Puedes intentarlo de nuevo.</p>}
                  </>}
                </section>
                {canManage && <div className="brunia-ops__account-panel-actions">
                  <button disabled={!!openAccount.suspended_at || openAccount.entitlement === "apple" && !!openAccount.expires_at && new Date(openAccount.expires_at) > new Date()} onClick={() => {
                    setReason("")
                    setCourtesyIndefinite(openAccount.entitlement !== "complimentary" || !openAccount.expires_at)
                    setCourtesyDate(openAccount.entitlement === "complimentary" && openAccount.expires_at ? localCalendarDate(openAccount.expires_at) : "")
                    setPending({ action: "grant_complimentary", accountID: openAccount.id })
                  }}>{openAccount.courtesy_paused_at ? "Otorgar nueva cortesía" : openAccount.entitlement === "complimentary" ? "Cambiar duración de cortesía" : "Activar Plus de cortesía"}</button>
                  <button onClick={() => { setReason(""); setPending({ action: "reset_usage", accountIDs: [openAccount.id] }) }}>Restablecer uso de IA</button>
                  {openAccount.entitlement === "complimentary" && (hasActivePlus(openAccount) || openAccount.suspended_at) && <button className="brunia-ops__danger" onClick={() => {
                    setReason("")
                    setPending({ action: "end_complimentary", accountID: openAccount.id })
                  }}>Terminar cortesía ahora</button>}
                  {(openAccount.suspended_at || hasActivePlus(openAccount)) && <button className="brunia-ops__danger" onClick={() => {
                    setReason("")
                    setPending({ action: openAccount.suspended_at ? "restore" : "suspend", accountID: openAccount.id })
                  }}>{openAccount.suspended_at ? "Revisar y restaurar acceso" : "Suspender acceso Plus"}</button>}
                  {openAccount.cooldown_until && new Date(openAccount.cooldown_until) > new Date() && <button onClick={() => {
                    setPending({ action: "release", accountID: openAccount.id })
                  }}>Levantar espera hasta {when(openAccount.cooldown_until)}</button>}
                  <button onClick={() => { setReason(""); setPending({ action: openAccount.archive_source ? "show_account" : "archive_account", accountID: openAccount.id }) }}>{openAccount.archive_source ? "Mover a activas" : "Mover al archivo"}</button>
                  {openAccount.visibility_mode === "visible" && <button onClick={() => { setReason(""); setPending({ action: "auto_visibility", accountID: openAccount.id }) }}>Usar regla automática</button>}
                </div>}
              </div>}
              {pending.action !== "account" && <p>
                La decisión quedará registrada con tu identidad. Los cuidados y
                datos siguen disponibles.
              </p>}
              {pending.action === "reset_usage" && <>
                <p>Se reiniciarán los cupos diarios y mensuales de IA para estas {selectedNames.length} cuentas. La próxima solicitud podrá usar el cupo completo. El gasto real, las solicitudes anteriores y el presupuesto global permanecerán en el historial.</p>
                <ul>{selectedNames.map((name) => <li key={name}>{name}</li>)}</ul>
              </>}
              {pending.accountIDs && pending.action !== "reset_usage" && <div className="brunia-ops__batch-review">
                <strong>{pending.accountIDs.length} {pending.accountIDs.length === 1 ? "cuenta recibirá" : "cuentas recibirán"} este cambio</strong>
                {selectedRows.length > pending.accountIDs.length && <small>{selectedRows.length - pending.accountIDs.length} sin cambios porque no cumplen las condiciones de esta acción.</small>}
                <ul>{selectedNames.map((name) => <li key={name}>{name}</li>)}</ul>
                {busy && <small role="status">Aplicando {batchProgress} de {pending.accountIDs.length}…</small>}
              </div>}
              {pending.action === "grant_complimentary" && <>
                <div className="brunia-ops__courtesy-intro">
                  <strong>{courtesyAccount?.email ?? `${pending.accountIDs?.length ?? 0} cuentas elegibles`}</strong>
                  <span>{courtesyAccount?.courtesy_paused_at ? "La cortesía anterior terminó. Elige la duración de una nueva." : courtesyAccount?.entitlement === "complimentary" ? `Acceso actual: ${courtesyAccount.expires_at ? `hasta ${when(courtesyAccount.expires_at)}` : "sin fecha de fin"}` : "El acceso de cortesía no cambia sus datos ni inicia una suscripción."}</span>
                </div>
                {courtesyAccount?.suspended_at && <p role="status">Esta cuenta tiene Plus suspendido. Retira la suspensión desde su detalle antes de cambiar la duración; terminar la cortesía sigue siendo una acción distinta.</p>}
                <fieldset className="brunia-ops__courtesy-options">
                  <legend>{courtesyAccount?.entitlement === "complimentary" ? "Nueva duración del acceso" : "¿Hasta cuándo tendrá acceso?"}</legend>
                  <label className={courtesyIndefinite ? "is-selected" : ""}><input type="radio" name="courtesy-duration" checked={courtesyIndefinite} onChange={() => setCourtesyIndefinite(true)} /><span><strong>Sin fecha de fin</strong><small>El acceso continúa hasta que lo cambies o termines.</small></span></label>
                  <label className={!courtesyIndefinite ? "is-selected" : ""}><input type="radio" name="courtesy-duration" checked={!courtesyIndefinite} onChange={() => setCourtesyIndefinite(false)} /><span><strong>Elegir último día</strong><small>Plus terminará automáticamente al finalizar ese día.</small></span></label>
                </fieldset>
                {!courtesyIndefinite && <label className="brunia-ops__courtesy-date">Último día de acceso<input type="date" min={localCalendarDate(new Date().toISOString())} value={courtesyDate} onInput={(e) => setCourtesyDate(e.currentTarget.value)} onChange={(e) => setCourtesyDate(e.target.value)} /></label>}
                {!validCourtesyExpiry && courtesyDate && <p role="alert">Elige un día futuro dentro de los próximos cinco años.</p>}
                {courtesyUnchanged && <p className="brunia-ops__muted">Elige una duración distinta para cambiar esta cortesía.</p>}
                {courtesyAccount?.entitlement === "complimentary" && (hasActivePlus(courtesyAccount) || courtesyAccount.suspended_at) && !courtesyAccount.courtesy_paused_at &&
                  <button type="button" className="brunia-ops__courtesy-suspend" onClick={() => {
                    setError("")
                    setReason("")
                    setPending({ action: "end_complimentary", accountID: courtesyAccount.id })
                  }}>
                    <strong>Terminar cortesía ahora</strong>
                    <small>El acceso termina de inmediato. Una futura cortesía sería nueva.</small>
                  </button>}
              </>}
              {pending.action === "end_complimentary" &&
                <p>La cortesía terminará ahora y la cuenta usará Gratis. No quedará marcada como Plus suspendido. Si vuelves a otorgarla, será una nueva cortesía. Se conservan mascotas, historial, cuidados y sincronización. Esto no modifica una suscripción ni los cobros de Apple.</p>}
              {(pending.action === "suspend" ||
                pending.action === "restore") && (
                <p>
                  {pending.action === "suspend"
                    ? "La cuenta pasará automáticamente a las funciones Gratis. El motivo se mostrará en la app al conectarse. Conserva mascotas, historial y sincronización."
                    : "Se quitará la restricción. Solo recuperará Plus si su prueba o suscripción sigue vigente; no se concede ni se extiende un plan."}{" "}
                  <strong>Esto no cancela la suscripción ni los cobros de Apple.</strong>{" "}
                  Revisa el caso y la facturación antes de confirmar. La persona podrá solicitar revisión desde la app.
                </p>
              )}
              {pending.action === "archive_account" && <p>La cuenta dejará la lista activa, pero conservará acceso, mascotas, historial y consumo. Podrás encontrarla en Archivadas y devolverla cuando quieras.</p>}
              {pending.action === "show_account" && <p>La cuenta volverá a Activas y permanecerá visible aunque lleve tiempo sin actividad. Podrás devolverla a la regla automática desde su detalle.</p>}
              {pending.action === "auto_visibility" && <p>La cuenta volverá a seguir el plazo de inactividad configurado. Si ya lo superó, pasará al archivo.</p>}
              {pending.action === "policy" && (
                <>
                  <p>
                    Los contadores muestran actividad real. Aquí cambias límites
                    y esperas para nuevas solicitudes; no borras el consumo ni
                    generas cargos extra.
                  </p>
                  <fieldset className="brunia-ops__policy-group">
                    <legend>Acceso Plus</legend>
                    <p><strong>Prueba gratuita de Apple: 14 días</strong></p>
                    <small>
                      Disponible para nuevos suscriptores elegibles de los planes mensual y anual.
                      El plazo se configura en App Store Connect y se muestra aquí solo como referencia.
                      Al terminar la prueba, Apple cobra el precio del plan elegido si no se cancela antes.
                    </small>
                  </fieldset>
                  {[
                    "Lista de cuentas",
                    "Presupuesto global",
                    "Límites por cuenta",
                    "Ráfagas y esperas",
                  ].map((group) => (
                    <fieldset className="brunia-ops__policy-group" key={group}>
                      <legend>{group}</legend>
                      <div className="brunia-ops__policy-grid">
                        {policyFields
                          .filter((f) => f.group === group)
                          .map((f) => (
                            <label key={f.key}>
                              {f.label}
                              <input
                                type="number"
                                aria-label={f.label}
                                required
                                min={f.min}
                                max={f.max}
                                step={f.money ? "0.01" : "1"}
                                value={policyDraft[f.key] ?? ""}
                                onChange={(e) =>
                                  setPolicyDraft((v) => ({
                                    ...v,
                                    [f.key]: e.target.value,
                                  }))
                                }
                              />
                              <small>{f.hint}</small>
                            </label>
                          ))}
                      </div>
                    </fieldset>
                  ))}
                  <p className="brunia-ops__muted">
                    Las esperas deben ir de menor a mayor; el límite diario no
                    puede superar al mensual. La infraestructura también puede
                    limitar la concurrencia. Guardar no interrumpe solicitudes
                    ya autorizadas.
                  </p>
                  {!validPolicy && (
                    <p role="status">
                      Revisa los valores y su relación antes de guardar.
                    </p>
                  )}
                </>
              )}
              {pending.action !== "account" && <label className="brunia-ops__reason-field">
                {pending.action === "suspend"
                  ? "Motivo visible para el usuario"
                  : "Motivo del cambio · registro interno"}
                <textarea
                  aria-label="Motivo"
                  placeholder={pending.action === "grant_complimentary" ? "Ej. Cortesía autorizada por soporte" : undefined}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  minLength={3}
                  maxLength={300}
                />
              </label>}
            </div>
            {pending.action !== "account" && <div className="brunia-ops__actions">
              <button
                disabled={busy}
                onClick={() => {
                  setPending(null)
                  setReason("")
                }}
              >
                Cancelar
              </button>
              <button
                disabled={
                  busy ||
                  reason.trim().length < 3 ||
                  (pending.action === "grant_complimentary" && !validCourtesyExpiry) ||
                  (pending.action === "grant_complimentary" && !!courtesyAccount?.suspended_at) ||
                  (pending.action === "grant_complimentary" && courtesyUnchanged) ||
                  (pending.action === "policy" && !validPolicy)
                }
                onClick={() => void confirm()}
              >
                {busy ? "Aplicando…" : pending.action === "grant_complimentary" ? courtesyAccount?.courtesy_paused_at ? "Otorgar nueva cortesía" : courtesyAccount?.entitlement === "complimentary" ? "Guardar duración" : "Activar Plus" : pending.action === "end_complimentary" ? "Terminar cortesía" : "Confirmar cambio"}
              </button>
            </div>}
          </section>
        </div>
      )}
    </main>
  )
}
function Metric({
  label,
  value,
  detail,
}: {
  label: string
  value: string
  detail: string
}) {
  return (
    <article className="brunia-ops__metric">
      <p>{label}</p>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  )
}
function Meter({
  label,
  used,
  limit,
}: {
  label: string
  used: number
  limit: number
}) {
  return (
    <div className="brunia-ops__meter">
      <div>
        <strong>{label}</strong>
        <span>
          {money(used)} / {money(limit)}
        </span>
      </div>
      <progress aria-label={label} value={Math.min(used, limit)} max={limit} />
    </div>
  )
}

const policyFields = [
  {
    key: "inactive_archive_days",
    label: "Archivar tras días sin actividad",
    group: "Lista de cuentas",
    min: 30,
    max: 365,
    hint: "Cuenta sincronizaciones y uso de la app; las suscripciones Apple activas permanecen visibles.",
  },
  {
    key: "day_micro",
    label: "Tope global diario · USD",
    group: "Presupuesto global",
    min: 0.06,
    max: 10000,
    money: true,
    hint: "Gasto estimado de todas las cuentas.",
  },
  {
    key: "month_micro",
    label: "Tope global mensual · USD",
    group: "Presupuesto global",
    min: 0.06,
    max: 100000,
    money: true,
    hint: "El consumo actual no se reinicia.",
  },
  {
    key: "global_concurrency",
    label: "Solicitudes simultáneas globales",
    group: "Presupuesto global",
    min: 1,
    max: 8,
    hint: "La capacidad de infraestructura puede ser menor.",
  },
  {
    key: "account_day_micro",
    label: "Tope diario por cuenta · USD",
    group: "Límites por cuenta",
    min: 0.06,
    max: 1000,
    money: true,
    hint: "Protección adicional al cupo de créditos.",
  },
  {
    key: "account_month_micro",
    label: "Tope mensual por cuenta · USD",
    group: "Límites por cuenta",
    min: 0.06,
    max: 10000,
    money: true,
    hint: "Estimación de gasto, no un cobro al usuario.",
  },
  {
    key: "credit_day",
    label: "Créditos diarios por cuenta",
    group: "Límites por cuenta",
    min: 1,
    max: 1000000,
    hint: "Conversación o plan: 3; audio: 4.",
  },
  {
    key: "credit_month",
    label: "Créditos mensuales por cuenta",
    group: "Límites por cuenta",
    min: 1,
    max: 1000000,
    hint: "Compartidos entre todos sus dispositivos.",
  },
  {
    key: "text_month",
    label: "Conversaciones y planes al mes",
    group: "Límites por cuenta",
    min: 1,
    max: 1000000,
    hint: "Tope adicional por función.",
  },
  {
    key: "speech_month",
    label: "Respuestas de voz al mes",
    group: "Límites por cuenta",
    min: 1,
    max: 1000000,
    hint: "Tope adicional para generar audio.",
  },
  {
    key: "account_concurrency",
    label: "Solicitudes simultáneas por cuenta",
    group: "Límites por cuenta",
    min: 1,
    max: 4,
    hint: "No puede superar el tope global.",
  },
  {
    key: "per_minute",
    label: "Intentos por minuto y cuenta",
    group: "Ráfagas y esperas",
    min: 1,
    max: 120,
    hint: "Superarlo activa una espera automática.",
  },
  {
    key: "cooldown_first",
    label: "Primera espera · segundos",
    group: "Ráfagas y esperas",
    min: 1,
    max: 3600,
    hint: "Primera ráfaga detectada.",
  },
  {
    key: "cooldown_second",
    label: "Segunda espera · segundos",
    group: "Ráfagas y esperas",
    min: 1,
    max: 86400,
    hint: "Si se repite dentro de 24 horas.",
  },
  {
    key: "cooldown_third",
    label: "Tercera espera · segundos",
    group: "Ráfagas y esperas",
    min: 1,
    max: 86400,
    hint: "Espera máxima por reincidencia.",
  },
]
const reasons: Record<string, string> = {
  plus_required: "La cuenta no tenía acceso Plus activo.",
  global_paused: "La IA estaba pausada por administración.",
  credits_exhausted: "Se alcanzó el cupo de créditos.",
  account_safety_budget:
    "Se alcanzó el presupuesto de protección de la cuenta.",
  global_budget: "Se alcanzó el presupuesto global.",
  repeated_requests: "Se detectaron demasiados intentos en poco tiempo.",
  allowance_exhausted: "Se alcanzó el cupo incluido de la función.",
  revalidation_required: "Se solicitó volver a verificar la suscripción.",
}
function EventsPanel({
  accounts,
  revision,
}: {
  accounts: Account[]
  revision: string
}) {
  const [account, setAccount] = useState(""),
    [days, setDays] = useState("7"),
    [kind, setKind] = useState("")
  const [rows, setRows] = useState<Event[]>([]),
    [cursor, setCursor] = useState<number | null>(null),
    [loading, setLoading] = useState(false),
    [failure, setFailure] = useState("")
  const sequence = useRef(0)
  const fetchEvents = useCallback(
    async (before?: number) => {
      const current = ++sequence.current
      if (!before) {
        setRows([])
        setCursor(null)
      }
      setLoading(true)
      setFailure("")
      const params = new URLSearchParams({
        view: "events",
        days,
        ...(account ? { accountID: account } : {}),
        ...(kind ? { kind } : {}),
        ...(before ? { before: String(before) } : {}),
      })
      try {
        const response = await fetch(endpoint + "?" + params, {
          cache: "no-store",
          signal: AbortSignal.timeout(12000),
        })
        if (!response.ok)
          throw Error("No pudimos cargar las alertas. Intenta de nuevo.")
        const result = (await response.json()) as {
          events: Event[]
          nextCursor: number | null
        }
        if (sequence.current !== current) return
        setRows((old) => (before ? [...old, ...result.events] : result.events))
        setCursor(result.nextCursor)
      } catch (e) {
        if (sequence.current === current)
          setFailure(
            e instanceof Error ? e.message : "No se pudieron leer las alertas.",
          )
      } finally {
        if (sequence.current === current) setLoading(false)
      }
    },
    [account, days, kind],
  )
  useEffect(() => {
    const timer = setTimeout(() => void fetchEvents(), 0)
    return () => clearTimeout(timer)
  }, [fetchEvents, revision])

  return (
    <>
      <div className="brunia-ops__filters">
        <label>
          Usuario
          <select value={account} onChange={(e) => setAccount(e.target.value)}>
            <option value="">Todas las cuentas</option>
            <option value="system">Solo decisiones globales</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.email}
              </option>
            ))}
          </select>
        </label>
        <label>
          Periodo
          <select value={days} onChange={(e) => setDays(e.target.value)}>
            <option value="1">Últimas 24 horas</option>
            <option value="7">Últimos 7 días</option>
            <option value="30">Últimos 30 días</option>
            <option value="90">Últimos 90 días</option>
          </select>
        </label>
        <details>
          <summary>Tipo de evento{kind ? " · filtrado" : ""}</summary>
          <label>
            Mostrar
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="">Todos los tipos</option>
              {[
                "denied",
                "cooldown",
                "budget_cutoff",
                "provider_error",
                "admin_policy",
                "admin_pause",
                "admin_resume",
                "admin_release",
                "admin_suspend",
                "admin_restore",
                "trial_granted",
                "apple_verified",
              ].map((k) => (
                <option key={k} value={k}>
                  {names[k] ?? k}
                </option>
              ))}
            </select>
          </label>
        </details>
        {(account || kind || days !== "7") && (
          <button
            onClick={() => {
              setAccount("")
              setKind("")
              setDays("7")
            }}
          >
            Limpiar filtros
          </button>
        )}
      </div>
      {failure && (
        <p role="alert">
          {failure}{" "}
          <button onClick={() => void fetchEvents()}>Reintentar</button>
        </p>
      )}
      <ol className="brunia-ops__events">
        {rows.map((e) => (
          <li key={e.id}>
            <span className="brunia-ops__event-dot" />
            <div>
              <strong>{names[e.kind] ?? e.kind}</strong>
              <small>
                {e.email ??
                  (e.account_id ||
                  ![
                    "admin_policy",
                    "admin_pause",
                    "admin_resume",
                    "policy_calibration",
                    "budget_cutoff",
                    "budget_estimate_exceeded",
                  ].includes(e.kind)
                    ? "Cuenta desvinculada"
                    : "Sistema · todas las cuentas")}
              </small>
              <p>
                {reasons[e.reason ?? ""] ?? e.reason ?? "Sin detalle adicional"}
              </p>
              {e.details && (
                <details>
                  <summary>Ver valores modificados</summary>
                  <ul>
                    {Object.entries(e.details).map(([key, v]) => (
                      <li key={key}>
                        {policyFields.find((f) => f.key === key)?.label ?? key}:{" "}
                        {key.endsWith("_micro")
                          ? `${money(v.before)} → ${money(v.after)}`
                          : `${v.before} → ${v.after}`}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <small>
                {when(e.created_at)} ·{" "}
                {e.actor === "system" ? "Automático" : e.actor}
              </small>
            </div>
          </li>
        ))}
      </ol>
      {loading && <p role="status">Cargando alertas…</p>}
      {!loading && !failure && !rows.length && (
        <p>No hay eventos para estos filtros.</p>
      )}
      {cursor && !loading && (
        <button onClick={() => void fetchEvents(cursor)}>
          Cargar anteriores
        </button>
      )}
    </>
  )
}
