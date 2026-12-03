import { expect, it } from "vitest"
import {
  hasProjectEvidence,
  isIdeaReadyForPlan,
  type IdeaReadinessInput,
  type IdeaReadinessPlan,
} from "@/components/presence/idea-readiness"

const plan: IdeaReadinessPlan = {
  version: 4,
  brief: {
    audience: "Responsables de operaciones",
    offer: "Diagnóstico de un flujo manual",
    objective: "Solicitar una conversación",
  },
}
const idea: IdeaReadinessInput = {
  status: "BACKLOG",
  origin: "JORGE",
  evidence: "Un flujo observado en el proyecto autorizado.",
  plan_version: 3,
  ...plan.brief,
}

it("keeps proven ideas available when a new plan changes only order, pace or visual requirements", () => {
  const reorderedPlan = {
    ...plan,
    order: ["ADAPT", "RESEARCH", "REVIEW", "PUBLISH", "LEARN"],
    brief: { ...plan.brief!, weeklyTarget: 5, requireVisual: true },
  }
  expect(isIdeaReadyForPlan(idea, reorderedPlan)).toBe(true)
  expect(isIdeaReadyForPlan({ ...idea, origin: "DEV01_HQ" }, plan)).toBe(true)
})

it("accepts same-version proof from an earlier DTO without fabricating missing snapshot fields", () => {
  const earlierDTO = {
    status: "BACKLOG",
    origin: "JORGE",
    evidence: "Actual authorized project evidence",
    plan_version: 4,
  }
  expect(isIdeaReadyForPlan(earlierDTO, plan)).toBe(true)
  expect(earlierDTO).not.toHaveProperty("objective")
})

it.each(["audience", "offer", "objective"] as const)(
  "rejects an earlier idea if the current %s changed",
  (field) => {
    expect(
      isIdeaReadyForPlan(idea, {
        ...plan,
        brief: { ...plan.brief!, [field]: "Un enfoque distinto" },
      }),
    ).toBe(false)
  },
)

it.each(["audience", "offer", "objective"] as const)(
  "requires a proven nonempty %s when the versions differ",
  (field) => {
    for (const missing of [undefined, null, "", "   "])
      expect(isIdeaReadyForPlan({ ...idea, [field]: missing }, plan)).toBe(
        false,
      )
  },
)

it("uses the Engine's exact brief comparison rather than normalizing an incompatible snapshot", () => {
  expect(
    isIdeaReadyForPlan({ ...idea, audience: ` ${idea.audience} ` }, plan),
  ).toBe(false)
  expect(
    isIdeaReadyForPlan(
      { ...idea, objective: idea.objective!.toLowerCase() },
      plan,
    ),
  ).toBe(false)
})

it("never treats legacy BACKLOG or a recognized origin alone as project proof", () => {
  for (const evidence of [undefined, null, "", "\n\t "])
    for (const version of [3, 4]) {
      const withoutProof = { ...idea, evidence, plan_version: version }
      expect(hasProjectEvidence(withoutProof)).toBe(false)
      expect(isIdeaReadyForPlan(withoutProof, plan)).toBe(false)
    }
  for (const origin of [undefined, null, "", "UNVERIFIED", "jorge"])
    expect(isIdeaReadyForPlan({ ...idea, origin, plan_version: 4 }, plan)).toBe(
      false,
    )
})

it.each([
  "RESEARCH_REQUIRED",
  "ARCHIVED",
  "DISCARDED",
  "APPROVED",
  "PUBLISHED",
])("does not override %s with proof or matching plan metadata", (status) => {
  expect(isIdeaReadyForPlan({ ...idea, status, plan_version: 4 }, plan)).toBe(
    false,
  )
})

it("fails closed while the plan or idea version metadata is unavailable", () => {
  for (const current of [
    undefined,
    null,
    { version: 4 },
    { version: -1, brief: plan.brief },
  ])
    expect(isIdeaReadyForPlan(idea, current)).toBe(false)
  for (const version of [undefined, null, -1, 1.5, Number.NaN])
    expect(isIdeaReadyForPlan({ ...idea, plan_version: version }, plan)).toBe(
      false,
    )
})

it("supports the Engine's initial version zero when it has genuine project proof", () => {
  expect(
    isIdeaReadyForPlan({ ...idea, plan_version: 0 }, { ...plan, version: 0 }),
  ).toBe(true)
})
