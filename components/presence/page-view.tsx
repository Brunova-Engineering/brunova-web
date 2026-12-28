"use client"

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from "react"
import Link from "next/link"
import { EngineHeaderControl } from "@/components/layout/engine-header-control"
import { SocialPostPreview, parsePostPresentation } from "./post-preview"
import { ChannelDirection } from "./channel-direction"
import { PublicationStage } from "./publication-stage"
import { stageContext } from "./stage-context"
import { Exploration, type Finding, type RadarSampleFrame } from "./exploration"
import { CompositionWorkshop, CompositionProduction } from "./composition"
import { RadarAdaptations, type RadarPiece } from "./radar-adaptations"
import {
  FloatingEditorial,
  EditorialWidgetProvider,
} from "./floating-editorial"
import {
  CaptionEditor,
  composePublicationRevision,
  type EditablePresenceDraft,
} from "./caption-editor"
import type { PortalSession } from "@/lib/acquisition-api"
import type { Locale } from "@/lib/i18n"
import { PresenceWorkPlan, type WorkPlan } from "./work-plan"
import { recommendPiece, type Outcome } from "./recommendation"
import { isIdeaReadyForPlan } from "./idea-readiness"
import { CommercialResults } from "./commercial-results"
import {
  ReviewActions as ReviewForm,
  ReviewNotesProvider,
} from "./review-actions"
import { ManualEntry, ManualEntriesProvider } from "./manual-entry"
import { RecoveryActions, UndoNotice } from "./recovery-actions"
import {
  cancelPresenceManualRequest,
  type ManualCancellationSnapshot,
} from "@/lib/presence-manual-cancel"
import "./presence.css"
import "./creative-workflow.css"

type Idea = {
  updated_at?: string
  priority?: "NORMAL" | "HIGH"
  audience?: string
  offer?: string
  objective?: string
  next_action?: string
  evidence?: string
  origin?: string
  claim_type?: string
  plan_version?: number
  id: string
  title: string
  angle: string
  source_url: string
  source_note: string
  status: string
  created_at: string
}
type Draft = {
  priority?: "NORMAL" | "HIGH"
  effective_priority?: "NORMAL" | "HIGH"
  id: string
  idea_id: string
  platform: string
  body: string
  visual_brief: string | null
  risk: string
  status: string
  review_note: string | null
  published_url: string | null
  created_at: string
  updated_at?: string
}
type Interaction = {
  id: string
  platform: string
  external_url: string
  summary: string
  explicit_interest: number
  status: string
  created_at: string
}
type AdProposal = {
  id: string
  draft_id: string
  hypothesis: string
  audience: string
  budget_cents: number
  status: string
  created_at: string
}
type Asset = {
  id: string
  draft_id: string
  kind: string
  asset_url: string
  rights_basis: string
  rights_note: string
  status: string
  review_note: string | null
  created_at: string
}
type CalendarItem = {
  id: string
  draft_id: string
  proposed_for: string
  rationale: string
  status: string
  review_note: string | null
}
type MetricSnapshot = {
  id: string
  draft_id: string
  observed_at: string
  source_url: string
  impressions: number
  views: number
  comments: number
  shares: number
  saves: number
  clicks: number
}
type ChannelSnapshot = {
  id: string
  platform: string
  observed_at: string
  source_url: string
  followers: number
  published_posts: number | null
  source_note: string
}
type PublishingChannel = {
  transport?: "API" | "BROWSER"
  platform: string
  accountId: string | null
  accountName: string | null
  ready: boolean
  blocker: string | null
}
type PublicationPlan = {
  transport?: "API" | "BROWSER"
  draftId: string
  platform: string
  accountId: string | null
  accountName: string | null
  ready: boolean
  blocker: string | null
  scheduledFor: string
  timezone: string
  planToken: string
}
type PublicationJob = {
  transport?: "API" | "BROWSER"
  id: string
  draft_id: string
  platform: string
  account_name: string | null
  scheduled_for: string
  timezone: string
  status: string
  published_url: string | null
  published_at: string | null
  error_code: string | null
  updated_at: string
}
type ResponseSuggestion = {
  id: string
  interaction_id: string
  body: string
  rationale: string
  status: string
  review_note: string | null
}
type Run = {
  id: string
  started_at: string
  ended_at: string | null
  status: string
  summary: string | null
  control_version: number
  control_intent: string
  control_state?: string
}
type ManualRequest = {
  id: string
  status: string
  requested_at: string
  run_id: string | null
}
type Dashboard = {
  localRuntime?: { available: boolean }
  activeAwaitingReview: number
  activeAssetsAwaitingReview: number
  activePlatforms: string[]
  ideas: number
  drafts: number
  awaitingReview: number
  approved: number
  published: number
  interactions: number
  explicitInterest: number
  adProposals: number
  assetsAwaitingReview: number
  calendarProposals: number
  responseSuggestions: number
  metricSnapshots: number
  channelSnapshots: number
  latestRuns: Run[]
  manualRequest: ManualRequest | null
  workPlan: WorkPlan
}
function previewAssets(items: Asset[]) {
  return items.map((asset) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      asset.id,
    )
      ? { ...asset, previewUrl: `/api/presence-media/${asset.id}` }
      : asset,
  )
}
const endpoint = "/api/presence/v1"
const id = () => crypto.randomUUID()
const platformNames: Record<string, string> = {
  LINKEDIN: "LinkedIn",
  INSTAGRAM: "Instagram",
  TIKTOK: "TikTok",
  FACEBOOK: "Facebook",
  YOUTUBE: "YouTube",
}
const statusNames: Record<string, string> = {
  IN_REVIEW: "Por revisar",
  APPROVED: "Aprobado",
  DISCARDED: "Descartada",
  CHANGES_REQUESTED: "Cambios solicitados",
  PUBLISHED: "Publicado",
  PROPOSED: "Propuesto",
  BACKLOG: "Lista para preparar",
  RESEARCH_REQUIRED: "Por investigar",
  ARCHIVED: "Descartada",
}
const runStatusNames: Record<string, string> = {
  COMPLETED: "completada",
  FAILED: "fallida",
  CANCELLED: "cancelada",
  TIMED_OUT: "agotada",
}
function displayStatus(value: string, es: boolean) {
  const english: Record<string, string> = {
    IN_REVIEW: "To review",
    APPROVED: "Approved",
    DISCARDED: "Discarded",
    ARCHIVED: "Discarded",
    CHANGES_REQUESTED: "Changes requested",
    PUBLISHED: "Published",
    PROPOSED: "Proposed",
    BACKLOG: "Ready to prepare",
    RESEARCH_REQUIRED: "Awaiting research",
  }
  return (
    (es ? statusNames[value] : english[value]) ||
    (es ? "Registrado" : "Recorded")
  )
}
function publicationFailureMessage(errorCode: string | null, es: boolean) {
  const code = (errorCode || "").toUpperCase()
  if (/MISSED|SLOT|TIME/.test(code))
    return es
      ? "Se perdió el horario. Revisa la pieza para elegir una nueva hora."
      : "The scheduled time was missed. Review the post to choose a new time."
  if (/MEDIA|ASSET|IMAGE|VIDEO/.test(code))
    return es
      ? "Revisa los archivos de la pieza antes de volver a programarla."
      : "Review the post's media before scheduling it again."
  if (/CAPTION|TEXT|LENGTH/.test(code))
    return es
      ? "Ajusta el texto antes de volver a programar la pieza."
      : "Adjust the post text before scheduling it again."
  if (/BROWSER|MAC_/.test(code))
    return es
      ? "Revisa que el equipo de trabajo y Chrome de Brunova estén disponibles y la sesión siga abierta."
      : "Check that the worker computer and Brunova Chrome are available and signed in."
  if (/ACCOUNT|CREDENTIAL|CONNECTION|GRANT|TOKEN|AUTHORIZATION/.test(code))
    return es
      ? "Verifica la conexión y los permisos de publicación de la cuenta."
      : "Check the account connection and publishing permissions."
  return es
    ? "No se confirmó la publicación. Revisa los detalles y vuelve a intentar desde una nueva revisión."
    : "Publication was not confirmed. Review the details before trying again with a new review."
}

