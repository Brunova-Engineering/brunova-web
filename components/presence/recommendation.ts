type Idea = {
  id: string
  audience?: string
  offer?: string
  origin?: string
  plan_version?: number
  priority?: "NORMAL" | "HIGH"
}
type Piece = {
  id: string
  idea_id: string
  platform: string
  status: string
  created_at: string
  priority?: "NORMAL" | "HIGH"
  effective_priority?: "NORMAL" | "HIGH"
}
export type Outcome = {
  draft_id: string
  attributed_interactions: number
  human_attested_won: number
  attested_collected_by_currency: Record<string, string | number>
}

export function recommendPiece<T extends Piece>(
  pieces: T[],
  ideas: Idea[],
  outcomes: Outcome[],
  channels: string[],
  version: number,
  ready: Set<string>,
) {
  const byIdea = new Map(ideas.map((i) => [i.id, i]))
  const byPiece = new Map(pieces.map((p) => [p.id, p]))
  const ranked = pieces
    .filter((p) => p.status === "IN_REVIEW" && channels.includes(p.platform))
    .map((piece) => {
      const idea = byIdea.get(piece.idea_id)
      const related = outcomes.filter((o) => {
        const source = byPiece.get(o.draft_id)
        if (!idea?.audience || source?.status !== "PUBLISHED") return false
        const prior = byIdea.get(source.idea_id)
        return (
          prior?.origin === idea.origin &&
          prior?.audience === idea.audience &&
          prior?.offer === idea.offer
        )
      })
      const linked = related.reduce((n, o) => n + o.attributed_interactions, 0)
      const wins = related.reduce((n, o) => n + o.human_attested_won, 0)
      const receipts = related.filter((o) =>
        Object.values(o.attested_collected_by_currency).some(
          (n) => Number(n) > 0,
        ),
      ).length
      return {
        piece,
        supportingPieces: related.filter((o) => o.attributed_interactions > 0)
          .length,
        linked,
        wins,
        receipts,
        current: idea?.plan_version === version,
        qualified: !!idea?.origin,
        ready: ready.has(piece.id),
        manualPriority:
          piece.effective_priority === "HIGH" ||
          piece.priority === "HIGH" ||
          idea?.priority === "HIGH",
      }
    })
  // A single customer is a case to inspect. Prefer patterns only after independent pieces show interest.
  const strength = (r: (typeof ranked)[number]) =>
    r.supportingPieces >= 2 ? (r.receipts ? 3 : r.wins ? 2 : 1) : 0
  return ranked.sort(
    (a, b) =>
      Number(b.manualPriority) - Number(a.manualPriority) ||
      Number(b.current) - Number(a.current) ||
      Number(b.qualified) - Number(a.qualified) ||
      strength(b) - strength(a) ||
      Number(b.ready) - Number(a.ready) ||
      a.piece.created_at.localeCompare(b.piece.created_at),
  )[0]
}
