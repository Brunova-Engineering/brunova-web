import { expect, it } from "vitest"
import { recommendPiece } from "@/components/presence/recommendation"

const pieces = [
  {
    id: "system",
    idea_id: "system-idea",
    platform: "LINKEDIN",
    status: "IN_REVIEW",
    created_at: "2026-11-01",
    priority: "NORMAL" as const,
  },
  {
    id: "manual",
    idea_id: "manual-idea",
    platform: "INSTAGRAM",
    status: "IN_REVIEW",
    created_at: "2026-12-01",
    priority: "NORMAL" as const,
  },
]
const ideas = [
  { id: "system-idea", origin: "DEV01_HQ", plan_version: 3 },
  {
    id: "manual-idea",
    origin: "JORGE",
    plan_version: 2,
    priority: "HIGH" as const,
  },
]
it("puts explicit manual or inherited priority ahead of algorithmic preference", () => {
  const result = recommendPiece(
    pieces,
    ideas,
    [],
    ["LINKEDIN", "INSTAGRAM"],
    3,
    new Set(["system"]),
  )
  expect(result?.piece.id).toBe("manual")
  expect(result?.manualPriority).toBe(true)
  const direct = recommendPiece(
    pieces.map((p) => ({
      ...p,
      priority: p.id === "manual" ? ("HIGH" as const) : ("NORMAL" as const),
    })),
    ideas.map((i) => ({ ...i, priority: "NORMAL" as const })),
    [],
    ["LINKEDIN", "INSTAGRAM"],
    3,
    new Set(),
  )
  expect(direct?.piece.id).toBe("manual")
})
it("never promotes archived, approved, published or paused-channel content through priority", () => {
  for (const status of [
    "DISCARDED",
    "APPROVED",
    "PUBLISHED",
    "CHANGES_REQUESTED",
  ]) {
    expect(
      recommendPiece(
        pieces.map((p) => (p.id === "manual" ? { ...p, status } : p)),
        ideas,
        [],
        ["LINKEDIN", "INSTAGRAM"],
        3,
        new Set(),
      )?.piece.id,
    ).toBe("system")
  }
  expect(
    recommendPiece(pieces, ideas, [], ["LINKEDIN"], 3, new Set())?.piece.id,
  ).toBe("system")
})