export function PresencePageView({
  locale,
  session,
  localPreview = false,
}: {
  locale: Locale
  session: PortalSession
  localPreview?: boolean
}) {
  const es = locale === "es"
  const canManage = session.actor.capabilities.includes("MANAGE_PRESENCE")
  const [tab, setTab] = useState<
    | "direction"
    | "publishing"
    | "verification"
    | "overview"
    | "ideas"
    | "drafts"
    | "production"
    | "community"
    | "ads"
    | "results"
  >("direction")
  useEffect(() => {
    // Each phase is a new task: never inherit the deep scroll position of the previous one.
    window.scrollTo({ top: 0, behavior: "instant" })
  }, [tab])
  const [draftStatus, setDraftStatus] = useState("IN_REVIEW")
  const [approvalNotice, setApprovalNotice] = useState<
    "piece" | "copy" | "scheduled" | null
  >(null)
  const [noticeDraftId, setNoticeDraftId] = useState<string | null>(null)
  const [ideaStatus, setIdeaStatus] = useState("ACTIVE")
  const [planEditing, setPlanEditing] = useState(false)
  const [assetStatus, setAssetStatus] = useState("IN_REVIEW")
  const [draftChannel, setDraftChannel] = useState("ALL")
  const [dashboard, setDashboard] = useState<Dashboard | null>(null)
  const isActivePlatform = (platform: string | undefined) =>
    Boolean(platform && dashboard?.activePlatforms.includes(platform))
  const [radarItems, setRadarItems] = useState<Idea[]>([])
  const [compositionSeed, setCompositionSeed] = useState<{
    id: string
    platform: string
    compositionId?: string
  } | null>(null)
  const [radarPieces, setRadarPieces] = useState<RadarPiece[]>([])
  const [selectedRadarIdea, setSelectedRadarIdea] = useState<string | null>(
    null,
  )
  const [radarSchedule, setRadarSchedule] = useState<{
    intervalDays: number
    lastSuccessfulReviewAt: string | null
    nextDueAt: string
    lastResult: string | null
  } | null>(null)
  const [radarRunning, setRadarRunning] = useState(false)
  const [radarResearchScope, setRadarResearchScope] = useState<
    "TRENDS" | "PROJECTS" | "FULL" | undefined
  >()
  const [radarSampleFrames, setRadarSampleFrames] = useState<
    RadarSampleFrame[]
  >([])
  const [radarIncomplete, setRadarIncomplete] = useState(false)
  const [ideas, setIdeas] = useState<Idea[]>([])
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [publishingChannels, setPublishingChannels] = useState<
    PublishingChannel[]
  >([])
  const [publicationJobs, setPublicationJobs] = useState<PublicationJob[]>([])
  const [publicationPlans, setPublicationPlans] = useState<
    Record<string, PublicationPlan | null>
  >({})
  const [publicationPlanErrors, setPublicationPlanErrors] = useState<
    Record<string, string>
  >({})
  const [planRefreshNonce, setPlanRefreshNonce] = useState(0)
  function draftTitle(item: Draft | string | undefined) {
    const draft =
      typeof item === "string" ? drafts.find((d) => d.id === item) : item
    const ideaTitle = ideas
      .find((idea) => idea.id === draft?.idea_id)
      ?.title.trim()
    if (ideaTitle) return ideaTitle
    if (draft) {
      const caption = parsePostPresentation(draft.body, draft.platform).caption
      const firstLine = caption
        ?.split(/\r?\n/)
        .find((line) => line.trim())
        ?.trim()
      if (firstLine) {
        const characters = Array.from(firstLine)
        return characters.length > 96
          ? `${characters.slice(0, 95).join("")}…`
          : firstLine
      }
      const platform = platformNames[draft.platform]
      if (platform)
        return es ? `Publicación de ${platform}` : `${platform} post`
    }
    return es ? "Publicación" : "Post"
  }
  const [interactions, setInteractions] = useState<Interaction[]>([])
  const [ads, setAds] = useState<AdProposal[]>([])
  const [assets, setAssets] = useState<Asset[]>([])
  const [calendar, setCalendar] = useState<CalendarItem[]>([])
  const [metrics, setMetrics] = useState<MetricSnapshot[]>([])
  const [channelSnapshots, setChannelSnapshots] = useState<ChannelSnapshot[]>(
    [],
  )
  const [responses, setResponses] = useState<ResponseSuggestion[]>([])
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)
  const [loadedView, setLoadedView] = useState<string | null>(null)
  const loadingRequest = useRef(0)
  const viewKey = `${session.actor.email}:${tab}:${tab === "ideas" ? ideaStatus : tab === "drafts" ? draftStatus : ""}`
  const canShowEmpty = loadedView === viewKey && !loading && !error
  const [reviewConflict, setReviewConflict] = useState(false)
  const [undo, setUndo] = useState<{
    kind: "ideas" | "drafts" | "radar"
    id: string
    title: string
    version: string
  } | null>(null)
  const pendingForm = useRef<HTMLFormElement | null>(null)
  const commands = useRef(
    new Map<string, { id: string; payload: Record<string, unknown> }>(),
  )
  const [busy, setBusy] = useState(false)
  const [manualFeedback, setManualFeedback] = useState<
    | "sent"
    | "cancelled"
    | "stopping"
    | "stopped"
    | "error"
    | "cancel-error"
    | null
  >(null)
  const [manualRequestLoading, setManualRequestLoading] = useState(false)
  const [manualCancelLoading, setManualCancelLoading] = useState(false)
  useEffect(() => {
    if (!manualFeedback || manualRequestLoading || manualCancelLoading) return
    const timeout = window.setTimeout(() => setManualFeedback(null), 5_000)
    return () => window.clearTimeout(timeout)
  }, [manualFeedback, manualRequestLoading, manualCancelLoading])
  const refreshPublishing = useCallback(async () => {
    try {
      const response = await fetch(`${endpoint}/publishing`, {
        cache: "no-store",
      })
      if (!response.ok) return
      const data = await response.json()
      if (Array.isArray(data.channels)) setPublishingChannels(data.channels)
      if (Array.isArray(data.jobs)) setPublicationJobs(data.jobs)
    } catch {}
  }, [])
  const latestLoad = useRef(0)
  const [editingDrafts, setEditingDrafts] = useState<Set<string>>(new Set())
  const [feedbackEditing, setFeedbackEditing] = useState<Set<string>>(new Set())
  const openDraftIds = useRef(new Set<string>())
  const [pages, setPages] = useState<
    Record<"ideas" | "drafts", { hasMore: boolean; nextCursor: string | null }>
  >({
    ideas: { hasMore: false, nextCursor: null },
    drafts: { hasMore: false, nextCursor: null },
  })
  const handleFeedbackOpen = useCallback((key: string, open: boolean) => {
    setFeedbackEditing((previous) => {
      if (previous.has(key) === open) return previous
      const next = new Set(previous)
      if (open) next.add(key)
      else next.delete(key)
      return next
    })
  }, [])
  const reviewKey = (kind: string, itemId: string) =>
    `${session.actor.email}:${kind}:${itemId}`
  const handleEditorOpen = useCallback((draftId: string, open: boolean) => {
    if (open) latestLoad.current += 1
    if (open) openDraftIds.current.add(draftId)
    else openDraftIds.current.delete(draftId)
    setEditingDrafts((previous) => {
      const next = new Set(previous)
      if (open) next.add(draftId)
      else next.delete(draftId)
      return next
    })
  }, [])
  const [outcomes, setOutcomes] = useState<Outcome[]>([])
  useEffect(() => {
    if (tab !== "overview") return
    const controller = new AbortController()
    void fetch(endpoint + "/learning", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!controller.signal.aborted) setOutcomes(data?.items ?? [])
      })
      .catch(() => {})
    return () => controller.abort()
  }, [tab])
  const load = useCallback(
    async (background = false) => {
      const generation = ++latestLoad.current
      const request = ++loadingRequest.current
      if (!background) setLoading(true)
      const pathsByTab = {
        direction: ["ideas", "drafts", "assets", "channel_snapshots"],
        publishing: ["drafts", "assets", "calendar"],
        verification: ["drafts", "metric_snapshots"],
        overview: ["ideas", "drafts", "assets"],
        ideas: ["radar"],
        drafts: ["ideas", "drafts", "assets", "calendar", "radar"],
        production: ["ideas", "drafts", "assets", "calendar"],
        community: ["interactions", "response_suggestions"],
        ads: ["ideas", "drafts", "assets", "ad_proposals", "metric_snapshots"],
        results: [
          "ideas",
          "drafts",
          "interactions",
          "channel_snapshots",
          "metric_snapshots",
        ],
      }
      try {
        const payloads = await Promise.all(
          ["dashboard", ...pathsByTab[tab]].map(async (path) => {
            const query =
              path === "ideas" && tab === "ideas" && ideaStatus === "ARCHIVED"
                ? "?status=ARCHIVED&limit=50"
                : path === "drafts" && tab === "drafts" && draftStatus !== "ALL"
                  ? `?status=${encodeURIComponent(draftStatus)}&limit=50`
                  : ""
            const response = await fetch(`${endpoint}/${path}${query}`, {
              cache: "no-store",
            })
            if (!response.ok) throw Error()
            const data = await response.json()
            if (
              !data ||
              typeof data !== "object" ||
              (path !== "dashboard" && !Array.isArray(data.items)) ||
              (path === "dashboard" &&
                (!Array.isArray(data.activePlatforms) ||
                  !Array.isArray(data.latestRuns) ||
                  !data.workPlan))
            )
              throw Error()
            return { path, data }
          }),
        )
        if (generation !== latestLoad.current) return
        // Apply a complete section snapshot together. One failed request leaves
        // every prior collection, cursor and the current dashboard untouched.
        for (const { path, data } of payloads) {
          switch (path) {
            case "dashboard":
              setDashboard(data)
              break
            case "radar":
              setRadarItems(data.items)
              {
                const active = data.batches.find((batch: { status: string }) =>
                  ["PENDING", "RUNNING"].includes(batch.status),
                )
                const latestTrends = data.batches.find(
                  (batch: { scope: string }) =>
                    ["TRENDS", "FULL"].includes(batch.scope),
                )
                const sampled =
                  active && active.scope !== "PROJECTS" ? active : latestTrends
                setRadarResearchScope(
                  ["TRENDS", "PROJECTS", "FULL"].includes(active?.scope)
                    ? active.scope
                    : undefined,
                )
                setRadarSampleFrames(
                  Array.isArray(sampled?.progress?.frames)
                    ? sampled.progress.frames.filter(
                        (frame: RadarSampleFrame) =>
                          frame &&
                          /^(LINKEDIN|INSTAGRAM|TIKTOK|FACEBOOK):(SERVICE_TREND|CHANNEL_TREND)$/.test(
                            frame.key,
                          ) &&
                          [frame.current, frame.baseline].every(
                            (n) => Number.isInteger(n) && n >= 0 && n <= 10,
                          ),
                      )
                    : [],
                )
                setRadarIncomplete(latestTrends?.status === "PARTIAL")
              }
              setRadarPieces(data.adaptations || [])
              setRadarSchedule(data.schedule || null)
              setRadarRunning(
                data.batches.some((batch: { status: string }) =>
                  ["PENDING", "RUNNING"].includes(batch.status),
                ),
              )
              break
            case "ideas":
              setIdeas(data.items)
              setPages((previous) => ({
                ...previous,
                ideas: {
                  hasMore: Boolean(data.hasMore),
                  nextCursor:
                    typeof data.nextCursor === "string"
                      ? data.nextCursor
                      : null,
                },
              }))
              break
            case "drafts":
              setDrafts((previous) => [
                ...data.items,
                ...previous.filter(
                  (draft) =>
                    openDraftIds.current.has(draft.id) &&
                    !data.items.some((item: Draft) => item.id === draft.id),
                ),
              ])
              setPages((previous) => ({
                ...previous,
                drafts: {
                  hasMore: Boolean(data.hasMore),
                  nextCursor:
                    typeof data.nextCursor === "string"
                      ? data.nextCursor
                      : null,
                },
              }))
              break
            case "assets":
              setAssets(data.items)
              break
            case "interactions":
              setInteractions(data.items)
              break
            case "response_suggestions":
              setResponses(data.items)
              break
            case "calendar":
              setCalendar(data.items)
              break
            case "ad_proposals":
              setAds(data.items)
              break
            case "metric_snapshots":
              setMetrics(data.items)
              break
            case "channel_snapshots":
              setChannelSnapshots(data.items)
              break
          }
        }
        void refreshPublishing()
        setLoadedView(viewKey)
        setError("")
      } catch {
        if (generation === latestLoad.current)
          setError(
            es
              ? "No pudimos cargar esta sección. Puedes reintentar sin perder lo que escribiste."
              : "We could not load this section. You can retry without losing your input.",
          )
      } finally {
        if (request === loadingRequest.current) setLoading(false)
      }
    },
    [es, tab, ideaStatus, draftStatus, viewKey, refreshPublishing],
  )
  async function loadMore(kind: "ideas" | "drafts") {
    const cursor = pages[kind].nextCursor
    if (!cursor || busy) return
    const generation = latestLoad.current
    const query = new URLSearchParams({ limit: "50", cursor })
    if (kind === "ideas" && ideaStatus === "ARCHIVED")
      query.set("status", "ARCHIVED")
    if (kind === "drafts" && draftStatus !== "ALL")
      query.set("status", draftStatus)
    setBusy(true)
    try {
      const response = await fetch(`${endpoint}/${kind}?${query}`, {
        cache: "no-store",
      })
      if (!response.ok) throw Error()
      const data = await response.json()
      if (generation !== latestLoad.current) return
      if (kind === "ideas")
        setIdeas((previous) => [
          ...previous,
          ...data.items.filter(
            (item: Idea) =>
              !previous.some((existing) => existing.id === item.id),
          ),
        ])
      else
        setDrafts((previous) => [
          ...previous,
          ...data.items.filter(
            (item: Draft) =>
              !previous.some((existing) => existing.id === item.id),
          ),
        ])
      setPages((previous) => ({
        ...previous,
        [kind]: {
          hasMore: Boolean(data.hasMore),
          nextCursor:
            typeof data.nextCursor === "string" ? data.nextCursor : null,
        },
      }))
    } catch {
      setError(
        es
          ? "No pudimos cargar más contenido. Conservamos lo que ya ves."
          : "We could not load more content. Your current view is preserved.",
      )
    } finally {
      setBusy(false)
    }
  }
  const applyDraftRevision = useCallback(
    async (confirmed: EditablePresenceDraft) => {
      // A poll that started before this confirmed save must not restore old copy.
      latestLoad.current += 1
      setDrafts((previous) =>
        previous.map((draft) =>
          draft.id === confirmed.id ? { ...draft, ...confirmed } : draft,
        ),
      )
      setPublicationPlans((current) => {
        const next = { ...current }
        delete next[confirmed.id]
        return next
      })
      setPublicationPlanErrors((current) => {
        const next = { ...current }
        delete next[confirmed.id]
        return next
      })
      // Idempotent receipts describe their original save; fetch any newer edit.
      await load()
    },
    [load],
  )
  useEffect(() => {
    const timer = setTimeout(() => {
      void load()
    }, 0)
    return () => clearTimeout(timer)
  }, [load])
  useEffect(() => {
    if (
      tab !== "overview" ||
      editingDrafts.size > 0 ||
      feedbackEditing.size > 0 ||
      planEditing
    )
      return
    const timer = setInterval(() => {
      void load()
    }, 15000)
    return () => clearInterval(timer)
  }, [tab, load, editingDrafts.size, feedbackEditing.size, planEditing])
  useEffect(() => {
    if (tab !== "ideas") return
    // A run may start on HP while this view is idle. Refresh the inventory
    // even before we know about that run, and resume promptly on return.
    let reading = false
    const refresh = async () => {
      if (reading || document.visibilityState === "hidden") return
      reading = true
      try {
        await load(true)
      } finally {
        reading = false
      }
    }
    const timer = window.setInterval(() => void refresh(), 15000)
    const onVisible = () => {
      void refresh()
    }
    window.addEventListener("focus", onVisible)
    window.addEventListener("pageshow", onVisible)
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener("focus", onVisible)
      window.removeEventListener("pageshow", onVisible)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [tab, load])
  async function post(path: string, payload: Record<string, unknown>) {
    const form = pendingForm.current
    pendingForm.current = null
    // Observation times are generated by the form. A retry keeps its original
    // timestamp and command, even if the first response was lost.
    const semanticPayload =
      form && (path === "metric_snapshots" || path === "channel_snapshots")
        ? Object.fromEntries(
            Object.entries(payload).filter(([key]) => key !== "observedAt"),
          )
        : payload
    const fingerprint = JSON.stringify([
      session.actor.email,
      path,
      semanticPayload,
    ])
    const attempt = commands.current.get(fingerprint) ?? { id: id(), payload }
    commands.current.set(fingerprint, attempt)
    setBusy(true)
    setError("")
    setReviewConflict(false)
    try {
      const response = await fetch(`${endpoint}/${path}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-csrf-token": session.csrfToken,
        },
        body: JSON.stringify({ commandId: attempt.id, ...attempt.payload }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) {
        const scheduleDraftId = path.match(
          /^drafts\/([^/]+)\/approve-and-schedule$/,
        )?.[1]
        if (scheduleDraftId) {
          void refreshPublishing()
          if (
            [
              "DRAFT_REVIEW_CONFLICT",
              "DRAFT_REVISION_CONFLICT",
              "ASSET_PACKAGE_CHANGED",
            ].includes(data?.code)
          ) {
            setReviewConflict(true)
            setPublicationPlans((current) => {
              const next = { ...current }
              delete next[scheduleDraftId]
              return next
            })
            setPublicationPlanErrors((current) => {
              const next = { ...current }
              delete next[scheduleDraftId]
              return next
            })
            setPlanRefreshNonce((current) => current + 1)
            throw Error(
              es
                ? "Esta pieza cambió desde que la viste. Actualizamos la vista; revisa el texto y los archivos antes de programar."
                : "This post changed since you saw it. We refreshed the view; review the copy and media before scheduling.",
            )
          }
          if (
            ["PUBLICATION_PLAN_EXPIRED", "PUBLICATION_SLOT_CHANGED"].includes(
              data?.code,
            )
          ) {
            setPublicationPlans((current) => {
              const next = { ...current }
              delete next[scheduleDraftId]
              return next
            })
            setPublicationPlanErrors((current) => {
              const next = { ...current }
              delete next[scheduleDraftId]
              return next
            })
            setPlanRefreshNonce((current) => current + 1)
            throw Error(
              es
                ? "El horario cambió o venció. Actualizamos la propuesta; revisa la nueva hora antes de programar."
                : "The proposed time changed or expired. We refreshed it; review the new time before scheduling.",
            )
          }
          const scheduleErrors: Record<string, [string, string]> = {
            MAC_PUBLISHER_UNAVAILABLE: [
              "El equipo de publicación no está disponible. Mantén el equipo de trabajo encendido y Chrome de Brunova conectado.",
              "The publishing computer is unavailable. Keep the worker computer awake with Brunova Chrome connected.",
            ],
            ACCOUNT_NOT_CONNECTED: [
              "Falta conectar la cuenta oficial para publicar.",
              "The official account needs to be connected before publishing.",
            ],
            CONNECTION_NOT_VERIFIED: [
              "La conexión de la cuenta todavía no tiene permisos verificados.",
              "The account connection's publishing permissions are not verified yet.",
            ],
            TOKEN_EXPIRES_BEFORE_SLOT: [
              "La autorización de la cuenta vence antes del horario propuesto. Renueva el acceso y vuelve a revisar.",
              "The account authorization expires before the proposed time. Renew access and review again.",
            ],
            MEDIA_UNAVAILABLE: [
              "Los archivos de esta pieza no están disponibles para publicar.",
              "This post's media is not available for publishing.",
            ],
            CAPTION_TOO_LONG: [
              "El texto supera el límite de esta red. Edítalo antes de programar.",
              "The post text exceeds this channel's limit. Edit it before scheduling.",
            ],
          }
          const scheduleError = scheduleErrors[data?.code]
          if (scheduleError) {
            if (
              [
                "MAC_PUBLISHER_UNAVAILABLE",
                "ACCOUNT_NOT_CONNECTED",
                "CONNECTION_NOT_VERIFIED",
                "TOKEN_EXPIRES_BEFORE_SLOT",
                "MEDIA_UNAVAILABLE",
                "CAPTION_TOO_LONG",
              ].includes(data?.code)
            ) {
              setPublicationPlans((current) => {
                const next = { ...current }
                delete next[scheduleDraftId]
                return next
              })
              setPublicationPlanErrors((current) => {
                const next = { ...current }
                delete next[scheduleDraftId]
                return next
              })
              setPlanRefreshNonce((current) => current + 1)
            }
            throw Error(es ? scheduleError[0] : scheduleError[1])
          }
          throw Error(
            es
              ? "No pudimos confirmar la programación. Conservamos la solicitud y puedes volver a intentarlo."
              : "We could not confirm the schedule. The request is preserved; you can retry.",
          )
        }
        if (response.status === 409 && data?.code !== "CHANNEL_PAUSED") {
          setReviewConflict(true)
          throw Error(
            es
              ? "Esta pieza cambió desde que la viste. Actualiza la vista y revisa el texto antes de decidir."
              : "This piece changed since you saw it. Refresh the view and review the copy before deciding.",
          )
        }
        throw Error(
          data?.code === "CHANNEL_PAUSED"
            ? es
              ? "Esta red está pausada. Conservamos lo que escribiste."
              : "This channel is paused. Your input is preserved."
            : es
              ? "No se pudo guardar. Revisa los campos y vuelve a intentarlo."
              : "Could not save. Check the fields and try again.",
        )
      }
      if (!data || typeof data !== "object")
        throw Error(
          es
            ? "No pudimos confirmar el guardado. Conservamos lo que escribiste."
            : "We could not confirm the save. Your input is preserved.",
        )
      commands.current.delete(fingerprint)
      form?.dispatchEvent(
        new CustomEvent("presence-entry-result", {
          bubbles: true,
          detail: { saved: true },
        }),
      )
      await load()
      if (
        /^drafts\/[^/]+\/(package-review|review)$/.test(path) &&
        payload.decision === "APPROVED"
      )
        setApprovalNotice(path.endsWith("package-review") ? "piece" : "copy")
      return data as {
        item?: {
          id: string
          status: string
          updated_at?: string
          priority?: "NORMAL" | "HIGH"
          effective_priority?: "NORMAL" | "HIGH"
        }
        [key: string]: unknown
      }
    } catch (cause) {
      const message =
        cause instanceof Error && !(cause instanceof TypeError)
          ? cause.message
          : es
            ? "No pudimos confirmar el guardado. Tu texto sigue aquí; puedes volver a intentarlo."
            : "We could not confirm the save. Your input is still here; you can try again."
      setError(message)
      form?.dispatchEvent(
        new CustomEvent("presence-entry-result", {
          bubbles: true,
          detail: { saved: false, message },
        }),
      )
    } finally {
      setBusy(false)
    }
  }
  async function approveAndSchedule(draft: Draft) {
    if (
      editingDrafts.has(draft.id) ||
      feedbackEditing.has(reviewKey("draft", draft.id))
    )
      return
    const plan = publicationPlans[draft.id]
    if (!plan?.ready || !plan.planToken || !draft.updated_at) return
    const pendingAssetIds = assets
      .filter(
        (asset) => asset.draft_id === draft.id && asset.status === "IN_REVIEW",
      )
      .map((asset) => asset.id)
    const result = await post(`drafts/${draft.id}/approve-and-schedule`, {
      planToken: plan.planToken,
      expectedUpdatedAt: draft.updated_at,
      assetIds: pendingAssetIds,
    })
    const job = result && (result as { job?: PublicationJob }).job
    if (!job) return
    setPublicationJobs((current) => [
      job,
      ...current.filter((item) => item.id !== job.id),
    ])
    setNoticeDraftId(draft.id)
    setApprovalNotice("scheduled")
    void refreshPublishing()
  }
  async function cancelScheduledJob(job: PublicationJob) {
    const result = await post(`publishing/${job.id}/cancel`, {
      expectedUpdatedAt: job.updated_at,
    })
    const cancelled = result && (result as { job?: PublicationJob }).job
    if (cancelled) {
      setPublicationJobs((current) =>
        current.map((item) => (item.id === cancelled.id ? cancelled : item)),
      )
    }
    if (result) void refreshPublishing()
  }
  function publicationDetails(draft: Draft) {
    const timezoneLabel = es ? "hora de Ciudad de México" : "Mexico City time"
    const channel = publishingChannels.find(
      (item) => item.platform === draft.platform,
    )
    const plan = publicationPlans[draft.id]
    const job = publicationJobs
      .filter((item) => item.draft_id === draft.id)
      .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))[0]
    const canReviewAgain =
      draft.status === "IN_REVIEW" &&
      Boolean(job && ["FAILED", "CANCELLED"].includes(job.status))
    const rawBlocker = plan?.blocker || channel?.blocker || ""
    const blockerCode = rawBlocker.toUpperCase()
    const blockerKind = /MAC_PUBLISHER/.test(blockerCode)
      ? "mac"
      : /TIKTOK|DIRECT_POST|POLICY/.test(blockerCode)
        ? "channel"
        : /CREDENTIAL|CONNECTION|GRANT|ACCOUNT|TOKEN|AUTHORIZATION/.test(
              blockerCode,
            )
          ? "connection"
          : /MEDIA|ASSET|IMAGE|VIDEO/.test(blockerCode)
            ? "media"
            : /CAPTION|TEXT|LENGTH/.test(blockerCode)
              ? "copy"
              : /SLOT|SCHEDULE|TIME/.test(blockerCode)
                ? "time"
                : "general"
    const blockerHeading = es
      ? {
          mac: "Equipo de publicación desconectado",
          channel: "Canal no disponible",
          connection: "Conexión pendiente",
          media: "Revisa los archivos",
          copy: "Ajusta el texto",
          time: "Horario no disponible",
          general: "Programación no disponible",
        }[blockerKind]
      : {
          mac: "Publishing computer disconnected",
          channel: "Channel unavailable",
          connection: "Connection pending",
          media: "Review the media",
          copy: "Adjust the post text",
          time: "Time unavailable",
          general: "Scheduling unavailable",
        }[blockerKind]
    const blockerCopy =
      blockerKind === "mac"
        ? es
          ? "Mantén el equipo de trabajo encendido y Chrome de Brunova conectado. Panky publicará desde esa sesión."
          : "Keep the worker computer awake with Brunova Chrome connected. Panky will publish from that session."
        : blockerKind === "channel"
          ? es
            ? "TikTok no está disponible para publicación directa en esta herramienta interna."
            : "TikTok direct publishing is unavailable for this internal tool."
          : blockerKind === "connection"
            ? es
              ? "Falta conectar la cuenta oficial y verificar sus permisos de publicación."
              : "The official account needs to be connected and its publishing permissions verified."
            : blockerKind === "media"
              ? es
                ? "Los archivos de esta pieza no cumplen los requisitos de publicación. Actualiza los archivos y vuelve a revisar."
                : "This post's media does not meet publishing requirements. Update the media and review again."
              : blockerKind === "copy"
                ? es
                  ? "El texto supera los límites de esta red. Edítalo antes de volver a programar."
                  : "The post text exceeds this channel's limits. Edit it before scheduling again."
                : blockerKind === "time"
                  ? es
                    ? "No hay un horario válido disponible. Actualiza la vista para consultar otro."
                    : "No valid time is available. Refresh to check again."
                  : publicationPlanErrors[draft.id]
                    ? es
                      ? "No pudimos preparar la programación. Actualiza la vista para volver a intentar."
                      : "We could not prepare scheduling. Refresh the view to try again."
                    : es
                      ? "Esta pieza o cuenta aún no cumple los requisitos para programarse."
                      : "This post or account is not ready to schedule yet."
    const scheduledLabel = plan?.scheduledFor
      ? new Intl.DateTimeFormat(es ? "es-MX" : "en-US", {
          dateStyle: "full",
          timeStyle: "short",
          timeZone: plan.timezone,
        }).format(new Date(plan.scheduledFor))
      : null
    const statusCopy: Record<string, string> = es
      ? {
          SCHEDULED: "Programada",
          PUBLISHING: "Publicando",
          PUBLISHED: "Publicada",
          FAILED: "No se pudo publicar",
          VERIFYING: "Verificando el resultado",
          CANCELLED: "Programación cancelada",
        }
      : {
          SCHEDULED: "Scheduled",
          PUBLISHING: "Publishing",
          PUBLISHED: "Published",
          FAILED: "Could not publish",
          VERIFYING: "Checking the result",
          CANCELLED: "Schedule cancelled",
        }
    const failureCopy = publicationFailureMessage(job?.error_code || null, es)
    return (
      <div className="presence__publication" aria-live="polite">
        {job ? (
          <div
            className={`presence__publication-status is-${job.status.toLowerCase()}`}
            role="status"
          >
            <strong>{statusCopy[job.status] || job.status}</strong>
            <span>
              {job.account_name || platformNames[job.platform] || job.platform}
            </span>
            {job.status === "SCHEDULED" && (
              <span>
                {new Intl.DateTimeFormat(es ? "es-MX" : "en-US", {
                  dateStyle: "full",
                  timeStyle: "short",
                  timeZone: job.timezone,
                }).format(new Date(job.scheduled_for))}{" "}
                · {timezoneLabel}
              </span>
            )}
            {job.status === "PUBLISHED" && job.published_url && (
              <a href={job.published_url} target="_blank" rel="noreferrer">
                {es ? "Ver publicación real" : "View live post"}
              </a>
            )}
            {job.status === "FAILED" && <span>{failureCopy}</span>}
            {job.status === "VERIFYING" && (
              <span>
                {es
                  ? "El resultado todavía no se confirma. No se volverá a enviar automáticamente."
                  : "The result is not confirmed yet. It will not be resent automatically."}
              </span>
            )}
            {job.status === "SCHEDULED" && canManage && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void cancelScheduledJob(job)}
              >
                {es ? "Cancelar programación" : "Cancel schedule"}
              </button>
            )}
            {canManage &&
              draft.status !== "IN_REVIEW" &&
              ["FAILED", "CANCELLED"].includes(job.status) && (
                <button
                  type="button"
                  disabled={busy}
                  data-draft-id={draft.id}
                  onClick={handleReopenPublication}
                >
                  {es ? "Revisar de nuevo" : "Review again"}
                </button>
              )}
          </div>
        ) : draft.status === "APPROVED" ? (
          <p className="presence__publication-legacy" role="note">
            {es
              ? "Aprobada antes de la publicación automática; requiere una nueva revisión."
              : "Approved before automatic publishing; a new review is required."}
            {canManage && (
              <>
                <br />
                <button
                  type="button"
                  disabled={busy}
                  data-draft-id={draft.id}
                  onClick={handleReopenPublication}
                >
                  {es ? "Preparar publicación" : "Prepare to publish"}
                </button>
              </>
            )}
          </p>
        ) : null}
        {draft.status === "IN_REVIEW" && (!job || canReviewAgain) && (
          <div className="presence__publication-plan">
            {channel?.ready === false ? (
              <p role="status" className="presence__publication-blocker">
                <strong>{blockerHeading}</strong>
                <br />
                {blockerCopy}
              </p>
            ) : plan?.ready && scheduledLabel ? (
              <p>
                <strong>{es ? "Cuenta y horario" : "Account and time"}</strong>
                <br />
                {plan.accountName ||
                  channel?.accountName ||
                  platformNames[draft.platform]}
                <br />
                {scheduledLabel} · {timezoneLabel}
                {(plan.transport || channel?.transport) === "BROWSER" && (
                  <>
                    <br />
                    <small>
                      {es
                        ? "Publica Panky desde el equipo de trabajo. Debe estar encendido y conectado."
                        : "Panky publishes from the worker computer. It must be awake and connected."}
                    </small>
                  </>
                )}
              </p>
            ) : publicationPlans[draft.id] === undefined &&
              !publicationPlanErrors[draft.id] ? (
              <p role="status" className="presence__publication-blocker">
                {es
                  ? "Buscando una hora disponible…"
                  : "Finding an available time…"}
              </p>
            ) : (
              <p role="status" className="presence__publication-blocker">
                <strong>{blockerHeading}</strong>
                <br />
                {blockerCopy}
              </p>
            )}
            <button
              type="button"
              className="presence__schedule-button"
              disabled={
                busy ||
                !canManage ||
                !plan?.ready ||
                channel?.ready === false ||
                !scheduledLabel ||
                editingDrafts.has(draft.id) ||
                feedbackEditing.has(reviewKey("draft", draft.id))
              }
              onClick={() => void approveAndSchedule(draft)}
            >
              {es ? "Aprobar y programar" : "Approve and schedule"}
            </button>
          </div>
        )}
      </div>
    )
  }
  function formValues(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    pendingForm.current = form
    const data = Object.fromEntries(new FormData(form).entries())
    return data
  }
  function refreshPresenceView() {
    setPublicationPlans({})
    setPublicationPlanErrors({})
    setPlanRefreshNonce((current) => current + 1)
    void refreshPublishing()
    void load()
  }
  async function lifecycle(
    kind: "ideas" | "drafts" | "radar",
    item: { id: string; updated_at?: string },
    action:
      "archive" | "discard" | "restore" | "priority" | "reopen-for-publication",
    title: string,
    priority?: "NORMAL" | "HIGH",
  ) {
    if (action === "reopen-for-publication") {
      const result = await post(`drafts/${item.id}/${action}`, {
        expectedUpdatedAt: item.updated_at,
      })
      if (!result) return false
      setPublicationPlans((current) => {
        const next = { ...current }
        delete next[item.id]
        return next
      })
      setPublicationPlanErrors((current) => {
        const next = { ...current }
        delete next[item.id]
        return next
      })
      setPlanRefreshNonce((current) => current + 1)
      void refreshPublishing()
      return true
    }
    const result = await post(`${kind}/${item.id}/${action}`, {
      expectedUpdatedAt: item.updated_at,
      reason:
        action === "restore"
          ? "Recuperado desde el portal por decisión humana."
          : action === "priority"
            ? "Prioridad actualizada manualmente desde el portal."
            : "Descartado desde el portal tras confirmar la decisión.",
      ...(priority ? { priority } : {}),
    })
    if (!result?.item || result.item.id !== item.id || !result.item.updated_at)
      return false
    if (action === "archive" || action === "discard")
      setUndo({ kind, id: item.id, title, version: result.item.updated_at })
    return true
  }
  function handleReopenPublication(event: MouseEvent<HTMLButtonElement>) {
    const draft = drafts.find(
      (item) => item.id === event.currentTarget.dataset.draftId,
    )
    if (draft)
      void lifecycle(
        "drafts",
        draft,
        "reopen-for-publication",
        draftTitle(draft),
      )
  }
  function priorityControls(
    kind: "ideas" | "drafts" | "radar",
    item: Idea | Draft,
  ) {
    const parentHigh =
      kind === "drafts" &&
      ideas.some(
        (idea) =>
          idea.id === (item as Draft).idea_id && idea.priority === "HIGH",
      )
    const effectiveHigh =
      item.priority === "HIGH" ||
      (item as Draft).effective_priority === "HIGH" ||
      parentHigh
    const inherited = effectiveHigh && item.priority !== "HIGH"
    const title =
      kind === "ideas" ? (item as Idea).title : draftTitle(item as Draft)
    return (
      <div className="presence__priority-actions">
        {effectiveHigh && (
          <span className="presence__badge presence__priority-badge">
            {es ? "Prioridad alta" : "High priority"}
          </span>
        )}
        {canManage &&
          (inherited ? (
            <span className="presence__muted">
              {es
                ? "Prioridad de su idea."
                : "Priority inherited from its idea."}
            </span>
          ) : (
            <button
              type="button"
              disabled={
                busy ||
                (kind === "drafts" &&
                  !isActivePlatform((item as Draft).platform)) ||
                editingDrafts.has(item.id) ||
                feedbackEditing.has(reviewKey("draft", item.id))
              }
              onClick={() =>
                void lifecycle(
                  kind,
                  item,
                  "priority",
                  title || "Brunova",
                  item.priority === "HIGH" ? "NORMAL" : "HIGH",
                )
              }
            >
              {item.priority === "HIGH"
                ? es
                  ? "Quitar prioridad"
                  : "Remove priority"
                : es
                  ? "Priorizar"
                  : "Prioritize"}
            </button>
          ))}
      </div>
    )
  }
  const nav = [
    ["direction", "Rumbo", null],
    ["ideas", "Radar", null],
    [
      "drafts",
      "Composición",
      localPreview ? null : dashboard?.activeAwaitingReview,
    ],
    ["production", "Producción", dashboard?.activeAssetsAwaitingReview],
    ["overview", "Revisión", dashboard?.activeAwaitingReview],
    ["publishing", "Aprobación y publicación", null],
    ["verification", "Verificación", dashboard?.published],
    ["results", "Seguimiento", null],
  ] as const
  const visibleDrafts = drafts
    .filter(
      (d) =>
        editingDrafts.has(d.id) ||
        (dashboard?.activePlatforms.includes(d.platform) &&
          (draftStatus === "ALL" || d.status === draftStatus) &&
          (draftChannel === "ALL" || d.platform === draftChannel)),
    )
    .sort(
      (a, b) =>
        Number(
          b.effective_priority === "HIGH" ||
            b.priority === "HIGH" ||
            ideas.some(
              (idea) => idea.id === b.idea_id && idea.priority === "HIGH",
            ),
        ) -
        Number(
          a.effective_priority === "HIGH" ||
            a.priority === "HIGH" ||
            ideas.some(
              (idea) => idea.id === a.idea_id && idea.priority === "HIGH",
            ),
        ),
    )
  const visibleIdeas = radarItems
    .filter((idea) =>
      ideaStatus === "ARCHIVED"
        ? ["ARCHIVED", "DISCARDED"].includes(idea.status)
        : !["ARCHIVED", "DISCARDED"].includes(idea.status),
    )
    .sort(
      (a, b) => Number(b.priority === "HIGH") - Number(a.priority === "HIGH"),
    )
  const visibleAssets = assets.filter((asset) => {
    const draft = drafts.find((item) => item.id === asset.draft_id)
    return (
      draft &&
      dashboard?.activePlatforms.includes(draft.platform) &&
      (assetStatus === "ALL" || asset.status === assetStatus)
    )
  })
  function ideaReady(idea: Idea) {
    return isIdeaReadyForPlan(idea, dashboard?.workPlan)
  }
  const qualifiedIdeas = ideas.filter(ideaReady)
  const draftPlatforms = Object.entries(platformNames).filter(
    ([key]) =>
      dashboard?.activePlatforms.includes(key) &&
      dashboard.workPlan.brief?.channels.includes(key),
  )
  const activeChannels = Object.entries(platformNames).filter(([platform]) =>
    isActivePlatform(platform),
  )
  const editableParents = drafts.filter(
    (draft) =>
      isActivePlatform(draft.platform) &&
      ["IN_REVIEW", "CHANGES_REQUESTED", "APPROVED"].includes(draft.status),
  )
  const editableParentIds = new Set(editableParents.map((draft) => draft.id))
  function isPausedDraft(draftId: string) {
    const draft = drafts.find((item) => item.id === draftId)
    return Boolean(draft && !isActivePlatform(draft.platform))
  }
  const publishedParents = drafts.filter(
    (draft) => isActivePlatform(draft.platform) && draft.status === "PUBLISHED",
  )
  const adParents = publishedParents.filter((draft) =>
    metrics.some((metric) => metric.draft_id === draft.id),
  )
  const activeInteractions = interactions.filter((interaction) =>
    isActivePlatform(interaction.platform),
  )
  const noActiveTargets = es
    ? "No hay opciones en redes habilitadas. El historial se conserva."
    : "No options are available on enabled channels. Your history is preserved."
  const manualRun = dashboard?.latestRuns.find(
    (r) => r.id === dashboard.manualRequest?.run_id,
  )
  const manualRequestPending =
    dashboard?.manualRequest?.status === "PENDING" ||
    dashboard?.manualRequest?.status === "CLAIMED"
  const manualRunCancellable =
    dashboard?.manualRequest?.status === "STARTED" &&
    manualRun?.status === "RUNNING" &&
    manualRun.control_intent !== "CANCELLED"
  const manualCancellationConfirmed =
    dashboard?.manualRequest?.status === "CANCELLED" ||
    manualRun?.status === "CANCELLED"
  const visibleManualFeedback =
    manualFeedback === "cancel-error" && manualCancellationConfirmed
      ? null
      : manualFeedback
  const manualFeedbackError =
    visibleManualFeedback === "error" ||
    visibleManualFeedback === "cancel-error" ||
    dashboard?.manualRequest?.status === "EXPIRED"
  const manualFeedbackSending =
    manualRequestLoading ||
    manualCancelLoading ||
    (visibleManualFeedback === "stopping" && !manualCancellationConfirmed)
  async function cancelManual() {
    const request = dashboard?.manualRequest
    if (
      !request ||
      manualCancelLoading ||
      (!manualRequestPending && !manualRunCancellable)
    )
      return
    setManualCancelLoading(true)
    setManualFeedback(null)
    try {
      const result = await cancelPresenceManualRequest({
        requestId: request.id,
        requestStatus: request.status,
        send: async (path, payload) => {
          const fingerprint = JSON.stringify([
            session.actor.email,
            path,
            payload,
          ])
          const attempt = commands.current.get(fingerprint) ?? {
            id: id(),
            payload,
          }
          commands.current.set(fingerprint, attempt)
          try {
            const response = await fetch(`${endpoint}/${path}`, {
              method: "POST",
              headers: {
                "content-type": "application/json",
                "x-csrf-token": session.csrfToken,
              },
              body: JSON.stringify({
                commandId: attempt.id,
                ...attempt.payload,
              }),
            })
            if (response.ok) commands.current.delete(fingerprint)
            return response.ok
          } catch {
            return false
          }
        },
        read: async () => {
          try {
            const response = await fetch(`${endpoint}/dashboard`, {
              cache: "no-store",
            })
            return response.ok
              ? ((await response.json()) as ManualCancellationSnapshot)
              : null
          } catch {
            return null
          }
        },
      })
      setManualFeedback(
        {
          "request-cancelled": "cancelled",
          "stop-requested": "stopping",
          "run-stopped": "stopped",
          failed: "cancel-error",
        }[result] as typeof manualFeedback,
      )
      await load()
    } finally {
      setManualCancelLoading(false)
    }
  }
  const latestMetricByDraft = [...metrics]
    .sort((a, b) => Date.parse(b.observed_at) - Date.parse(a.observed_at))
    .filter(
      (item, index, all) =>
        all.findIndex((candidate) => candidate.draft_id === item.draft_id) ===
        index,
    )
    .slice(0, 8)
  const largestImpressions = Math.max(
    1,
    ...latestMetricByDraft.map((item) => item.impressions),
  )
  const latestChannelSnapshots = channelSnapshots
    .filter((s) => dashboard?.activePlatforms.includes(s.platform))
    .sort((a, b) => Date.parse(b.observed_at) - Date.parse(a.observed_at))
    .filter(
      (item, index, all) =>
        all.findIndex((candidate) => candidate.platform === item.platform) ===
        index,
    )
  const priorChannelSnapshot = (latest: ChannelSnapshot) =>
    [...channelSnapshots]
      .filter(
        (item) =>
          item.platform === latest.platform &&
          item.id !== latest.id &&
          Date.parse(item.observed_at) <= Date.parse(latest.observed_at),
      )
      .sort((a, b) => Date.parse(b.observed_at) - Date.parse(a.observed_at))[0]
  const largestFollowerCount = Math.max(
    1,
    ...latestChannelSnapshots.map((item) => item.followers),
  )
  const channelProgress = Object.entries(platformNames)
    .filter(([key]) => dashboard?.activePlatforms.includes(key))
    .map(([platform, name]) => ({
      platform,
      name,
      review: drafts.filter(
        (d) => d.platform === platform && d.status === "IN_REVIEW",
      ).length,
      approved: drafts.filter(
        (d) => d.platform === platform && d.status === "APPROVED",
      ).length,
      published: drafts.filter(
        (d) => d.platform === platform && d.status === "PUBLISHED",
      ).length,
    }))
  const recommendation = recommendPiece(
    drafts,
    ideas,
    outcomes,
    draftPlatforms.map(([platform]) => platform),
    dashboard?.workPlan?.version ?? -1,
    new Set(
      assets
        .filter((a) => ["IN_REVIEW", "APPROVED"].includes(a.status))
        .map((a) => a.draft_id),
    ),
  )
  const retainedReview =
    tab === "overview"
      ? drafts.find((draft) => editingDrafts.has(draft.id))
      : undefined
  const recommended = retainedReview || recommendation?.piece
  const currentRecommendation =
    recommendation?.piece.id === recommended?.id ? recommendation : undefined
  const plansToReview = [
    ...(recommended?.status === "IN_REVIEW" ? [recommended] : []),
    ...(tab === "drafts"
      ? visibleDrafts.filter((draft) => draft.status === "IN_REVIEW")
      : []),
  ]
  const publicationPlanRequest = JSON.stringify(
    plansToReview.map((draft) => [draft.id, draft.updated_at || ""]),
  )
  const publicationConnectionKey = JSON.stringify(
    publishingChannels.map(({ platform, accountId, ready, blocker }) => [
      platform,
      accountId,
      ready,
      blocker,
    ]),
  )
  useEffect(() => {
    const draftsToLoad = JSON.parse(publicationPlanRequest) as [
      string,
      string,
    ][]
    if (!draftsToLoad.length) return
    let active = true
    void Promise.all(
      draftsToLoad.map(async ([draftId]) => {
        try {
          const response = await fetch(
            `${endpoint}/drafts/${draftId}/publication-plan`,
            { cache: "no-store" },
          )
          const data = await response.json().catch(() => null)
          if (!response.ok || !data || typeof data !== "object") throw Error()
          return { id: draftId, plan: data as PublicationPlan }
        } catch {
          return { id: draftId, plan: null }
        }
      }),
    ).then((results) => {
      if (!active) return
      setPublicationPlans((current) => {
        const next = { ...current }
        for (const result of results) next[result.id] = result.plan
        return next
      })
      setPublicationPlanErrors((current) => {
        const next = { ...current }
        for (const result of results)
          if (!result.plan)
            next[result.id] = es
              ? "No pudimos preparar la programación. Actualiza la vista para volver a intentar."
              : "We could not prepare scheduling. Refresh the view to try again."
        return next
      })
    })
    return () => {
      active = false
    }
  }, [es, publicationPlanRequest, publicationConnectionKey, planRefreshNonce])
  const hasBrowserChannels = publishingChannels.some(
    (channel) => channel.transport === "BROWSER",
  )
  useEffect(() => {
    const hasActiveJobs = publicationJobs.some((job) =>
      ["SCHEDULED", "PUBLISHING", "VERIFYING"].includes(job.status),
    )
    if (!hasActiveJobs && !hasBrowserChannels) return
    const timer = window.setInterval(() => void refreshPublishing(), 15000)
    return () => window.clearInterval(timer)
  }, [publicationJobs, hasBrowserChannels, refreshPublishing])
  const hasLocalRuntime = dashboard?.localRuntime !== undefined
  const runtimeUnavailable = dashboard?.localRuntime?.available === false
  const activeEngineRun = runtimeUnavailable
    ? undefined
    : dashboard?.latestRuns.find((run) => run.status === "RUNNING")
  const hasActiveEngineRun = Boolean(activeEngineRun)
  useEffect(() => {
    if (!hasLocalRuntime) return
    let disposed = false,
      reading = false
    const refreshRuntime = async () => {
      if (reading || document.visibilityState === "hidden") return
      reading = true
      try {
        const response = await fetch(`${endpoint}/dashboard`, {
          cache: "no-store",
        })
        if (!response.ok) return
        const data = await response.json()
        if (!disposed && Array.isArray(data.latestRuns) && data.localRuntime)
          setDashboard((current) =>
            current
              ? {
                  ...current,
                  latestRuns: data.latestRuns,
                  localRuntime: data.localRuntime,
                }
              : current,
          )
      } catch {
        /* The next focus or active-run refresh can retry. */
      } finally {
        reading = false
      }
    }
    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshRuntime()
    }
    const timer = hasActiveEngineRun
      ? window.setInterval(() => void refreshRuntime(), 15000)
      : null
    window.addEventListener("focus", onVisible)
    window.addEventListener("pageshow", onVisible)
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      disposed = true
      if (timer) window.clearInterval(timer)
      window.removeEventListener("focus", onVisible)
      window.removeEventListener("pageshow", onVisible)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [hasLocalRuntime, hasActiveEngineRun])
  const recommendedIdea = ideas.find((i) => i.id === recommended?.idea_id)
  const recommendedAssets = assets.filter(
    (a) =>
      a.draft_id === recommended?.id &&
      ["IN_REVIEW", "APPROVED"].includes(a.status),
  )
  const noticeJob = publicationJobs.find(
    (item) => item.draft_id === noticeDraftId,
  )
  const content = (
    <main className="presence" id="main-content" lang={locale}>
      <EditorialWidgetProvider>
        <EngineHeaderControl
          engine="presence"
          locale={locale}
          label={es ? "Actividad del Engine" : "Engine activity"}
          active={
            hasActiveEngineRun && activeEngineRun?.control_state !== "PAUSED"
          }
          status={
            !dashboard
              ? es
                ? "Consultando…"
                : "Checking…"
              : runtimeUnavailable
                ? es
                  ? "Sin conexión"
                  : "Unavailable"
                : activeEngineRun?.control_intent === "CANCELLED"
                  ? es
                    ? "Terminando…"
                    : "Finishing…"
                  : activeEngineRun?.control_state === "PAUSED"
                    ? es
                      ? "En pausa"
                      : "Paused"
                    : hasActiveEngineRun
                      ? es
                        ? "En curso"
                        : "Running"
                      : dashboard.manualRequest?.status === "PENDING"
                        ? es
                          ? "Solicitud pendiente"
                          : "Request pending"
                        : dashboard.manualRequest?.status === "CLAIMED"
                          ? es
                            ? "Señal recibida"
                            : "Signal received"
                          : es
                            ? "En espera"
                            : "Standing by"
          }
        >
          <p className="presence__eyebrow">
            {es ? "HORARIO AUTOMÁTICO" : "AUTOMATIC SCHEDULE"}
          </p>
          <h2>{es ? "19:00 a 21:00" : "7–9 PM"}</h2>
          <p className="presence__muted">
            {es
              ? "Hora del equipo de trabajo. Cada ejecución tiene un máximo de dos horas."
              : "Worker computer time. Each run lasts up to two hours."}
          </p>
          {canManage && !manualRequestPending && !manualRunCancellable && (
            <button
              disabled={
                busy ||
                dashboard?.manualRequest?.status === "PENDING" ||
                dashboard?.manualRequest?.status === "CLAIMED" ||
                dashboard?.latestRuns.some((r) => r.status === "RUNNING")
              }
              onClick={() => {
                setManualFeedback(null)
                setManualRequestLoading(true)
                void post("manual_requests", {})
                  .then((receipt) =>
                    setManualFeedback(receipt ? "sent" : "error"),
                  )
                  .finally(() => setManualRequestLoading(false))
              }}
            >
              {es ? "Solicitar inicio" : "Request a run"}
            </button>
          )}
          {canManage && (manualRequestPending || manualRunCancellable) && (
            <button
              className="engine-manual-cancel"
              type="button"
              disabled={manualCancelLoading || busy}
              onClick={() => void cancelManual()}
            >
              {manualCancelLoading
                ? es
                  ? "Cancelando…"
                  : "Cancelling…"
                : manualRequestPending
                  ? es
                    ? "Cancelar solicitud"
                    : "Cancel request"
                  : es
                    ? "Cancelar corrida"
                    : "Cancel run"}
            </button>
          )}
          {dashboard?.manualRequest && (
            <p role="status" className="presence__muted">
              {es ? "Última solicitud" : "Latest request"}:{" "}
              {manualRun && manualRun.status !== "RUNNING"
                ? es
                  ? `corrida ${runStatusNames[manualRun.status] || manualRun.status.toLowerCase()}`
                  : `run ${manualRun.status.toLowerCase()}`
                : (
                    {
                      PENDING: es
                        ? "pendiente de recepción"
                        : "waiting for the worker computer",
                      CLAIMED: es ? "recibida" : "received",
                      STARTED: es ? "inicio registrado" : "start recorded",
                      CANCELLED: es ? "cancelada" : "cancelled",
                      EXPIRED: es ? "caducada" : "expired",
                    } as Record<string, string>
                  )[dashboard.manualRequest.status] ||
                  dashboard.manualRequest.status}
            </p>
          )}
          {(manualRequestLoading ||
            manualCancelLoading ||
            visibleManualFeedback) && (
            <div
              className="engine-manual-feedback"
              data-state={
                manualFeedbackError
                  ? "error"
                  : manualFeedbackSending
                    ? "sending"
                    : "success"
              }
              role={manualFeedbackError ? "alert" : "status"}
              aria-live="polite"
            >
              <span className="engine-manual-feedback__icon" aria-hidden="true">
                {manualFeedbackError ? "!" : manualFeedbackSending ? "…" : "✓"}
              </span>
              <span>
                {visibleManualFeedback === "cancel-error"
                  ? es
                    ? "No se pudo confirmar la cancelación. Actualizamos el estado; intenta de nuevo si sigue disponible."
                    : "Could not confirm cancellation. Status was refreshed; retry if the action is still available."
                  : visibleManualFeedback === "error"
                    ? es
                      ? "No se pudo confirmar la solicitud. Intenta de nuevo."
                      : "Could not confirm the request. Try again."
                    : manualCancelLoading
                      ? es
                        ? "Enviando cancelación…"
                        : "Sending cancellation…"
                      : manualRequestLoading
                        ? es
                          ? "Enviando solicitud al equipo de trabajo…"
                          : "Sending request to the worker computer…"
                        : visibleManualFeedback === "cancelled" ||
                            dashboard?.manualRequest?.status === "CANCELLED"
                          ? es
                            ? "Solicitud cancelada; el equipo de trabajo ya no la iniciará."
                            : "Request cancelled; the worker computer will not start it."
                          : visibleManualFeedback === "stopped" ||
                              manualRun?.status === "CANCELLED"
                            ? es
                              ? "El equipo de trabajo confirmó que la corrida se detuvo."
                              : "The worker computer confirmed that the run stopped."
                            : manualRun?.control_intent === "CANCELLED" ||
                                visibleManualFeedback === "stopping"
                              ? es
                                ? "Detención solicitada. El equipo de trabajo terminará la tarea en curso."
                                : "Stop requested. The worker computer will finish its current task."
                              : dashboard?.manualRequest?.status === "EXPIRED"
                                ? es
                                  ? "La solicitud caducó antes de iniciar."
                                  : "The request expired before starting."
                                : dashboard?.manualRequest?.status ===
                                      "STARTED" ||
                                    dashboard?.latestRuns.some(
                                      (r) => r.status === "RUNNING",
                                    )
                                  ? es
                                    ? "El Engine registró el inicio de la corrida."
                                    : "The Engine recorded the start of the run."
                                  : dashboard?.manualRequest?.status ===
                                      "CLAIMED"
                                    ? es
                                      ? "El equipo de trabajo recibió la solicitud. Esperando el inicio del Engine."
                                      : "The worker computer received the request. Waiting for the Engine to start."
                                    : es
                                      ? "Solicitud enviada. Esperando a que el equipo de trabajo la reciba."
                                      : "Request sent. Waiting for the worker computer to receive it."}
              </span>
            </div>
          )}
        </EngineHeaderControl>

        <div className="presence__shell">
          <div className="presence__phase-slot">
            <nav
              className="presence__tabs presence__phase-nav"
              aria-label="Etapas del proceso creativo"
            >
              {nav.map(([key, label, count], index) => (
                <button
                  key={key}
                  type="button"
                  className={
                    tab === key ||
                    (key === "results" && ["community", "ads"].includes(tab))
                      ? "active"
                      : ""
                  }
                  aria-current={tab === key ? "step" : undefined}
                  onClick={(event) => {
                    setTab(key)
                    event.currentTarget.scrollIntoView({
                      block: "nearest",
                      inline: "nearest",
                    })
                  }}
                >
                  <b className="phase-number" aria-hidden="true">
                    {index + 1}
                  </b>
                  <span className="phase-name">{label}</span>
                  {count !== null && (count === undefined || count > 0) && (
                    <small className="phase-count">{count ?? "—"}</small>
                  )}
                </button>
              ))}
            </nav>
          </div>
          {localPreview && (
            <p className="presence__preview-note">Vista local de la interfaz</p>
          )}

          <div className="presence__masthead">
            <div className="presence__top">
              <Link href={es ? "/es/portal" : "/portal"}>← Portal Brunova</Link>
              <span>{es ? "ESTUDIO CREATIVO" : "CREATIVE STUDIO"}</span>
              <span>{session.actor.email}</span>
            </div>
            <section className="presence__hero">
              <div>
                <p className="presence__eyebrow">PRESENCE ENGINE</p>
                <h1>
                  {es ? "Creemos con intención." : "Create with intention."}
                </h1>
                <p>{stageContext[tab]![es ? "es" : "en"][1]}</p>
                {canManage && tab === "direction" && (
                  <div className="presence__manual-launch">
                    <button type="button" onClick={() => setTab("ideas")}>
                      {es ? "Agregar mi idea" : "Add my idea"}
                    </button>
                    <button type="button" onClick={() => setTab("drafts")}>
                      {es ? "Preparar publicación" : "Prepare a post"}
                    </button>
                  </div>
                )}
              </div>
              {tab === "overview" && !!dashboard?.activeAwaitingReview && (
                <div className="presence__hero-stat">
                  <strong>{dashboard.activeAwaitingReview}</strong>
                  <span>
                    {es ? "publicaciones por revisar" : "posts to review"}
                  </span>
                </div>
              )}
            </section>
          </div>
          {["results", "community", "ads"].includes(tab) && (
            <nav
              className="phase-subnav"
              aria-label="Seguimiento del contenido"
            >
              <button
                type="button"
                aria-pressed={tab === "results"}
                onClick={() => setTab("results")}
              >
                Resultados
              </button>
              <button
                type="button"
                aria-pressed={tab === "community"}
                onClick={() => setTab("community")}
              >
                Conversaciones
              </button>
              <button
                type="button"
                aria-pressed={tab === "ads"}
                onClick={() => setTab("ads")}
              >
                Ideas de anuncios
              </button>
            </nav>
          )}
          {approvalNotice && (
            <section
              className="presence__approval-next"
              role="status"
              aria-live="polite"
            >
              <div>
                <strong>
                  {approvalNotice === "scheduled"
                    ? (() => {
                        const job = publicationJobs.find(
                          (item) => item.draft_id === noticeDraftId,
                        )
                        if (!job)
                          return es
                            ? "La programación fue recibida; consultando el estado."
                            : "Schedule request received; checking its status."
                        const labels: Record<string, string> = es
                          ? {
                              SCHEDULED: "Publicación programada",
                              PUBLISHING: "Publicación en curso",
                              PUBLISHED: "Publicación confirmada",
                              FAILED: "No se pudo publicar",
                              VERIFYING: "Verificando el resultado",
                              CANCELLED: "Programación cancelada",
                            }
                          : {
                              SCHEDULED: "Post scheduled",
                              PUBLISHING: "Publishing is in progress",
                              PUBLISHED: "Publication confirmed",
                              FAILED: "Publication failed",
                              VERIFYING: "Checking the result",
                              CANCELLED: "Schedule cancelled",
                            }
                        return (
                          labels[job.status] ||
                          (es
                            ? "Estado de publicación actualizado"
                            : "Publication status updated")
                        )
                      })()
                    : approvalNotice === "piece"
                      ? es
                        ? "Pieza aprobada. Siguiente: publicarla."
                        : "Piece approved. Next: publish it."
                      : es
                        ? "Texto aprobado. Revisa sus archivos antes de publicar."
                        : "Copy approved. Review its media before publishing."}
                </strong>
                <p>
                  {approvalNotice === "scheduled"
                    ? (() => {
                        const job = publicationJobs.find(
                          (item) => item.draft_id === noticeDraftId,
                        )
                        if (
                          job &&
                          job.status === "PUBLISHED" &&
                          job.published_url
                        )
                          return (
                            <>
                              <span>
                                {job.account_name ||
                                  platformNames[job.platform]}{" "}
                                ·{" "}
                              </span>
                              <a
                                href={job.published_url}
                                target="_blank"
                                rel="noreferrer"
                              >
                                {job.published_url}
                              </a>
                            </>
                          )
                        if (!job)
                          return es
                            ? "La programación fue recibida; consultando el estado."
                            : "Schedule request received; checking its status."
                        const account =
                          job.account_name ||
                          platformNames[job.platform] ||
                          job.platform
                        const detail =
                          job.status === "FAILED"
                            ? publicationFailureMessage(job.error_code, es)
                            : job.status === "VERIFYING"
                              ? es
                                ? "El resultado aún no se puede confirmar. No se volverá a enviar automáticamente."
                                : "The result cannot be confirmed yet. It will not be resent automatically."
                              : job.status === "SCHEDULED" && job.scheduled_for
                                ? `${new Intl.DateTimeFormat(es ? "es-MX" : "en-US", { dateStyle: "full", timeStyle: "short", timeZone: job.timezone }).format(new Date(job.scheduled_for))} · ${es ? "hora de Ciudad de México" : "Mexico City time"}`
                                : es
                                  ? "El estado se actualiza automáticamente."
                                  : "Status updates automatically."
                        return `${account} · ${detail}`
                      })()
                    : es
                      ? "La aprobación editorial anterior no programó una publicación automática. Revisa la pieza de nuevo para programarla."
                      : "This earlier editorial approval did not schedule a post. Review the piece again to schedule it."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDraftStatus(
                    noticeJob?.status === "PUBLISHED"
                      ? "PUBLISHED"
                      : "APPROVED",
                  )
                  setTab("drafts")
                  setApprovalNotice(null)
                }}
              >
                {noticeJob?.status === "PUBLISHED"
                  ? es
                    ? "Ver publicación real"
                    : "View live post"
                  : es
                    ? "Ver contenido"
                    : "View content"}
              </button>
              <button
                type="button"
                className="presence__approval-dismiss"
                aria-label={
                  es ? "Cerrar aviso de aprobación" : "Dismiss approval notice"
                }
                onClick={() => setApprovalNotice(null)}
              >
                ×
              </button>
            </section>
          )}
          {!canManage && (
            <p className="presence__muted" role="note">
              {es
                ? "Puedes revisar este espacio. Los cambios requieren permisos de edición."
                : "You can review this workspace. Changes require editing permissions."}
            </p>
          )}
          {loading && (
            <p className="presence__muted" role="status" aria-live="polite">
              {es ? "Cargando esta sección…" : "Loading this section…"}
            </p>
          )}
          {!loading && loadedView !== viewKey && !error && (
            <p className="presence__muted" role="status">
              {es
                ? "La sección aún no está actualizada."
                : "This section has not been refreshed yet."}{" "}
              <button type="button" onClick={refreshPresenceView}>
                {es ? "Actualizar vista" : "Refresh view"}
              </button>
            </p>
          )}
          {undo && (
            <UndoNotice
              key={`${undo.kind}:${undo.id}:${undo.version}`}
              locale={locale}
              itemTitle={undo.title}
              busy={busy}
              onDismiss={() =>
                setUndo((current) =>
                  current?.kind === undo.kind &&
                  current.id === undo.id &&
                  current.version === undo.version
                    ? null
                    : current,
                )
              }
              onRestore={() =>
                lifecycle(
                  undo.kind,
                  { id: undo.id, updated_at: undo.version },
                  "restore",
                  undo.title,
                )
              }
            />
          )}
          {error && (
            <div className="presence__error" role="alert">
              {error}{" "}
              <button onClick={refreshPresenceView}>
                {reviewConflict
                  ? es
                    ? "Actualizar vista"
                    : "Refresh view"
                  : es
                    ? "Reintentar"
                    : "Retry"}
              </button>
            </div>
          )}
          {(tab === "publishing" || tab === "verification") && !loading && (
            <PublicationStage
              verification={tab === "verification"}
              activePlatforms={dashboard?.activePlatforms}
              drafts={drafts}
              onReview={() => setTab("overview")}
            />
          )}
          {tab !== "direction" &&
            tab !== "ideas" &&
            !(localPreview && tab === "drafts") &&
            dashboard && (
              <FloatingEditorial
                section={
                  nav.find((item) => item[0] === tab)?.[1] || "Seguimiento"
                }
                channel={
                  tab === "drafts" && draftChannel !== "ALL"
                    ? platformNames[draftChannel] || "General"
                    : tab === "overview" && recommended
                      ? platformNames[recommended.platform] || "General"
                      : "General"
                }
                context={{
                  brief: dashboard.workPlan.brief,
                  activeChannels: dashboard.activePlatforms,
                  pendingReview: dashboard.activeAwaitingReview,
                  published: dashboard.published,
                  currentView:
                    nav.find((item) => item[0] === tab)?.[1] || "Seguimiento",
                  loading,
                  filters:
                    tab === "drafts"
                      ? {
                          channel:
                            platformNames[draftChannel] || "Todas las redes",
                          status:
                            draftStatus === "ALL"
                              ? "Todas las etapas"
                              : displayStatus(draftStatus, es),
                        }
                      : tab === "production"
                        ? {
                            status:
                              assetStatus === "ALL"
                                ? "Todos los estados"
                                : displayStatus(assetStatus, es),
                          }
                        : {},
                  visibleItems:
                    tab === "drafts"
                      ? visibleDrafts.slice(0, 8).map((item) => ({
                          id: item.id,
                          channel: platformNames[item.platform],
                          status: displayStatus(item.status, es),
                          text: item.body.slice(0, 650),
                        }))
                      : tab === "overview" && recommended
                        ? [
                            {
                              id: recommended.id,
                              channel: platformNames[recommended.platform],
                              status: displayStatus(recommended.status, es),
                              text: recommended.body.slice(0, 1200),
                            },
                          ]
                        : tab === "production"
                          ? visibleAssets.slice(0, 8).map((item) => ({
                              id: item.id,
                              draftId: item.draft_id,
                              kind: item.kind,
                              status: item.status,
                            }))
                          : [],
                  visibleItemCount:
                    tab === "drafts"
                      ? visibleDrafts.length
                      : tab === "production"
                        ? visibleAssets.length
                        : undefined,
                }}
              />
            )}
          {tab === "direction" &&
            (dashboard ? (
              <ChannelDirection
                actor={session.actor.email}
                plan={dashboard.workPlan}
                drafts={drafts}
                onReview={(channel, status) => {
                  setDraftChannel(channel)
                  setDraftStatus(status)
                  setTab("drafts")
                }}
                onResearch={() => setTab("ideas")}
                channelSnapshots={channelSnapshots}
              />
            ) : (
              <p role="status">Cargando el rumbo de tus canales…</p>
            ))}
          {tab === "overview" && (
            <div className="presence__grid" aria-busy={loading}>
              {recommended ? (
                <section
                  className="presence__panel presence__panel--full presence__review-desk"
                  aria-label={es ? "Tu siguiente revisión" : "Your next review"}
                >
                  <div className="presence__review-heading">
                    <div>
                      <p className="presence__eyebrow">
                        {es ? "EMPIEZA AQUÍ" : "START HERE"}
                      </p>
                      <h2>
                        {recommendedIdea?.title ||
                          (es ? "Tu siguiente pieza" : "Your next piece")}
                      </h2>
                    </div>
                    <span className="presence__badge">
                      {platformNames[recommended.platform]}
                    </span>
                    {recommended.risk === "HIGH" && (
                      <span className="presence__badge presence__attention">
                        {es ? "Revisión especial" : "Special review"}
                      </span>
                    )}
                    {!isActivePlatform(recommended.platform) && (
                      <span className="presence__badge">
                        {es ? "Red pausada" : "Channel paused"}
                      </span>
                    )}
                  </div>
                  <div className="presence__creative-layout">
                    <a
                      className="presence__piece-shortcut"
                      href={`#review-main-${recommended.id}`}
                    >
                      {es ? "Revisar esta publicación" : "Review this post"}
                    </a>
                    <div className="presence__editable-preview">
                      <SocialPostPreview
                        locale={locale}
                        expandCopy
                        platform={recommended.platform}
                        body={recommended.body}
                        assets={previewAssets(recommendedAssets)}
                        title={recommendedIdea?.title}
                      />
                      <CaptionEditor
                        key={recommended.id}
                        draft={recommended}
                        locale={locale}
                        csrfToken={session.csrfToken}
                        canManage={canManage}
                        disabled={
                          busy || !isActivePlatform(recommended.platform)
                        }
                        onSaved={applyDraftRevision}
                        onOpenChange={handleEditorOpen}
                      />
                    </div>
                    <aside
                      className="presence__creative-brief"
                      id={`review-main-${recommended.id}`}
                    >
                      <h3>{es ? "Tu revisión" : "Your review"}</h3>
                      {!isActivePlatform(recommended.platform) && (
                        <p role="status" className="presence__muted">
                          {es
                            ? "Esta red está pausada. Tu texto se conserva; podrás guardarlo cuando vuelva a activarse."
                            : "This channel is paused. Your text is preserved; you can save it when the channel is enabled again."}
                        </p>
                      )}
                      {currentRecommendation?.manualPriority && (
                        <p className="presence__badge presence__priority-badge">
                          {es
                            ? "Primero por tu prioridad"
                            : "First by your priority"}
                        </p>
                      )}
                      {canManage &&
                        recommended.status === "IN_REVIEW" &&
                        publicationDetails(recommended)}
                      {canManage && isActivePlatform(recommended.platform) && (
                        <ReviewForm
                          storageKey={reviewKey("draft", recommended.id)}
                          onEditingChange={handleFeedbackOpen}
                          key={recommended.id}
                          locale={locale}
                          approveLabel={es ? "Aprobar pieza" : "Approve piece"}
                          showApprove={false}
                          busy={busy || editingDrafts.has(recommended.id)}
                          onReview={(decision, note) =>
                            post(`drafts/${recommended.id}/package-review`, {
                              decision,
                              note,
                              expectedUpdatedAt: recommended.updated_at,
                              assetIds: recommendedAssets
                                .filter((asset) => asset.status === "IN_REVIEW")
                                .map((asset) => asset.id),
                            })
                          }
                        />
                      )}
                      {priorityControls("drafts", recommended)}
                      <details className="presence__provenance">
                        <summary>
                          {es ? "Público y propósito" : "Audience and purpose"}
                        </summary>
                        <dl>
                          <dt>{es ? "Para quién" : "For whom"}</dt>
                          <dd>
                            {recommendedIdea?.audience ||
                              (es
                                ? "Público pendiente de definir"
                                : "Audience not defined yet")}
                          </dd>
                          <dt>{es ? "Qué ofrecemos" : "What we offer"}</dt>
                          <dd>
                            {recommendedIdea?.offer ||
                              (es
                                ? "Por confirmar para esta pieza"
                                : "To be confirmed for this post")}
                          </dd>
                          <dt>
                            {es
                              ? "Objetivo actual del estudio"
                              : "Current studio objective"}
                          </dt>
                          <dd>
                            {dashboard?.workPlan.brief?.objective ||
                              (es ? "Por confirmar" : "To be confirmed")}
                          </dd>
                        </dl>
                      </details>
                      <p className="presence__muted">
                        {es
                          ? "Al aprobar, la pieza queda programada para la cuenta y hora indicadas."
                          : "Approval schedules the reviewed post for the account and time shown."}
                      </p>
                      <details className="presence__provenance">
                        <summary>
                          {es
                            ? "Origen, derechos y detalles"
                            : "Origin, rights and details"}
                        </summary>
                        <p>
                          {recommendedIdea?.plan_version ===
                          dashboard?.workPlan.version
                            ? es
                              ? "Sigue la dirección creativa actual."
                              : "Matches the current creative direction."
                            : es
                              ? "Viene de un plan anterior; comprueba que siga encajando."
                              : "From an earlier plan; check the audience fit."}
                        </p>
                        {recommendedIdea?.next_action && (
                          <p>
                            {es
                              ? "Indicación de preparación:"
                              : "Production instruction:"}{" "}
                            {recommendedIdea.next_action}
                          </p>
                        )}
                        {recommendedIdea?.evidence && (
                          <p>
                            {recommendedIdea.origin === "JORGE"
                              ? "Jorge"
                              : "dev01 · HQ"}{" "}
                            · {recommendedIdea.evidence}
                          </p>
                        )}
                        {recommendedIdea?.source_url && (
                          <a
                            href={recommendedIdea.source_url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {es ? "Consultar fuente" : "View source"} ↗
                          </a>
                        )}
                        {recommendedAssets.map((a) => (
                          <p key={a.id}>
                            {a.rights_basis} · {a.rights_note}
                          </p>
                        ))}
                        {currentRecommendation &&
                          currentRecommendation.linked > 0 && (
                            <p>
                              {currentRecommendation.linked}{" "}
                              {es
                                ? "conversaciones vinculadas;"
                                : "linked conversations;"}{" "}
                              {currentRecommendation.wins}{" "}
                              {es
                                ? "ventas confirmadas en piezas comparables."
                                : "confirmed sales for comparable pieces."}
                            </p>
                          )}
                      </details>
                      {canManage && (
                        <RecoveryActions
                          description={
                            es
                              ? "Se descartarán el texto y sus archivos pendientes. Podrás recuperarlos desde Descartadas."
                              : "The text and its pending assets will be discarded. You can restore them from Discarded."
                          }
                          key={`drafts:${recommended.id}:${recommended.updated_at}`}
                          locale={locale}
                          entityLabel={es ? "publicación" : "post"}
                          itemTitle={recommendedIdea?.title || "Brunova"}
                          busy={
                            busy ||
                            !isActivePlatform(recommended.platform) ||
                            editingDrafts.has(recommended.id) ||
                            feedbackEditing.has(
                              reviewKey("draft", recommended.id),
                            )
                          }
                          onDiscard={() =>
                            lifecycle(
                              "drafts",
                              recommended,
                              "discard",
                              recommendedIdea?.title || "Brunova",
                            )
                          }
                        />
                      )}
                    </aside>
                  </div>
                </section>
              ) : (
                canShowEmpty &&
                dashboard && (
                  <p>
                    {es
                      ? "Estás al día con la revisión de tus canales."
                      : "Your channels have no pending reviews."}
                  </p>
                )
              )}
              <details className="presence__panel presence__panel--full">
                <summary>
                  <strong>
                    {es ? "Público y oferta" : "Audience and offer"}
                  </strong>{" "}
                  · {es ? "Editar" : "Edit"}
                </summary>
                <p>{dashboard?.workPlan.brief?.audience}</p>
                <PresenceWorkPlan
                  locale={locale}
                  plan={dashboard?.workPlan}
                  canManage={canManage}
                  csrf={session.csrfToken}
                  onSaved={load}
                  onEditingChange={setPlanEditing}
                />
              </details>
              <section className="presence__panel presence__panel--full">
                <p className="presence__eyebrow">
                  {es ? "CANALES ACTIVOS" : "ACTIVE CHANNELS"}
                </p>
                <h2>{es ? "Canales de publicación" : "Publishing channels"}</h2>
                <p className="presence__muted">
                  {es
                    ? "El equipo prepara contenido para los canales habilitados. Cada pieza necesita revisión antes de publicarse; un cero significa que todavía no hay comprobante registrado."
                    : "The team prepares work for enabled channels. Every piece needs review before publication; zero means there is no recorded post receipt yet."}
                </p>
                <div className="presence__channels">
                  {channelProgress.map((channel) => (
                    <div className="presence__channel" key={channel.platform}>
                      <strong>{channel.name}</strong>
                      <span>
                        {channel.review} {es ? "por revisar" : "to review"}
                      </span>
                      <span>
                        {channel.approved} {es ? "aprobadas" : "approved"}
                      </span>
                      <span>
                        {channel.published} {es ? "publicadas" : "published"}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
              <section className="presence__panel">
                <p className="presence__eyebrow">
                  {es ? "RESULTADOS" : "RESULTS"}
                </p>
                <div className="presence__metric">
                  <strong>{dashboard?.published ?? "—"}</strong>
                  <span>
                    {es ? "publicaciones registradas" : "recorded posts"}
                  </span>
                </div>
                <div className="presence__metric">
                  <strong>{dashboard?.explicitInterest ?? "—"}</strong>
                  <span>
                    {es
                      ? "señales de interés explícito"
                      : "explicit interest signals"}
                  </span>
                </div>
              </section>
              <details className="presence__panel presence__system-details">
                <summary>
                  {es ? "Actividad del equipo" : "Team activity"}
                </summary>
                <p className="presence__eyebrow">
                  {es ? "VENTANAS RECIENTES" : "RECENT WINDOWS"}
                </p>
                <h2>{es ? "Qué hizo el Engine" : "What the Engine did"}</h2>
                {dashboard?.latestRuns.length ? (
                  dashboard.latestRuns.map((r) => (
                    <details className="presence__run" key={r.id}>
                      <summary>
                        <strong>
                          {r.status === "RUNNING"
                            ? es
                              ? "En curso"
                              : "Running"
                            : es
                              ? runStatusNames[r.status] ||
                                r.status.toLowerCase()
                              : r.status.toLowerCase()}
                        </strong>
                        <span>
                          {new Date(r.started_at).toLocaleString(locale)}
                        </span>
                      </summary>
                      <p>
                        {r.summary ||
                          (es
                            ? "Todavía no hay un resumen registrado."
                            : "No summary recorded yet.")}
                      </p>
                    </details>
                  ))
                ) : canShowEmpty ? (
                  <p className="presence__muted">
                    {es
                      ? "Aún no hay una ventana registrada."
                      : "No recorded window yet."}
                  </p>
                ) : null}
              </details>
            </div>
          )}
          {tab === "ideas" && (
            <Exploration
              locale={locale}
              items={visibleIdeas}
              researching={radarRunning}
              researchPaused={activeEngineRun?.control_state === "PAUSED"}
              researchScope={radarResearchScope}
              sampleFrames={radarSampleFrames}
              incomplete={radarIncomplete}
              activePlatforms={dashboard?.activePlatforms || []}
              loading={loading}
              busy={busy}
              archived={ideaStatus === "ARCHIVED"}
              canManage={canManage}
              onArchived={(value) =>
                setIdeaStatus(value ? "ARCHIVED" : "ACTIVE")
              }
              onInterest={(item, priority) =>
                lifecycle(
                  "radar",
                  item as Idea,
                  "priority",
                  item.title,
                  priority,
                )
              }
              onDirection={() => setTab("direction")}
              schedule={radarSchedule}
              onStartAdapt={async (item: Finding, platform: string) => {
                if (localPreview) {
                  setCompositionSeed({ id: item.id, platform })
                  setTab("drafts")
                  return { composition: true }
                }
                const result = await post(`radar/${item.id}/adapt`, {
                  expectedUpdatedAt: (item as Idea).updated_at,
                  platform,
                  title: item.title.slice(0, 160),
                })
                const adaptation = result?.adaptation as
                  { ideaId?: string } | undefined
                if (adaptation?.ideaId) {
                  setSelectedRadarIdea(adaptation.ideaId)
                  setTab("drafts")
                }
                return result
              }}
              onUsage={(item, action) =>
                post(`radar/${item.id}/${action}`, {
                  expectedUpdatedAt: (item as Idea).updated_at,
                })
              }
              onAdapt={(ideaId) => {
                if (localPreview && ideaId?.startsWith("composition:")) {
                  setCompositionSeed({
                    id: "existing-" + ideaId,
                    platform: "LINKEDIN",
                    compositionId: ideaId.slice(12),
                  })
                } else if (ideaId) setSelectedRadarIdea(ideaId)
                setTab("drafts")
              }}
              recovery={(item) =>
                canManage && (
                  <RecoveryActions
                    key={`radar:${item.id}`}
                    locale={locale}
                    entityLabel={es ? "hallazgo" : "finding"}
                    itemTitle={item.title}
                    description={
                      es
                        ? "Lo apartaremos de los hallazgos activos. Podrás recuperarlo en Descartados; sus publicaciones se conservan."
                        : "Remove from active findings. You can restore it from Discarded; existing posts are preserved."
                    }
                    busy={busy}
                    discarded={["ARCHIVED", "DISCARDED"].includes(item.status)}
                    onDiscard={() =>
                      lifecycle("radar", item as Idea, "archive", item.title)
                    }
                    onRestore={() =>
                      lifecycle("radar", item as Idea, "restore", item.title)
                    }
                  />
                )
              }
            />
          )}
          {tab === "drafts" && (
            <>
              {localPreview && (
                <CompositionWorkshop
                  key={compositionSeed?.id || "all"}
                  initialFindingId={compositionSeed?.id}
                  initialPlatform={compositionSeed?.platform}
                  initialCompositionId={compositionSeed?.compositionId}
                />
              )}
              <details
                className="composition-legacy"
                open={localPreview ? undefined : true}
              >
                <summary>
                  {localPreview
                    ? "Borradores anteriores y edición de texto"
                    : "Publicaciones en preparación"}
                </summary>
                <div className="presence__grid" aria-busy={loading}>
                  <RadarAdaptations
                    pieces={radarPieces}
                    selectedIdeaId={selectedRadarIdea}
                    onSelect={setSelectedRadarIdea}
                    busy={busy}
                    es={es}
                    onSubmit={async (values) =>
                      Boolean(await post("drafts", values))
                    }
                  />

                  {canManage && (
                    <ManualEntry
                      id="presence-add-draft"
                      title={es ? "Preparar publicación" : "Prepare a post"}
                      description={
                        es
                          ? "Elige una idea investigada y escribe el texto que quieres revisar."
                          : "Choose a researched idea and write the copy you want to review."
                      }
                      savedLabel={es ? "Guardado" : "Saved"}
                    >
                      <form
                        onSubmit={(event) => {
                          const data = formValues(event)
                          void post("drafts", {
                            ...data,
                            body: composePublicationRevision(
                              { body: "", platform: String(data.platform) },
                              String(data.body),
                            ),
                          })
                        }}
                      >
                        <label>
                          {es ? "Idea" : "Idea"}
                          <select name="ideaId" required>
                            {qualifiedIdeas.map((i) => (
                              <option key={i.id} value={i.id}>
                                {i.title}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          {es ? "Red" : "Channel"}
                          <select name="platform" required>
                            {draftPlatforms.map(([value, name]) => (
                              <option key={value} value={value}>
                                {name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          {es ? "Nivel de revisión" : "Review level"}
                          <select name="risk">
                            <option value="LOW">
                              {es ? "Habitual" : "Standard"}
                            </option>
                            <option value="MEDIUM">
                              {es ? "Con atención especial" : "Needs attention"}
                            </option>
                            <option value="HIGH">
                              {es ? "Revisión especial" : "Special review"}
                            </option>
                          </select>
                        </label>
                        <label>
                          {es ? "Texto de la publicación" : "Publication copy"}
                          <textarea
                            name="body"
                            required
                            minLength={20}
                            maxLength={5978}
                            rows={6}
                            placeholder={
                              es
                                ? "Escribe lo que leerá tu público…"
                                : "Write what your audience will read…"
                            }
                          />
                        </label>
                        <label>
                          {es
                            ? "Idea visual (opcional)"
                            : "Visual idea (optional)"}
                          <textarea
                            name="visualBrief"
                            maxLength={1000}
                            placeholder={
                              es
                                ? "Opcional: qué imagen o video acompañaría este texto"
                                : "Optional: the image or video that could accompany this copy"
                            }
                          />
                        </label>
                        <label>
                          {es ? "Prioridad" : "Priority"}
                          <select name="priority">
                            <option value="NORMAL">Normal</option>
                            <option value="HIGH">
                              {es
                                ? "Alta · preparar primero"
                                : "High · prepare first"}
                            </option>
                          </select>
                        </label>
                        {canShowEmpty && !qualifiedIdeas.length && (
                          <p className="presence__muted">
                            {es
                              ? "Aquí aparecerán las ideas con respaldo y enfoque actual. Las que digan Falta respaldo o Revisar enfoque necesitan preparación en Inspiración."
                              : "Ideas with evidence and a current direction appear here. Evidence needed and Review the direction ideas need preparation in Inspiration."}
                          </p>
                        )}
                        {canShowEmpty && !draftPlatforms.length && (
                          <p className="presence__muted">
                            {es
                              ? "Elige una red activa en Público y oferta para preparar publicaciones."
                              : "Choose an active channel in Audience and offer to prepare posts."}
                          </p>
                        )}
                        <button
                          disabled={
                            busy ||
                            !qualifiedIdeas.length ||
                            !draftPlatforms.length
                          }
                        >
                          {es ? "Enviar a revisión" : "Send for review"}
                        </button>
                      </form>
                    </ManualEntry>
                  )}

                  <section className="presence__panel presence__panel--full">
                    <p className="presence__eyebrow">
                      {es ? "CONTENIDO" : "CONTENT"}
                    </p>
                    <h2>
                      {es
                        ? "Una versión para cada medio"
                        : "A version for each channel"}
                    </h2>
                    <div className="presence__filters">
                      <div
                        role="group"
                        aria-label={
                          es ? "Estado de las piezas" : "Content status"
                        }
                      >
                        {[
                          ["IN_REVIEW", es ? "Por revisar" : "To review"],
                          ["APPROVED", es ? "Aprobadas" : "Approved"],
                          ["PUBLISHED", es ? "Publicadas" : "Published"],
                          [
                            "CHANGES_REQUESTED",
                            es ? "Cambios solicitados" : "Changes requested",
                          ],
                          ["DISCARDED", es ? "Descartadas" : "Discarded"],
                          ["ALL", es ? "Todas las etapas" : "All stages"],
                        ].map(([value, label]) => (
                          <button
                            type="button"
                            key={value}
                            aria-pressed={draftStatus === value}
                            onClick={() => setDraftStatus(value!)}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <label>
                        {es ? "Red" : "Channel"}
                        <select
                          value={draftChannel}
                          onChange={(e) => setDraftChannel(e.target.value)}
                        >
                          <option value="ALL">
                            {es ? "Todas las redes" : "All channels"}
                          </option>
                          {Object.entries(platformNames)
                            .filter(([key]) =>
                              dashboard?.activePlatforms.includes(key),
                            )
                            .map(([key, name]) => (
                              <option value={key} key={key}>
                                {name}
                              </option>
                            ))}
                        </select>
                      </label>
                    </div>
                    {visibleDrafts.map((d) => (
                      <article className="presence__row" key={d.id}>
                        <div className="presence__row-head">
                          <span className="presence__badge">
                            {platformNames[d.platform]}
                          </span>
                          <span className="presence__badge">
                            {displayStatus(d.status, es)}
                          </span>
                          {d.risk === "HIGH" && (
                            <span className="presence__badge presence__attention">
                              {es ? "Revisión especial" : "Special review"}
                            </span>
                          )}
                        </div>
                        <h3>{draftTitle(d)}</h3>
                        {!isActivePlatform(d.platform) && (
                          <p role="status" className="presence__muted">
                            {es
                              ? "Red pausada. Tu texto se conserva; podrás guardarlo cuando vuelva a activarse."
                              : "Channel paused. Your text is preserved; you can save it when the channel is enabled again."}
                          </p>
                        )}
                        <div className="presence__piece-layout">
                          <a
                            className="presence__piece-shortcut"
                            href={`#review-d-${d.id}`}
                          >
                            {es ? "Revisar publicación" : "Review post"}
                          </a>
                          <div className="presence__piece-material">
                            <SocialPostPreview
                              locale={locale}
                              platform={d.platform}
                              body={d.body}
                              assets={previewAssets(
                                assets.filter(
                                  (a) =>
                                    a.draft_id === d.id &&
                                    a.status !== "CHANGES_REQUESTED",
                                ),
                              )}
                              title={
                                ideas.find((idea) => idea.id === d.idea_id)
                                  ?.title
                              }
                              publishedUrl={d.published_url || undefined}
                            />
                            <CaptionEditor
                              draft={d}
                              locale={locale}
                              csrfToken={session.csrfToken}
                              canManage={canManage}
                              disabled={busy || !isActivePlatform(d.platform)}
                              onSaved={applyDraftRevision}
                              onOpenChange={handleEditorOpen}
                            />
                            <details className="presence__provenance">
                              <summary>
                                {es
                                  ? "Producción, archivos y revisión"
                                  : "Production, files and review"}
                              </summary>
                              {d.visual_brief && (
                                <p>
                                  <strong>
                                    {es
                                      ? "Indicación visual"
                                      : "Visual direction"}
                                  </strong>
                                  <br />
                                  {d.visual_brief}
                                </p>
                              )}
                              <p>
                                {es ? "Nivel de revisión" : "Review level"}:{" "}
                                {(
                                  {
                                    LOW: es ? "Habitual" : "Standard",
                                    MEDIUM: es
                                      ? "Requiere atención"
                                      : "Needs attention",
                                    HIGH: es
                                      ? "Revisión especial"
                                      : "Special review",
                                  } as Record<string, string>
                                )[d.risk] || d.risk}
                              </p>
                              {assets
                                .filter(
                                  (a) =>
                                    a.draft_id === d.id &&
                                    a.status !== "CHANGES_REQUESTED",
                                )
                                .map((a) => (
                                  <p key={a.id}>
                                    <a
                                      href={a.asset_url}
                                      target="_blank"
                                      rel="noreferrer"
                                    >
                                      {es
                                        ? "Abrir archivo vinculado"
                                        : "Open linked asset"}
                                    </a>
                                    {" · "}
                                    {(
                                      {
                                        IMAGE: es ? "Imagen" : "Image",
                                        VIDEO: "Video",
                                        SCREEN_CAPTURE: es
                                          ? "Captura"
                                          : "Screen capture",
                                      } as Record<string, string>
                                    )[a.kind] || a.kind}
                                    {" · "}
                                    {displayStatus(a.status, es)}
                                  </p>
                                ))}
                              {d.review_note && (
                                <p>
                                  <strong>
                                    {es ? "Última revisión" : "Latest review"}
                                  </strong>
                                  <br />
                                  {d.review_note}
                                </p>
                              )}
                            </details>
                          </div>
                          <aside
                            className="presence__piece-controls"
                            id={`review-d-${d.id}`}
                          >
                            <h4>
                              {es ? "Revisar publicación" : "Review post"}
                            </h4>
                            {canManage && <div>{publicationDetails(d)}</div>}
                            {["IN_REVIEW", "CHANGES_REQUESTED"].includes(
                              d.status,
                            ) && priorityControls("drafts", d)}
                            {canManage &&
                              isActivePlatform(d.platform) &&
                              d.status === "IN_REVIEW" && (
                                <ReviewForm
                                  storageKey={reviewKey("draft", d.id)}
                                  onEditingChange={handleFeedbackOpen}
                                  approveLabel={
                                    es ? "Aprobar texto" : "Approve copy"
                                  }
                                  showApprove={false}
                                  locale={locale}
                                  busy={busy || editingDrafts.has(d.id)}
                                  onReview={(decision, note) =>
                                    post(`drafts/${d.id}/package-review`, {
                                      decision,
                                      note,
                                      expectedUpdatedAt: d.updated_at,
                                      assetIds: assets
                                        .filter(
                                          (asset) =>
                                            asset.draft_id === d.id &&
                                            asset.status === "IN_REVIEW",
                                        )
                                        .map((asset) => asset.id),
                                    })
                                  }
                                />
                              )}
                            {canManage &&
                              [
                                "IN_REVIEW",
                                "CHANGES_REQUESTED",
                                "DISCARDED",
                              ].includes(d.status) && (
                                <RecoveryActions
                                  description={
                                    es
                                      ? "Se descartarán el texto y sus archivos pendientes. Podrás recuperarlos desde Descartadas."
                                      : "The text and its pending assets will be discarded. You can restore them from Discarded."
                                  }
                                  key={`drafts:${d.id}:${d.updated_at}`}
                                  locale={locale}
                                  entityLabel={es ? "publicación" : "post"}
                                  itemTitle={draftTitle(d)}
                                  busy={
                                    busy ||
                                    !isActivePlatform(d.platform) ||
                                    editingDrafts.has(d.id) ||
                                    feedbackEditing.has(
                                      reviewKey("draft", d.id),
                                    )
                                  }
                                  discarded={d.status === "DISCARDED"}
                                  onDiscard={() =>
                                    lifecycle(
                                      "drafts",
                                      d,
                                      "discard",
                                      draftTitle(d),
                                    )
                                  }
                                  onRestore={() =>
                                    lifecycle(
                                      "drafts",
                                      d,
                                      "restore",
                                      draftTitle(d),
                                    )
                                  }
                                />
                              )}
                          </aside>
                        </div>
                      </article>
                    ))}
                    {pages.drafts.hasMore && (
                      <button
                        type="button"
                        disabled={busy || !pages.drafts.nextCursor}
                        onClick={() => void loadMore("drafts")}
                      >
                        {es ? "Cargar más publicaciones" : "Load more posts"}
                      </button>
                    )}
                    {canShowEmpty && !visibleDrafts.length && (
                      <p className="presence__muted">
                        {es
                          ? "No hay piezas en este filtro. Puedes ver las otras etapas arriba."
                          : "No pieces in this filter. Choose another stage above."}
                      </p>
                    )}
                  </section>
                </div>
              </details>
            </>
          )}
          {tab === "production" && (
            <div className="presence__grid" aria-busy={loading}>
              {localPreview && <CompositionProduction />}

              {canManage && (
                <ManualEntry
                  id="presence-add-asset"
                  title={
                    es ? "Agregar imagen o video" : "Add an image or video"
                  }
                  description={
                    es
                      ? "Vincula un archivo a una publicación y cuéntanos de dónde viene."
                      : "Link a file to a post and tell us where it comes from."
                  }
                  savedLabel={es ? "Guardado" : "Saved"}
                >
                  <form onSubmit={(e) => void post("assets", formValues(e))}>
                    <label>
                      {es ? "Publicación" : "Post"}
                      <select name="draftId" required>
                        {editableParents.map((d) => (
                          <option key={d.id} value={d.id}>
                            {platformNames[d.platform]} · {draftTitle(d)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {es ? "Tipo" : "Type"}
                      <select name="kind">
                        <option value="IMAGE">{es ? "Imagen" : "Image"}</option>
                        <option value="VIDEO">Video</option>
                        <option value="SCREEN_CAPTURE">
                          {es ? "Captura" : "Screen capture"}
                        </option>
                      </select>
                    </label>
                    <label>
                      {es ? "Enlace al archivo" : "Asset link"}
                      <input
                        name="assetUrl"
                        type="url"
                        pattern="https://.*"
                        required
                        maxLength={1200}
                      />
                    </label>
                    <label>
                      {es ? "Derechos" : "Rights"}
                      <select name="rightsBasis">
                        <option value="ORIGINAL">
                          {es ? "Original" : "Original"}
                        </option>
                        <option value="LICENSED">
                          {es ? "Con licencia" : "Licensed"}
                        </option>
                        <option value="PUBLIC_DOMAIN">
                          {es ? "Dominio público" : "Public domain"}
                        </option>
                        <option value="PERMISSIONED">
                          {es ? "Con permiso" : "Permitted"}
                        </option>
                      </select>
                    </label>
                    <label>
                      {es
                        ? "Origen y alcance de uso"
                        : "Source and usage rights"}
                      <textarea
                        name="rightsNote"
                        required
                        minLength={10}
                        maxLength={1000}
                      />
                    </label>
                    <button disabled={busy || !editableParents.length}>
                      {es
                        ? "Enviar archivo a revisión"
                        : "Send asset to review"}
                    </button>
                    {canShowEmpty && !editableParents.length && (
                      <p className="presence__muted">{noActiveTargets}</p>
                    )}
                  </form>
                </ManualEntry>
              )}
              {canManage && (
                <ManualEntry
                  id="presence-add-date"
                  title={es ? "Proponer una fecha" : "Propose a date"}
                  description={
                    es
                      ? "Elige la publicación y el momento en que tendría más sentido compartirla."
                      : "Choose the post and a suitable moment to share it."
                  }
                  savedLabel={es ? "Guardado" : "Saved"}
                >
                  <form
                    onSubmit={(e) => {
                      const data = formValues(e)
                      void post("calendar", {
                        ...data,
                        proposedFor: new Date(
                          String(data.proposedFor),
                        ).toISOString(),
                      })
                    }}
                  >
                    <label>
                      {es ? "Publicación" : "Post"}
                      <select name="draftId" required>
                        {editableParents.map((d) => (
                          <option key={d.id} value={d.id}>
                            {platformNames[d.platform]} · {draftTitle(d)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {es ? "Fecha y hora local" : "Local date and time"}
                      <input
                        name="proposedFor"
                        type="datetime-local"
                        required
                      />
                    </label>
                    <label>
                      {es ? "Por qué esa fecha" : "Why this date"}
                      <textarea
                        name="rationale"
                        required
                        minLength={10}
                        maxLength={1000}
                      />
                    </label>
                    <button disabled={busy || !editableParents.length}>
                      {es ? "Guardar propuesta" : "Save proposal"}
                    </button>
                    {canShowEmpty && !editableParents.length && (
                      <p className="presence__muted">{noActiveTargets}</p>
                    )}
                  </form>
                </ManualEntry>
              )}

              <section className="presence__panel presence__panel--full">
                <p className="presence__eyebrow">
                  {es ? "DISEÑO Y PRODUCCIÓN" : "DESIGN AND PRODUCTION"}
                </p>
                <h2>{es ? "Imágenes y videos" : "Images and videos"}</h2>
                <div
                  className="presence__filters"
                  role="group"
                  aria-label={es ? "Estado de los archivos" : "Asset status"}
                >
                  {[
                    ["IN_REVIEW", es ? "Por revisar" : "To review"],
                    ["APPROVED", es ? "Aprobados" : "Approved"],
                    ["ALL", es ? "Todas las etapas" : "All stages"],
                  ].map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={assetStatus === value}
                      onClick={() => setAssetStatus(value!)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {visibleAssets.map((a) => (
                  <article className="presence__row" key={a.id}>
                    <div className="presence__row-head">
                      <span className="presence__badge">
                        {(
                          {
                            IMAGE: es ? "Imagen" : "Image",
                            VIDEO: "Video",
                            SCREEN_CAPTURE: es ? "Captura" : "Screen capture",
                          } as Record<string, string>
                        )[a.kind] || (es ? "Archivo" : "File")}
                      </span>
                      <span className="presence__badge">
                        {displayStatus(a.status, es)}
                      </span>
                    </div>
                    <h3>{draftTitle(a.draft_id)}</h3>
                    <div className="presence__piece-layout">
                      <a
                        className="presence__piece-shortcut"
                        href={`#review-a-${a.id}`}
                      >
                        {es ? "Revisar archivo" : "Review asset"}
                      </a>
                      <div className="presence__piece-material">
                        <SocialPostPreview
                          locale={locale}
                          platform={
                            drafts.find((d) => d.id === a.draft_id)?.platform ||
                            "LINKEDIN"
                          }
                          body={
                            drafts.find((d) => d.id === a.draft_id)?.body || ""
                          }
                          assets={previewAssets([a])}
                        />
                        <details className="presence__provenance">
                          <summary>
                            {es
                              ? "Derechos y procedencia"
                              : "Rights and provenance"}
                          </summary>
                          <p>{a.rights_note}</p>
                          <small>{a.rights_basis}</small>
                          {a.review_note && <p>{a.review_note}</p>}
                        </details>
                      </div>
                      <aside
                        className="presence__piece-controls"
                        id={`review-a-${a.id}`}
                      >
                        <h4>{es ? "Revisar archivo" : "Review asset"}</h4>
                        {a.status === "IN_REVIEW" &&
                          !editableParentIds.has(a.draft_id) && (
                            <p className="presence__muted">
                              {es
                                ? "La publicación ya no está en preparación. Este archivo es solo de consulta."
                                : "The post is no longer being prepared. This asset is available for reference only."}
                            </p>
                          )}
                        {canManage &&
                          a.status === "IN_REVIEW" &&
                          editableParentIds.has(a.draft_id) && (
                            <ReviewForm
                              storageKey={reviewKey("asset", a.id)}
                              onEditingChange={handleFeedbackOpen}
                              approveLabel={
                                es ? "Aprobar archivo" : "Approve asset"
                              }
                              locale={locale}
                              busy={busy}
                              onReview={(decision, note) =>
                                post(`assets/${a.id}/review`, {
                                  decision,
                                  note,
                                })
                              }
                            />
                          )}
                      </aside>
                    </div>
                  </article>
                ))}
                {canShowEmpty && !visibleAssets.length && (
                  <p className="presence__muted">
                    {es
                      ? "No hay archivos en este filtro."
                      : "No assets in this filter."}
                  </p>
                )}
              </section>

              <section className="presence__panel presence__panel--full">
                <p className="presence__eyebrow">
                  {es ? "CALENDARIO EDITORIAL" : "EDITORIAL CALENDAR"}
                </p>
                <h2>{es ? "Fechas propuestas" : "Proposed dates"}</h2>
                {calendar.map((c) => (
                  <article className="presence__row" key={c.id}>
                    <span className="presence__badge">
                      {displayStatus(c.status, es)}
                    </span>
                    {isPausedDraft(c.draft_id) && (
                      <span className="presence__badge">
                        {es ? "Red pausada" : "Channel paused"}
                      </span>
                    )}
                    <h3>
                      {draftTitle(c.draft_id)} ·{" "}
                      {new Date(c.proposed_for).toLocaleString(locale)}
                    </h3>
                    <div className="presence__piece-layout">
                      <a
                        className="presence__piece-shortcut"
                        href={`#review-c-${c.id}`}
                      >
                        {es ? "Revisar fecha" : "Review date"}
                      </a>
                      <div className="presence__piece-material">
                        <SocialPostPreview
                          locale={locale}
                          platform={
                            drafts.find((d) => d.id === c.draft_id)?.platform ||
                            "LINKEDIN"
                          }
                          body={
                            drafts.find((d) => d.id === c.draft_id)?.body || ""
                          }
                          assets={previewAssets(
                            assets.filter(
                              (a) =>
                                a.draft_id === c.draft_id &&
                                a.status !== "CHANGES_REQUESTED",
                            ),
                          )}
                        />
                        <details className="presence__provenance">
                          <summary>
                            {es
                              ? "Por qué se propone esta fecha"
                              : "Why this date is proposed"}
                          </summary>
                          <p>{c.rationale}</p>
                          {c.review_note && <p>{c.review_note}</p>}
                        </details>
                      </div>
                      <aside
                        className="presence__piece-controls"
                        id={`review-c-${c.id}`}
                      >
                        <h4>{es ? "Revisar fecha" : "Review date"}</h4>
                        {c.status === "PROPOSED" &&
                          !editableParentIds.has(c.draft_id) && (
                            <p className="presence__muted">
                              {isPausedDraft(c.draft_id)
                                ? es
                                  ? "La red está pausada. Esta fecha es solo de consulta."
                                  : "The channel is paused. This date is available for reference only."
                                : es
                                  ? "La publicación ya no está en preparación. Esta fecha es solo de consulta."
                                  : "The post is no longer being prepared. This date is available for reference only."}
                            </p>
                          )}
                        {canManage &&
                          c.status === "PROPOSED" &&
                          editableParentIds.has(c.draft_id) && (
                            <ReviewForm
                              storageKey={reviewKey("date", c.id)}
                              onEditingChange={handleFeedbackOpen}
                              approveLabel={
                                es ? "Aprobar fecha" : "Approve date"
                              }
                              locale={locale}
                              busy={busy}
                              onReview={(decision, note) =>
                                post(`calendar/${c.id}/review`, {
                                  decision,
                                  note,
                                })
                              }
                            />
                          )}
                      </aside>
                    </div>
                  </article>
                ))}
                {canShowEmpty && !calendar.length && (
                  <p className="presence__muted">
                    {es ? "No hay fechas propuestas." : "No proposed dates."}
                  </p>
                )}
              </section>
            </div>
          )}
          {tab === "community" && (
            <div className="presence__grid" aria-busy={loading}>
              {canManage && (
                <>
                  <ManualEntry
                    id="presence-add-interaction"
                    title={
                      es
                        ? "Registrar una conversación"
                        : "Record a conversation"
                    }
                    description={
                      es
                        ? "Guarda qué pasó y el enlace para poder retomarlo."
                        : "Save what happened and its link so you can follow up."
                    }
                    savedLabel={
                      es ? "Conversación guardada" : "Conversation saved"
                    }
                  >
                    <form
                      onSubmit={(e) => {
                        const data = formValues(e)
                        void post("interactions", {
                          ...data,
                          explicitInterest: data.explicitInterest === "on",
                        })
                      }}
                    >
                      <label>
                        {es ? "Red" : "Channel"}
                        <select name="platform" required>
                          {activeChannels.map(([v, n]) => (
                            <option key={v} value={v}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        URL HTTPS
                        <input
                          name="externalUrl"
                          required
                          type="url"
                          pattern="https://.*"
                          maxLength={1200}
                        />
                      </label>
                      <label>
                        {es ? "Qué ocurrió" : "What happened"}
                        <textarea
                          name="summary"
                          required
                          minLength={10}
                          maxLength={2000}
                        />
                      </label>
                      <label className="presence__check">
                        <input type="checkbox" name="explicitInterest" />
                        {es
                          ? "Expresó interés comercial explícito"
                          : "Expressed explicit commercial interest"}
                      </label>
                      <button disabled={busy || !activeChannels.length}>
                        {es ? "Registrar" : "Record"}
                      </button>
                      {canShowEmpty && !activeChannels.length && (
                        <p className="presence__muted">{noActiveTargets}</p>
                      )}
                    </form>
                  </ManualEntry>
                  <ManualEntry
                    id="presence-add-reply"
                    title={es ? "Escribir una respuesta" : "Write a reply"}
                    description={
                      es
                        ? "Prepara una respuesta para revisarla antes de enviarla."
                        : "Prepare a reply for review before sending it."
                    }
                    savedLabel={es ? "Respuesta guardada" : "Reply saved"}
                  >
                    <form
                      onSubmit={(e) =>
                        void post("response_suggestions", formValues(e))
                      }
                    >
                      <label>
                        {es ? "Interacción" : "Interaction"}
                        <select name="interactionId" required>
                          {activeInteractions.map((x) => (
                            <option key={x.id} value={x.id}>
                              {platformNames[x.platform]} ·{" "}
                              {x.summary.slice(0, 55)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        {es ? "Respuesta" : "Response"}
                        <textarea
                          name="body"
                          required
                          minLength={10}
                          maxLength={3000}
                        />
                      </label>
                      <label>
                        {es ? "Por qué responder así" : "Why this response"}
                        <textarea
                          name="rationale"
                          required
                          minLength={10}
                          maxLength={1000}
                        />
                      </label>
                      <button disabled={busy || !activeInteractions.length}>
                        {es ? "Enviar a revisión" : "Send to review"}
                      </button>
                      {canShowEmpty && !activeInteractions.length && (
                        <p className="presence__muted">{noActiveTargets}</p>
                      )}
                    </form>
                  </ManualEntry>
                </>
              )}

              <section className="presence__panel presence__panel--full">
                <p className="presence__eyebrow">
                  {es ? "CONVERSACIONES" : "CONVERSATIONS"}
                </p>
                <h2>
                  {es ? "Señales con procedencia" : "Signals with provenance"}
                </h2>
                {interactions.map((x) => (
                  <article className="presence__row" key={x.id}>
                    <span className="presence__badge">
                      {platformNames[x.platform]}
                    </span>
                    {!isActivePlatform(x.platform) && (
                      <span className="presence__badge">
                        {es ? "Red pausada" : "Channel paused"}
                      </span>
                    )}
                    {x.explicit_interest === 1 && (
                      <span className="presence__badge">
                        {es ? "Interés explícito" : "Explicit interest"}
                      </span>
                    )}
                    <p>{x.summary}</p>
                    <a href={x.external_url} target="_blank" rel="noreferrer">
                      {es ? "Ver origen" : "View source"} ↗
                    </a>
                    <h4>{es ? "Respuesta sugerida" : "Suggested response"}</h4>
                    {responses
                      .filter((r) => r.interaction_id === x.id)
                      .map((r) => (
                        <div key={r.id}>
                          <span className="presence__badge">
                            {displayStatus(r.status, es)}
                          </span>
                          <div className="presence__reply-preview">
                            <span className="presence__eyebrow">
                              {es
                                ? "VISTA PREVIA DE RESPUESTA · NO ENVIADA"
                                : "REPLY PREVIEW · NOT SENT"}
                            </span>
                            <strong>
                              Brunova · {platformNames[x.platform]}
                            </strong>
                            <p className="presence__body">{r.body}</p>
                          </div>
                          <details className="presence__provenance">
                            <summary>
                              {es ? "Por qué esta respuesta" : "Why this reply"}
                            </summary>
                            <p>{r.rationale}</p>
                          </details>
                          {canManage &&
                            isActivePlatform(x.platform) &&
                            r.status === "IN_REVIEW" && (
                              <ReviewForm
                                storageKey={reviewKey("reply", r.id)}
                                onEditingChange={handleFeedbackOpen}
                                approveLabel={
                                  es ? "Aprobar respuesta" : "Approve reply"
                                }
                                locale={locale}
                                busy={busy}
                                onReview={(decision, note) =>
                                  post(`response_suggestions/${r.id}/review`, {
                                    decision,
                                    note,
                                  })
                                }
                              />
                            )}
                        </div>
                      ))}
                  </article>
                ))}
                {canShowEmpty && !interactions.length && (
                  <p className="presence__muted">
                    {es
                      ? "No hay interacciones registradas."
                      : "No recorded interactions."}
                  </p>
                )}
              </section>
            </div>
          )}
          {tab === "ads" && (
            <div className="presence__grid" aria-busy={loading}>
              {canManage && (
                <ManualEntry
                  id="presence-add-ad"
                  title={
                    es ? "Proponer una prueba de anuncio" : "Propose an ad test"
                  }
                  description={
                    es
                      ? "Parte de una publicación con resultados registrados. Aquí no se gasta dinero."
                      : "Start from a post with recorded results. No money is spent here."
                  }
                  savedLabel={es ? "Guardado" : "Saved"}
                >
                  <form
                    onSubmit={(e) => {
                      const data = formValues(e)
                      void post("ad_proposals", {
                        ...data,
                        budgetCents: Math.round(Number(data.budget) * 100),
                      })
                    }}
                  >
                    <label>
                      {es ? "Publicación" : "Published post"}
                      <select name="draftId" required>
                        {adParents.map((d) => (
                          <option value={d.id} key={d.id}>
                            {platformNames[d.platform]} · {draftTitle(d)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {es
                        ? "¿Qué quieres comprobar?"
                        : "What do you want to test?"}
                      <textarea
                        name="hypothesis"
                        required
                        minLength={20}
                        maxLength={1000}
                      />
                    </label>
                    <label>
                      {es ? "Audiencia" : "Audience"}
                      <input
                        name="audience"
                        required
                        minLength={10}
                        maxLength={500}
                      />
                    </label>
                    <label>
                      {es
                        ? "Presupuesto máximo propuesto (MXN)"
                        : "Proposed maximum budget (MXN)"}
                      <input
                        name="budget"
                        type="number"
                        min="1"
                        max="10000"
                        step="0.01"
                        required
                      />
                    </label>
                    <button disabled={busy || !adParents.length}>
                      {es ? "Guardar propuesta" : "Save proposal"}
                    </button>
                    {canShowEmpty && !adParents.length && (
                      <p className="presence__muted">{noActiveTargets}</p>
                    )}
                  </form>
                </ManualEntry>
              )}

              <section className="presence__panel presence__panel--full">
                <p className="presence__eyebrow">
                  {es ? "AMPLIFICACIÓN" : "AMPLIFICATION"}
                </p>
                <h2>
                  {es
                    ? "Pagar solo para aprender algo concreto"
                    : "Spend to test a clear hypothesis"}
                </h2>
                <p className="presence__muted">
                  {es
                    ? "Las propuestas no crean campañas ni gastan dinero. Solo entran publicaciones con URL registrada y métricas observadas."
                    : "Proposals do not create campaigns or spend money. Only posts with a recorded URL and observed metrics qualify."}
                </p>
                {ads.map((a) => (
                  <article className="presence__row" key={a.id}>
                    <span className="presence__badge">
                      {displayStatus(a.status, es)}
                    </span>
                    <h3>{a.hypothesis}</h3>
                    {drafts.find((d) => d.id === a.draft_id) && (
                      <SocialPostPreview
                        locale={locale}
                        platform={
                          drafts.find((d) => d.id === a.draft_id)!.platform
                        }
                        body={drafts.find((d) => d.id === a.draft_id)!.body}
                        assets={previewAssets(
                          assets.filter(
                            (asset) =>
                              asset.draft_id === a.draft_id &&
                              asset.status === "APPROVED",
                          ),
                        )}
                      />
                    )}
                    <p>{a.audience}</p>
                    <p>
                      <strong>
                        {es ? "Máximo propuesto" : "Proposed maximum"}
                      </strong>
                      <br />
                      {(a.budget_cents / 100).toLocaleString(locale, {
                        style: "currency",
                        currency: "MXN",
                      })}
                    </p>
                  </article>
                ))}
                {canShowEmpty && !ads.length && (
                  <p className="presence__muted">
                    {es
                      ? "Aún no hay pruebas propuestas."
                      : "No proposed experiments yet."}
                  </p>
                )}
              </section>
            </div>
          )}
          {tab === "results" &&
            session.actor.capabilities.includes("VIEW_ACQUISITION") && (
              <CommercialResults
                session={session}
                drafts={drafts}
                interactions={interactions}
                es={es}
              />
            )}
          {tab === "results" && (
            <div className="presence__grid" aria-busy={loading}>
              {canManage && (
                <ManualEntry
                  id="presence-add-baseline"
                  title={
                    es
                      ? "Actualizar cifras de una cuenta"
                      : "Update account figures"
                  }
                  description={
                    es
                      ? "Registra los seguidores que ves en el panel oficial, con su enlace."
                      : "Record the followers shown by the official dashboard, with its link."
                  }
                  savedLabel={es ? "Guardado" : "Saved"}
                >
                  <form
                    onSubmit={(e) => {
                      const data = formValues(e)
                      void post("channel_snapshots", {
                        ...data,
                        observedAt: new Date().toISOString(),
                        followers: Number(data.followers),
                        publishedPosts:
                          data.publishedPosts === ""
                            ? null
                            : Number(data.publishedPosts),
                      })
                    }}
                  >
                    <label>
                      {es ? "Red" : "Channel"}
                      <select name="platform" required>
                        {activeChannels.map(([value, name]) => (
                          <option key={value} value={value}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {es
                        ? "Enlace de la cuenta o panel oficial"
                        : "Official account or dashboard URL"}
                      <input
                        name="sourceUrl"
                        type="url"
                        pattern="https://.*"
                        required
                        maxLength={1200}
                      />
                    </label>
                    <label>
                      {es ? "Seguidores observados" : "Observed followers"}
                      <input
                        name="followers"
                        type="number"
                        min="0"
                        step="1"
                        required
                      />
                    </label>
                    <label>
                      {es
                        ? "Publicaciones visibles (opcional)"
                        : "Visible posts (optional)"}
                      <input
                        name="publishedPosts"
                        type="number"
                        min="0"
                        step="1"
                      />
                    </label>
                    <label>
                      {es ? "Qué mostró el origen" : "What the source showed"}
                      <textarea
                        name="sourceNote"
                        required
                        minLength={10}
                        maxLength={1000}
                      />
                    </label>
                    <button disabled={busy || !activeChannels.length}>
                      {es ? "Guardar observación" : "Save observation"}
                    </button>
                    {canShowEmpty && !activeChannels.length && (
                      <p className="presence__muted">{noActiveTargets}</p>
                    )}
                  </form>
                </ManualEntry>
              )}

              <section className="presence__panel presence__panel--full">
                <p className="presence__eyebrow">
                  {es ? "LÍNEA BASE POR RED" : "CHANNEL BASELINE"}
                </p>
                <h2>
                  {es
                    ? "Lo observado antes de publicar"
                    : "Observed before publication"}
                </h2>
                <p className="presence__muted">
                  {es
                    ? "Seguidores y publicaciones visibles en las cuentas oficiales, con fecha y origen. Estas cifras no son resultados de las piezas preparadas."
                    : "Followers and visible posts on official accounts, with time and source. These are not results of the prepared pieces."}
                </p>
                {(canShowEmpty || latestChannelSnapshots.length > 0) && (
                  <p className="presence__muted">
                    {es
                      ? `Cobertura: ${latestChannelSnapshots.length} de ${dashboard?.activePlatforms.length ?? 0} cuentas verificadas. “—” significa que falta una observación; es distinto de cero.`
                      : `Coverage: ${latestChannelSnapshots.length} of ${dashboard?.activePlatforms.length ?? 0} verified accounts. “—” means no observation, which differs from zero.`}
                  </p>
                )}
                <div
                  className="presence__chart"
                  role="img"
                  aria-label={
                    es
                      ? "Seguidores observados por red"
                      : "Observed followers by channel"
                  }
                >
                  <h3>{es ? "Seguidores observados" : "Observed followers"}</h3>
                  {Object.entries(platformNames)
                    .filter(([key]) => dashboard?.activePlatforms.includes(key))
                    .map(([platform, name]) => {
                      const snapshot = latestChannelSnapshots.find(
                        (item) => item.platform === platform,
                      )
                      return (
                        <div className="presence__chart-row" key={platform}>
                          <span>{name}</span>
                          <div className="presence__chart-track">
                            <div
                              style={{
                                width: snapshot
                                  ? `${(snapshot.followers / largestFollowerCount) * 100}%`
                                  : "0%",
                              }}
                            />
                          </div>
                          <strong>
                            {snapshot
                              ? snapshot.followers.toLocaleString(locale)
                              : "—"}
                          </strong>
                        </div>
                      )
                    })}
                </div>
                {latestChannelSnapshots.map((item) => {
                  const previous = priorChannelSnapshot(item)
                  const delta = previous
                    ? item.followers - previous.followers
                    : null
                  return (
                    <article className="presence__row" key={item.id}>
                      <h3>{platformNames[item.platform]}</h3>
                      <p>
                        {item.followers.toLocaleString(locale)}{" "}
                        {es ? "seguidores" : "followers"}
                        {item.published_posts === null
                          ? ""
                          : ` · ${item.published_posts.toLocaleString(locale)} ${es ? "publicaciones visibles" : "visible posts"}`}
                      </p>
                      {previous && (
                        <p className="presence__muted">
                          {es ? "Cambio de la cuenta" : "Account change"}:{" "}
                          {delta! >= 0 ? "+" : ""}
                          {delta!.toLocaleString(locale)}{" "}
                          {es ? "seguidores desde" : "followers since"}{" "}
                          {new Date(previous.observed_at).toLocaleDateString(
                            locale,
                          )}
                          .{" "}
                          {es
                            ? "Sin atribución a una publicación."
                            : "Not attributed to a post."}
                        </p>
                      )}
                      <small>
                        {new Date(item.observed_at).toLocaleString(locale)}
                      </small>
                      <details className="presence__provenance">
                        <summary>
                          {es
                            ? "Fuente de esta cifra"
                            : "Source of this figure"}
                        </summary>
                        <p>{item.source_note}</p>
                        <a
                          href={item.source_url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {es ? "Consultar fuente" : "View source"}
                        </a>
                      </details>
                    </article>
                  )
                })}
                {canShowEmpty && !latestChannelSnapshots.length && (
                  <p className="presence__muted">
                    {es
                      ? "Aún no hay cifras de cuenta verificadas."
                      : "No verified account counts yet."}
                  </p>
                )}
              </section>
            </div>
          )}
          {tab === "results" && (
            <div className="presence__grid" aria-busy={loading}>
              {canManage && (
                <ManualEntry
                  id="presence-add-metrics"
                  title={
                    es
                      ? "Agregar resultados de una publicación"
                      : "Add post results"
                  }
                  description={
                    es
                      ? "Copia las cifras del panel de la red. Conservamos su fuente y fecha."
                      : "Copy figures from the platform dashboard. Their source and date are preserved."
                  }
                  savedLabel={es ? "Guardado" : "Saved"}
                >
                  <form
                    onSubmit={(e) => {
                      const data = formValues(e)
                      void post("metric_snapshots", {
                        ...data,
                        observedAt: new Date().toISOString(),
                        impressions: Number(data.impressions),
                        views: Number(data.views),
                        comments: Number(data.comments),
                        shares: Number(data.shares),
                        saves: Number(data.saves),
                        clicks: Number(data.clicks),
                      })
                    }}
                  >
                    <label>
                      {es ? "Publicación" : "Published post"}
                      <select name="draftId" required>
                        {publishedParents.map((d) => (
                          <option key={d.id} value={d.id}>
                            {platformNames[d.platform]} · {draftTitle(d)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {es ? "Enlace de origen" : "Source link"}
                      <input
                        name="sourceUrl"
                        type="url"
                        pattern="https://.*"
                        required
                        maxLength={1200}
                      />
                    </label>
                    {(
                      [
                        "impressions",
                        "views",
                        "comments",
                        "shares",
                        "saves",
                        "clicks",
                      ] as const
                    ).map((field) => (
                      <label key={field}>
                        {
                          (
                            {
                              impressions: es ? "Impresiones" : "Impressions",
                              views: es ? "Reproducciones" : "Views",
                              comments: es ? "Comentarios" : "Comments",
                              shares: es ? "Compartidos" : "Shares",
                              saves: es ? "Guardados" : "Saves",
                              clicks: es ? "Clics" : "Clicks",
                            } as Record<string, string>
                          )[field]
                        }
                        <input
                          name={field}
                          type="number"
                          min="0"
                          step="1"
                          required
                        />
                      </label>
                    ))}
                    <button disabled={busy || !publishedParents.length}>
                      {es ? "Guardar medición" : "Save metrics"}
                    </button>
                    {canShowEmpty && !publishedParents.length && (
                      <p className="presence__muted">{noActiveTargets}</p>
                    )}
                  </form>
                </ManualEntry>
              )}

              <section className="presence__panel presence__panel--full">
                <p className="presence__eyebrow">
                  {es ? "MEDICIÓN" : "MEASUREMENT"}
                </p>
                <h2>{es ? "Resultados observados" : "Observed results"}</h2>
                <p className="presence__muted">
                  {es
                    ? "Cada cifra debe venir de una publicación real y tener fecha y enlace de origen. No se estiman métricas ausentes."
                    : "Every count needs a real post, observation time and source link. Missing metrics are never estimated."}
                </p>
                {latestMetricByDraft.length > 0 && (
                  <div
                    className="presence__chart"
                    role="img"
                    aria-label={
                      es
                        ? "Impresiones de la última medición por publicación"
                        : "Latest impressions by post"
                    }
                  >
                    <h3>
                      {es
                        ? "Última medición por publicación"
                        : "Latest measurement by post"}
                    </h3>
                    {latestMetricByDraft.map((m) => (
                      <div className="presence__chart-row" key={m.draft_id}>
                        <span>{draftTitle(m.draft_id)}</span>
                        <div className="presence__chart-track">
                          <div
                            style={{
                              width: `${m.impressions > 0 ? Math.max(2, (m.impressions / largestImpressions) * 100) : 0}%`,
                            }}
                          />
                        </div>
                        <strong>{m.impressions.toLocaleString(locale)}</strong>
                      </div>
                    ))}
                  </div>
                )}
                {metrics.map((m) => (
                  <article className="presence__row" key={m.id}>
                    <h3>{draftTitle(m.draft_id)}</h3>
                    <p>
                      {m.impressions.toLocaleString(locale)}{" "}
                      {es ? "impresiones" : "impressions"} ·{" "}
                      {m.views.toLocaleString(locale)} {es ? "vistas" : "views"}{" "}
                      · {m.comments.toLocaleString(locale)}{" "}
                      {es ? "comentarios" : "comments"}
                    </p>
                    <p>
                      {m.shares.toLocaleString(locale)}{" "}
                      {es ? "compartidos" : "shares"} ·{" "}
                      {m.saves.toLocaleString(locale)}{" "}
                      {es ? "guardados" : "saves"} ·{" "}
                      {m.clicks.toLocaleString(locale)} clics
                    </p>
                    <small>
                      {new Date(m.observed_at).toLocaleString(locale)}
                    </small>{" "}
                    ·{" "}
                    <a href={m.source_url} target="_blank" rel="noreferrer">
                      {es ? "Ver origen" : "View source"} ↗
                    </a>
                  </article>
                ))}
                {canShowEmpty && !metrics.length && (
                  <p className="presence__muted">
                    {es
                      ? "Aún no hay métricas verificadas."
                      : "No verified metrics yet."}
                  </p>
                )}
              </section>
            </div>
          )}
        </div>
      </EditorialWidgetProvider>
    </main>
  )
  return (
    <ManualEntriesProvider key={session.actor.email} locale={locale}>
      <ReviewNotesProvider>{content}</ReviewNotesProvider>
    </ManualEntriesProvider>
  )
}
