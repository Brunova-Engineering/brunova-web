export type IdeaReadinessInput = {
  status: string
  origin?: string | null
  evidence?: string | null
  plan_version?: number | null
  audience?: string | null
  offer?: string | null
  objective?: string | null
}

export type IdeaReadinessPlan = {
  version: number
  brief?: {
    audience: string
    offer: string
    objective: string
  } | null
}

export function hasProjectEvidence(idea: IdeaReadinessInput) {
  return (
    (idea.origin === "JORGE" || idea.origin === "DEV01_HQ") &&
    typeof idea.evidence === "string" &&
    idea.evidence.trim().length > 0
  )
}

/** Read-only guidance for new drafts; the Engine still validates every write. */
export function isIdeaReadyForPlan(
  idea: IdeaReadinessInput,
  plan?: IdeaReadinessPlan | null,
) {
  if (
    idea.status !== "BACKLOG" ||
    !hasProjectEvidence(idea) ||
    !plan?.brief ||
    !Number.isInteger(plan.version) ||
    plan.version < 0 ||
    !Number.isInteger(idea.plan_version) ||
    idea.plan_version == null ||
    idea.plan_version < 0
  )
    return false

  // The same immutable version establishes which brief backed the evidence.
  // Earlier DTOs did not include the objective, so current-version proof stays usable.
  if (idea.plan_version === plan.version) return true

  // Reordering work, pace or visual requirements changes the plan version but
  // does not invalidate evidence. Match exactly the three fields addDraft uses.
  return (["audience", "offer", "objective"] as const).every((field) => {
    const original = idea[field]
    return (
      typeof original === "string" &&
      original.trim().length > 0 &&
      original === plan.brief![field]
    )
  })
}
