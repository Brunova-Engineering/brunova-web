import { z } from "zod"
import { portalSessionExpiredEvent } from "@/lib/portal-session-expiry"

const version = z.literal("1")
export const sessionSchema = z.object({
  authenticated: z.literal(true),
  actor: z.object({ email: z.string(), capabilities: z.array(z.string()) }),
  csrfToken: z.string(),
  expiresAt: z.string(),
})
export type PortalSession = z.infer<typeof sessionSchema>
const cycleSchema = z.object({
  schemaVersion: version,
  cycleId: z.string(),
  status: z.string(),
  policy: z.object({ id: z.string(), version: z.string() }),
  outcomeCounts: z.record(z.string(), z.number()),
  stageCounts: z.record(z.string(), z.number()),
})
const accountSchema = z.object({
  schemaVersion: version,
  accountId: z.string(),
  cycleId: z.string(),
  canonicalIdentity: z.object({ domain: z.string(), displayName: z.string() }),
  researchOutcome: z.string().nullable(),
  stage: z.string(),
  latestMaterialActivityAt: z.string().nullable(),
})
const assertionSchema = z.object({
  id: z.string(),
  epistemic_status: z.string(),
  statement: z.string(),
  confidence: z.string(),
  falsifier: z.string().nullable().optional(),
  context: z
    .object({
      dimension: z.string().optional(),
      signalClass: z.string().optional(),
      painFamily: z.string().optional(),
      interventionHorizon: z.string().optional(),
      revalidateAfter: z.string().optional(),
    })
    .optional(),
  known_unknowns: z.array(z.string()).optional(),
})
const detailSchema = accountSchema.extend({
  researchDecision: z
    .object({ buyer_role_hypothesis: z.string().nullable().optional() })
    .nullable()
    .optional(),
  sourceObservations: z.array(
    z.object({
      id: z.string(),
      canonical_uri: z.string(),
      observed_at: z.string().nullable(),
    }),
  ),
  assertions: z.array(assertionSchema),
  knownUnknowns: z.array(z.string()),
  rationale: z
    .object({ summary: z.string().optional() })
    .passthrough()
    .nullable(),
  materialEvents: z.array(
    z.object({ event_type: z.string(), occurred_at: z.string() }).passthrough(),
  ),
})
const prioritySchema = z.object({
  tier: z.enum(["HIGH", "MEDIUM", "LOW"]),
  evidenceConfidence: z.string(),
  hypothesisConfidence: z.string(),
  recommendation: z.string(),
  whyNow: z.array(
    z.object({
      assertionId: z.string(),
      observedContext: z.string(),
      validAsOf: z.string().nullable(),
    }),
  ),
  hardStops: z.array(z.string()),
  limitingFactors: z.array(z.string()),
  supportingAssertionIds: z.array(z.string()),
  knownUnknowns: z.array(z.string()),
  materialUnknowns: z.array(z.string()),
  policyId: z.string(),
  policyVersion: z.string(),
  hypothesisRefs: z.array(
    z.object({ assertionId: z.string(), falsifier: z.string() }),
  ),
})
export const dispositionSchema = z.enum(["CONTINUE", "HOLD", "REJECT"])
const attentionSchema = z.object({
  schemaVersion: version,
  attention_id: z.string(),
  account_id: z.string(),
  cycle_id: z.string(),
  displayName: z.string(),
  domain: z.string(),
  status: z.string(),
  version: z.number().int(),
  stale: z.boolean(),
  eligible: z.boolean(),
  reconsideration_required: z.boolean(),
  next_stage_ready: z.boolean(),
  result: prioritySchema,
  allowedDispositions: z.array(dispositionSchema),
  human: z
    .object({
      decision: dispositionSchema,
      reason: z.string(),
      notes: z.string(),
      decidedAt: z.string(),
    })
    .passthrough()
    .nullable(),
})
const countsSchema = z.object({
  schemaVersion: version,
  configured: z.boolean(),
  counts: z
    .object({
      capacity: z.number(),
      prioritized_count: z.number(),
      active_count: z.number(),
      overflow_count: z.number(),
      eligible_unresolved_count: z.number(),
      candidate_count: z.number(),
    })
    .nullable(),
  tiers: z.object({ high: z.number(), medium: z.number(), low: z.number() }),
})
const healthSchema = z.object({
  schemaVersion: version,
  databaseReady: z.boolean(),
  realAcquisitionDataAllowed: z.boolean(),
  externalEffectsMode: z.string(),
  pendingWorkCount: z.number(),
  oldestPendingAt: z.string().nullable(),
})
const workSchema = z.object({
  schemaVersion: version,
  workItemId: z.string(),
  workType: z.string(),
  state: z.string(),
  attemptCount: z.number(),
  maxAttempts: z.number(),
  availableAt: z.string(),
  correlationId: z.string().nullable(),
})
const page = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), nextCursor: z.string().nullable() })
export type Cycle = z.infer<typeof cycleSchema>
export type Account = z.infer<typeof accountSchema>
export type AccountDetail = z.infer<typeof detailSchema>
export type Attention = z.infer<typeof attentionSchema>
export type Counts = z.infer<typeof countsSchema>
export type Health = z.infer<typeof healthSchema>
export type Work = z.infer<typeof workSchema>
export type Disposition = z.infer<typeof dispositionSchema>
const crmSchema = z.object({
  intent_id: z.string(),
  status: z.string(),
  version: z.number().int(),
  reason: z.string().nullable(),
  company_id: z.string().nullable(),
  contact_id: z.string().nullable(),
  company_name: z.string(),
  contact_name: z.string(),
  association_observed: z.boolean(),
  authority: z.string(),
  handoffs: z.array(
    z.object({
      handoffId: z.string(),
      reason: z.string(),
      status: z.string(),
      accepted: z.boolean(),
    }),
  ),
})
export type CrmBoundary = z.infer<typeof crmSchema>
export type DispositionInput = {
  schemaVersion: "1"
  commandId: string
  attentionId: string
  expectedVersion: number
  disposition: Disposition
  reason: string
  notes: string
}
export class AcquisitionError extends Error {
  constructor(public status: number) {
    super(`ACQUISITION_HTTP_${status}`)
  }
}
async function request<T>(
  path: string,
  schema: z.ZodType<T>,
  init?: RequestInit,
): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api/acquisition/v1${path}`, {
      ...init,
      credentials: "same-origin",
      cache: "no-store",
      signal: init?.signal ?? AbortSignal.timeout(30_000),
    })
  } catch {
    throw new AcquisitionError(503)
  }
  if (response.status === 401 && typeof window !== "undefined")
    window.dispatchEvent(new Event(portalSessionExpiredEvent))
  if (!response.ok) throw new AcquisitionError(response.status)
  const parsed = schema.safeParse(await response.json())
  if (!parsed.success) throw new AcquisitionError(502)
  return parsed.data
}
const id = encodeURIComponent
const cyclePolicySchema = z.object({
  schemaVersion: version,
  implementationReadiness: z.string(),
  readyForRehearsal: z.boolean(),
  executable: z.literal(false),
  policyHash: z.string(),
  policy: z.object({
    policyId: z.string(),
    policyVersion: z.string(),
    configurationState: z.string(),
    productionExecution: z.literal("DISABLED"),
    geography: z.array(z.string()),
    limits: z.object({
      researchUniverse: z.number(),
      outboundApproved: z.number(),
      waveSize: z.number(),
      waveCount: z.number(),
    }),
  }),
})
const cycleReviewSchema = z.object({
  cycleId: z.string(),
  discovery: z
    .object({
      maximum: z.number(),
      admitted: z.number(),
      stoppedReason: z.string().nullable(),
    })
    .optional(),
  control: z
    .object({
      version: z.number(),
      state: z.string(),
      technical_halt: z.string().nullable(),
      discovery_stop_reason: z.string().nullable(),
    })
    .nullable(),
  pool: z.record(z.string(), z.number()),
  markets: z.array(
    z.object({
      country: z.string().nullable(),
      discovered: z.number(),
      qualified: z.number(),
    }),
  ),
  waves: z.array(
    z.object({
      id: z.string(),
      number: z.number(),
      state: z.string(),
      composition_hash: z.string(),
      composition: z.array(z.object({ accountId: z.string() }).passthrough()),
      members: z
        .array(
          z.object({
            accountId: z.string(),
            company: z.string(),
            domain: z.string(),
            buyer: z.string().nullable(),
            channel: z.string(),
            poolState: z.string().nullable(),
            readinessReason: z.string().nullable(),
            tier: z.string().nullable(),
            reason: z.string().nullable(),
            knownUnknowns: z.array(z.string()).nullable(),
          }),
        )
        .optional(),
    }),
  ),
  attempts: z.number(),
  newProspects: z.number(),
  attemptsToday: z.number(),
  delivery: z.record(z.string(), z.number()).optional(),
  funnel: z
    .object({ handoffs: z.number(), acceptedHandoffs: z.number() })
    .optional(),
  responses: z.record(z.string(), z.number()),
  quality: z.record(z.string(), z.number()),
  zeroResponseMeansFailure: z.literal(false),
  automaticIcpMutation: z.literal(false),
  productionExecution: z.literal("DISABLED"),
})
export type CyclePolicyDefinition = z.infer<typeof cyclePolicySchema>
export type CycleReview = z.infer<typeof cycleReviewSchema>
const countOrUnknown = z.union([z.number(), z.string().transform(Number), z.null()])
const rateOrUnknown = z.union([z.number(), z.string().transform(Number), z.null()])
const commercialFunnelSchema = z.object({
  cycle_id: z.string(), contacted_unique_prospects: countOrUnknown,
  contacted_status: z.enum(["OBSERVED", "UNKNOWN"]), conversations: countOrUnknown,
  conversations_status: z.enum(["OBSERVED", "UNKNOWN", "UNKNOWN_INBOUND_COVERAGE"]), replies_observed: countOrUnknown,
  replies_evidence: z.enum(["ENGINE_REPLY_LEDGER_OBSERVED", "UNKNOWN", "UNKNOWN_INBOUND_COVERAGE"]), interpreted_replies: countOrUnknown,
  positive_responses: countOrUnknown, positive_responses_status: z.enum(["OBSERVED", "UNKNOWN", "UNKNOWN_INBOUND_COVERAGE"]),
  conversation_conversion: rateOrUnknown, conversation_conversion_status: z.enum(["OBSERVED", "UNKNOWN", "UNKNOWN_INBOUND_COVERAGE"]),
  positive_conversion: rateOrUnknown, positive_conversion_status: z.enum(["OBSERVED", "UNKNOWN", "UNKNOWN_INBOUND_COVERAGE"]),
  provider_accepted_send_events: countOrUnknown,
  delivery_evidence: z.enum(["PROVIDER_ACCEPTED_NOT_INBOX_DELIVERY", "UNKNOWN"]),
  actionable_bottleneck: z.enum(["OUTREACH_NOT_OBSERVED", "NO_ATTRIBUTED_CONVERSATIONS", "REPLY_INTERPRETATION_INCOMPLETE", "NO_POSITIVE_RESPONSES_OBSERVED", "ADVANCE_POSITIVE_CONVERSATIONS", "INBOUND_COVERAGE_UNKNOWN", "UNKNOWN"]),
  funnel_scope: z.literal("ENGINE_OUTBOUND_ONLY"),
  inbound_coverage_status: z.enum(["COMPLETE", "UNKNOWN_INBOUND_COVERAGE", "UNKNOWN"]).optional(),
  email_channel_approved: z.boolean().optional(), email_grant_current: z.boolean().optional(),
  new_email_companies: countOrUnknown.optional(),
  new_email_drafts: countOrUnknown.optional(),
  qualified_companies: countOrUnknown.optional(),
  channels: z.array(z.object({
    channel: z.string(),
    companies: countOrUnknown,
    recorded_conversations: countOrUnknown,
    interested_companies: countOrUnknown,
  })).optional(),
})
export type CommercialFunnel = z.infer<typeof commercialFunnelSchema>
const poolItemSchema = z.object({
  account_id: z.string(),
  display_name: z.string(),
  canonical_domain: z.string().optional(),
  country: z.string().nullable().optional(),
  pool_state: z.string(),
  readiness_reason: z.string(),
  rationale: z.record(z.string(), z.unknown()).nullable(),
  known_unknowns: z.array(z.string()).nullable(),
  research_version: z.number().nullable(),
  buyer_role_hypothesis: z.string().nullable().optional(),
  intervention_hypothesis: z.string().nullable().optional(),
  buyer_name: z.string().nullable().optional(),
  channel: z.string().optional(),
  binding: z
    .object({ personId: z.string().nullable().optional() })
    .passthrough()
    .optional(),
})
export type CyclePoolItem = z.infer<typeof poolItemSchema>
export const acquisitionApi = {
  unplacedCompanies: (cycle: string) => request(
    `/exploration/unplaced-companies?cycleId=${id(cycle)}`,
    z.object({truncated:z.boolean(),leads:z.array(z.object({
      id:z.string(),cycleId:z.string(),market:z.enum(["MX","US"]),name:z.string(),
      sourceUrl:z.string().nullable(),sourceNote:z.string(),
      suggestedChain:z.string().nullable(),suggestedLink:z.string().nullable(),
      placementSourceUrl:z.string().nullable(),placementReason:z.string().nullable(),
      placementStatus:z.enum(["UNPLACED","PROPOSED"]),version:z.number(),
      recordedAt:z.string(),updatedAt:z.string(),
    }))}),
  ),
  nextWindowPlan: (cycleId: string) => request(`/routine/next-window-plan?cycleId=${id(cycleId)}`, z.object({
    plan: z.object({
      command_id: z.string(), cycle_id: z.string(), version: z.number(),
      plan: z.object({order: z.array(z.string()), settings: z.record(z.string(), z.record(z.string(), z.string()))}),
      actor_type: z.string(), actor_id: z.string(), recorded_at: z.string(),
    }).nullable(),
  })),
  publishNextWindowPlan: (commandId: string, body: {cycleId:string;expectedVersion:number;
    plan:{order:string[];settings:Record<string,Record<string,string>>}}, csrf:string) =>
    request('/routine/next-window-plan', z.object({
      status:z.enum(['published','already_published']),commandId:z.string(),version:z.number(),externalEffect:z.literal(false),
    }), {method:'POST',headers:{'content-type':'application/json','x-csrf-token':csrf},
      body:JSON.stringify({commandId,request:body})}),
  routineSupervision: (sessionId: string) =>
    request(`/routine/supervision?sessionId=${id(sessionId)}`, z.object({
      direction: z.object({
        command_id: z.string(), session_id: z.string(), cycle_id: z.string(), version: z.number(),
        focus_company_id: z.string().nullable(),
        priority_block: z.enum(["AUTO", "DISCOVERY", "ENRICHMENT", "FIT", "FILTERING", "ATTENTION"]),
        max_unit_minutes: z.number(), display_order: z.array(z.string()), reason: z.string(),
        actor_type: z.string(), recorded_at: z.string(), applied_at: z.string().nullable(),
      }).nullable(),
    })),
  setRoutineSupervision: (commandId: string, body: {
    sessionId: string; cycleId: string; expectedVersion: number; focusCompanyId?: string;
    priorityBlock: "AUTO" | "DISCOVERY" | "ENRICHMENT" | "FIT" | "FILTERING" | "ATTENTION";
    maxUnitMinutes: number; displayOrder: string[]; reason: string;
  }, csrf: string) => request("/routine/supervision", z.object({
    status: z.string(), commandId: z.string(), version: z.number(), externalEffect: z.literal(false),
  }), {method: "POST", headers: {"content-type": "application/json", "x-csrf-token": csrf},
    body: JSON.stringify({commandId, request: body})}),
  requestManualRoutineStart: (commandId: string, csrf: string) => request("/routine/manual-start", z.object({
    status: z.enum(["QUEUED", "ALREADY_QUEUED"]), signalId: z.string(), commandId: z.string(),
  }), {method: "POST", headers: {"content-type": "application/json", "x-csrf-token": csrf},
    body: JSON.stringify({commandId})}),
  manualRoutineStartStatus: () => request("/routine/manual-start/status", z.object({
    status: z.enum(["PENDING", "CLAIMED", "NONE"]), signalId: z.string().optional(),
    requestedAt: z.string().optional(), expiresAt: z.string().optional(),
  })),
  cancelRoutine: (body: {sessionId: string; expectedVersion: number; reason: string}, csrf: string) =>
    request("/routine/cancel", z.object({
      status: z.enum(["cancel_requested", "already_requested"]),
      sessionId: z.string(), externalEffect: z.literal(false),
    }), {method: "POST", headers: {"content-type": "application/json", "x-csrf-token": csrf},
      body: JSON.stringify(body)}),
  candidateContactPreparations: (cycle: string) => request(
    `/exploration/contact-preparations?cycleId=${id(cycle)}`,
    z.object({truncated: z.boolean(), preparations: z.array(z.object({
      companyId: z.string(), linkId: z.string(), preparationId: z.string(),
      methodId: z.string(), stageVersion: z.coerce.number(),
      channelType: z.enum(["EMAIL", "FACEBOOK", "INSTAGRAM", "WHATSAPP", "LINKEDIN"]),
      recipientLabel: z.string(), subject: z.string().nullable(),
      messageText: z.string(), rationale: z.string(), evidenceRefs: z.array(z.string()),
      recordedAt: z.string(), sendAuthorized: z.literal(false),
    }))}),
  ),
  candidateContactCadencePolicy: (cycle: string) => request(
    `/exploration/contact-cadence-policy?cycleId=${id(cycle)}`,
    z.object({cycleId:z.string(),version:z.string(),
      coverageStart:z.string().nullable(),coverageEnd:z.string().nullable(),
      closedDates:z.array(z.string()),
      secondAfterFirstBusinessDays:z.number().int(),
      thirdAfterSecondBusinessDays:z.number().int(),
      closeAfterThirdBusinessDays:z.number().int(),
      policyReason:z.string().nullable(),recordedAt:z.string().nullable()}),
  ),
  candidateContactCadence: (cycle: string) => request(
    `/exploration/contact-cadence?cycleId=${id(cycle)}`,
    z.object({truncated:z.boolean(),candidates:z.array(z.object({
      companyId:z.string(),stage:z.enum(["SELECTED","CONTACTED"]),stageVersion:z.number().int(),
      contactedAt:z.string().nullable(),cadence:z.object({
        action:z.string(),reviewNeed:z.string().optional(),
        earliestLocalDate:z.string().nullable().optional(),attemptCount:z.number().int().optional(),
        nextAttemptNumber:z.number().int().nullable().optional(),sendAuthorized:z.literal(false),
      }),
    }))}),
  ),
  publishCandidateContactCadence: (commandId:string, body:{
    cycleId:string;version:string;coverageStart:string;coverageEnd:string;
    closedDates:string[];secondAfterFirstBusinessDays:number;
    thirdAfterSecondBusinessDays:number;closeAfterThirdBusinessDays:number;
    policyReason:string;
  },csrf:string) => request('/exploration/contact-cadence',
    z.object({status:z.enum(['recorded','already_recorded']),calendarId:z.string(),
      version:z.string().optional(),externalEffect:z.literal(false)}),
    {method:'POST',headers:{'content-type':'application/json','x-csrf-token':csrf},
      body:JSON.stringify({commandId,request:body})}),
  candidateContactChannelPolicy: (cycle:string) => request(
    `/exploration/contact-channel-policy?cycleId=${id(cycle)}`,
    z.object({cycleId:z.string(),baseline:z.object({
      mandateId:z.string(),policyHash:z.string(),allowedChannels:z.array(z.string()),
      current:z.boolean(),
    }).nullable(),revisions:z.array(z.object({
      revisionId:z.string(),allowedChannels:z.array(z.string()),
      basePolicyHash:z.string(),policyHash:z.string(),approvalReference:z.string(),
      approvedBy:z.string(),effectiveAt:z.string(),expiresAt:z.string(),
      recordedAt:z.string(),revokedAt:z.string().nullable(),current:z.boolean(),
    }))}),
  ),
  publishCandidateContactChannelPolicy: (commandId:string,body:{
    cycleId:string;expectedMandateId:string;expectedPolicyHash:string;
    allowedChannels:string[];reason:string;expiresAt:string;
  },csrf:string) => request('/exploration/contact-channel-policy',
    z.object({status:z.enum(['recorded','already_recorded']),revisionId:z.string(),
      policyHash:z.string(),allowedChannels:z.array(z.string()).optional(),
      externalEffect:z.literal(false)}),
    {method:'POST',headers:{'content-type':'application/json','x-csrf-token':csrf},
      body:JSON.stringify({commandId,request:body})}),
  revokeCandidateContactChannelPolicy: (revisionId:string,reason:string,csrf:string) =>
    request('/exploration/contact-channel-policy/revoke',
      z.object({status:z.enum(['revoked','already_revoked']),revisionId:z.string(),
        externalEffect:z.literal(false)}),
      {method:'POST',headers:{'content-type':'application/json','x-csrf-token':csrf},
        body:JSON.stringify({revisionId,reason})}),
  emailWaves: (cycle:string) => request(
    `/exploration/email-waves?cycleId=${id(cycle)}`, z.object({policy:z.object({
      id:z.string(),current:z.boolean(),expiresAt:z.string(),revokedAt:z.string().nullable(),
      used:z.number().int().nonnegative(),remaining:z.number().int().nonnegative(),state:z.string(),nextEligibleAt:z.string().nullable(),
    }).nullable()})),
  enableEmailWaves: (body:{commandId:string;cycleId:string;expectedMandateId:string;expectedPolicyHash:string;
    reason:string;expiresAt:string}, csrf:string) => request('/exploration/email-waves',z.object({status:z.string()}),
    {method:'POST',headers:{'content-type':'application/json','x-csrf-token':csrf},body:JSON.stringify(body)}),
  stopEmailWaves: (policyId:string,reason:string,csrf:string) => request('/exploration/email-waves/revoke',
    z.object({status:z.string()}),{method:'POST',headers:{'content-type':'application/json','x-csrf-token':csrf},
      body:JSON.stringify({policyId,reason})}),
  candidateContactEffectGrants: (cycle:string) => request(
    `/exploration/contact-effect-grants?cycleId=${id(cycle)}`,
    z.object({cycleId:z.string(),grants:z.array(z.object({
      grantId:z.string(),effectKind:z.string(),providerAccountId:z.string(),
      senderUrl:z.string().nullable(),
      policyHash:z.string(),approvalReference:z.string(),approvedBy:z.string(),
      effectiveAt:z.string(),expiresAt:z.string(),recordedAt:z.string(),
      revokedAt:z.string().nullable(),current:z.boolean(),
    }))}),
  ),
  publishCandidateContactEffectGrant: (commandId:string,body:{
    cycleId:string;expectedMandateId:string;expectedPolicyHash:string;
    effectKind:string;providerAccountId:string;reason:string;expiresAt:string;
    chromeProfile?:"Brunova";senderUrl?:string;
  },csrf:string) => request('/exploration/contact-effect-grants',
    z.object({status:z.enum(['recorded','already_recorded']),grantId:z.string(),
      policyHash:z.string(),effectKind:z.string().optional(),
      providerAccountId:z.string().optional(),externalEffect:z.literal(false)}),
    {method:'POST',headers:{'content-type':'application/json','x-csrf-token':csrf},
      body:JSON.stringify({commandId,request:body})}),
  revokeCandidateContactEffectGrant: (grantId:string,reason:string,csrf:string) =>
    request('/exploration/contact-effect-grants/revoke',
      z.object({status:z.enum(['revoked','already_revoked']),grantId:z.string(),
        externalEffect:z.literal(false)}),
      {method:'POST',headers:{'content-type':'application/json','x-csrf-token':csrf},
        body:JSON.stringify({grantId,reason})}),
  candidateContactAttempts: (cycle: string) => request(
    `/exploration/contact-attempts?cycleId=${id(cycle)}`,
    z.object({truncated:z.boolean(),attempts:z.array(z.object({
      companyId:z.string(),linkId:z.string(),methodId:z.string(),stageVersion:z.coerce.number(),
      preparationId:z.string(),intentId:z.string(),
      channelType:z.enum(["EMAIL","FACEBOOK","INSTAGRAM","WHATSAPP","LINKEDIN"]),
      authorizedAt:z.string(),expiresAt:z.string(),
      outcome:z.enum(["DISPATCH_STARTED","SEND_CONFIRMED","FAILED_BEFORE_MUTATION",
        "OUTCOME_UNKNOWN","RECONCILED_CONFIRMED","RECONCILIATION_REQUIRED"]).nullable(),
      providerReceiptId:z.string().nullable(),outcomeAt:z.string().nullable(),
    }))}),
  ),
  candidateContactReplies: (cycle: string) => request(
    `/exploration/contact-replies?cycleId=${id(cycle)}`,
    z.object({truncated:z.boolean(),replies:z.array(z.object({
      companyId:z.string(),linkId:z.string(),methodId:z.string(),stageVersion:z.coerce.number(),
      preparationId:z.string(),intentId:z.string(),replyId:z.string(),
      channelType:z.enum(["EMAIL","FACEBOOK","INSTAGRAM","WHATSAPP","LINKEDIN"]),
      providerMessageId:z.string(),originalText:z.string(),receivedAt:z.string(),recordedAt:z.string(),
      classification:z.enum(["POSITIVE","NEGATIVE","OPT_OUT","BAD_TIMING","QUESTION","UNCERTAIN"]).nullable(),
      interestSummary:z.string().nullable(),rationale:z.string().nullable(),interpretedAt:z.string().nullable(),
      attentionAction:z.enum(["CONFIRM_CLOSE","RETURN_TO_CONTACT"]).nullable().optional(),
      attentionDecidedAt:z.string().nullable().optional(),
    }))}),
  ),
  candidateContactCrmOutcomes: (cycle: string) => request(
    `/exploration/contact-crm-outcomes?cycleId=${id(cycle)}`,
    z.object({truncated:z.boolean(),outcomes:z.array(z.object({
      companyId:z.string(),replyId:z.string(),intentId:z.string(),
      decisionKind:z.enum(["QUALIFY","UPDATE"]),requestedLeadStatus:z.string(),
      requestedLifecycleStage:z.string(),
      outcome:z.enum(["DISPATCH_STARTED","CONFIRMED","OUTCOME_UNKNOWN"]).nullable(),
      providerCompanyId:z.string().nullable(),outcomeAt:z.string().nullable(),
    }))}),
  ),
  candidateContactReply: (cycle: string, company: string, reply: string) => request(
    `/exploration/contact-reply?cycleId=${id(cycle)}&companyId=${id(company)}&replyId=${id(reply)}`,
    z.object({
      replyId:z.string(),companyId:z.string(),
      channelType:z.enum(["EMAIL","FACEBOOK","INSTAGRAM","WHATSAPP","LINKEDIN"]),
      providerMessageId:z.string(),originalText:z.string(),receivedAt:z.string(),
      classification:z.enum(["POSITIVE","NEGATIVE","OPT_OUT","BAD_TIMING","QUESTION","UNCERTAIN"]).nullable(),
      interestSummary:z.string().nullable(),rationale:z.string().nullable(),interpretedAt:z.string().nullable(),
      attentionAction:z.enum(["CONFIRM_CLOSE","RETURN_TO_CONTACT"]).nullable().optional(),
      attentionDecidedAt:z.string().nullable().optional(),
    }),
  ),
  explorationMap: (cycle: string) =>
    request(
      `/exploration/map?cycleId=${id(cycle)}`,
      z.object({
        cycleId: z.string(),
        headers: z.array(
          z.object({
            cycle_id: z.string(),
            market: z.enum(["MX", "US"]),
            version: z.number(),
            active_node_id: z.string().nullable(),
            updated_at: z.string(),
            focus_chain_id: z.string().nullable(),
          }),
        ),
        nodes: z.array(
          z.object({
            id: z.string(),
            cycle_id: z.string(),
            market: z.enum(["MX", "US"]),
            kind: z.string(),
            label: z.string(),
            concept_id: z.string().nullable().optional(),
            concept_label: z.string().nullable().optional(),
            concept_status: z.string().nullable().optional(),
            state: z.string(),
            attributes: z.record(
              z.string(),
              z.union([z.string(), z.array(z.string())]),
            ),
            parents: z.array(
              z.object({ parentId: z.string(), relation: z.string() }),
            ),
            claims: z.array(
              z
                .object({
                  statement: z.string(),
                  // The Engine map stores claims as JSON with camelCase keys.
                  // Older projections used source_url, so accept both at the
                  // boundary and keep one shape for the view.
                  source_url: z.string().nullable().optional(),
                  sourceUrl: z.string().nullable().optional(),
                  excerpt: z.string().nullable(),
                  searchQuery: z.string().nullable(),
                  status: z.enum(["OBSERVED", "INFERRED", "UNVERIFIED"]),
                  observedAt: z.string(),
                })
                .transform(({ sourceUrl, ...claim }) => ({
                  ...claim,
                  source_url: claim.source_url ?? sourceUrl ?? null,
                })),
            ),
            created_at: z.string(),
            updated_at: z.string(),
          }),
        ),
        companyProfiles: z
          .array(
            z.object({
              companyId: z.string(),
              cycleId: z.string(),
              displayName: z.string(),
              identityStatus: z.string(),
              aliases: z.array(z.string()),
              leadNodeIds: z.array(z.string()),
              fields: z.array(
                z.object({
                  key: z.string(),
                  dimension: z.string(),
                  value: z.string().nullable(),
                  status: z.enum(["KNOWN", "HYPOTHESIS", "PENDING"]),
                  sourceUrl: z.string().nullable(),
                  observedAt: z.string().nullable(),
                  nextQuestion: z.string().nullable(),
                  conflict: z.boolean().optional(),
                  conflictValues: z
                    .array(
                      z.object({
                        companyId: z.string(),
                        value: z.string().nullable(),
                        status: z.enum(["KNOWN", "HYPOTHESIS", "PENDING"]),
                        sourceUrl: z.string().nullable(),
                        observedAt: z.string().nullable(),
                      }),
                    )
                    .optional(),
                }),
              ),
              tags: z.array(z.string()),
              contactScreenRequired: z.boolean().optional(),
              contactMethods: z
                .array(
                  z.object({
                    methodId: z.string(),
                    channelType: z.string(),
                    channelValue: z.string(),
                    contactName: z.string().nullable().optional(),
                    sourceUrl: z.string(),
                    attribution: z.string(),
                    stageVersion: z.coerce.number(),
                    recordedAt: z.string(),
                  }),
                )
                .optional(),
              whatsappChecks: z
                .array(
                  z.object({
                    checkId: z.string(),
                    normalizedNumber: z.string(),
                    sourceUrl: z.string(),
                    outcome: z.enum(["EXISTS", "NOT_FOUND", "UNAVAILABLE"]),
                    stageVersion: z.coerce.number(),
                    checkedAt: z.string(),
                  }),
                )
                .optional(),
              links: z.array(
                z.object({
                  linkId: z.string(),
                  market: z.enum(["MX", "US"]),
                  function: z.string().nullable(),
                  functions: z.array(z.string()).optional(),
                  roleConflict: z.boolean().optional(),
                  evidenceStatus: z.enum([
                    "OBSERVED",
                    "INFERRED",
                    "UNVERIFIED",
                  ]),
                  sourceUrl: z.string().nullable().optional(),
                  observedAt: z.string().nullable().optional(),
                  contexts: z
                    .array(
                      z.object({
                        leadNodeId: z.string().optional(),
                        function: z.string().optional(),
                        statement: z.string(),
                        sourceUrl: z.string().nullable(),
                        observedAt: z.string().nullable(),
                        status: z.enum(["OBSERVED", "INFERRED", "UNVERIFIED"]),
                      }),
                    )
                    .optional(),
                }),
              ),
              disposition: z
                .array(
                  z.object({
                    scope: z.enum(["GLOBAL", "CHAIN", "LINK"]),
                    branchId: z.string().nullable(),
                    status: z.enum(["DISCARDED"]),
                    reason: z.string(),
                    actorId: z.string(),
                    updatedAt: z.string(),
                  }),
                )
                .optional(),
              fitReviews: z
                .array(
                  z.object({
                    linkId: z.string(),
                    reviewId: z.string(),
                    stageVersion: z.coerce.number(),
                    decision: z.enum(["ADVANCE", "MORE_RESEARCH", "NO_FIT"]),
                    process: z.string(),
                    brunovaCapability: z.string(),
                    proposedOffer: z.string(),
                    fitHypothesis: z.string(),
                    commercialQuestion: z.string(),
                    uncertainty: z.string(),
                    counterevidence: z.string(),
                    companySourceUrl: z.string(),
                    brunovaSourceUrl: z.string(),
                    reason: z.string(),
                    recordedAt: z.string(),
                  }),
                )
                .optional(),
              filteringDecisions: z
                .array(
                  z.object({
                    linkId: z.string(),
                    decisionId: z.string(),
                    stageVersion: z.coerce.number(),
                    decision: z.enum(["SELECT", "CONTINUE", "CLOSE"]),
                    reason: z.string(),
                    sourceUrl: z.string(),
                    question: z.string().nullable(),
                    reviewAt: z.string().nullable(),
                    scope: z.string().nullable(),
                    branchId: z.string().nullable(),
                    actorType: z.string(),
                    recordedAt: z.string(),
                  }),
                )
                .optional(),
              attention: z
                .object({
                  status: z.enum(["OPEN", "RESOLVED"]),
                  primaryReasonCode: z.string().nullable(),
                  reasons: z.array(
                    z.object({
                      code: z.string(),
                      summary: z.string(),
                      linkId: z.string().nullable().optional(),
                      evidenceRefs: z.array(z.string()).optional(),
                      checkedChannels: z.array(z.string()).optional(),
                      relatedRecordRef: z.string().nullable().optional(),
                      openedAt: z.string().nullable().optional(),
                      replyId: z.string().optional(),
                      lastIntentId: z.string().optional(),
                    }),
                  ),
                  actions: z.array(
                    z.object({
                      code: z.string(),
                      label: z.string(),
                      actor: z.enum(["MANAGEMENT", "PANKY"]),
                      resultHint: z.string(),
                      enabled: z.boolean().optional(),
                      supportingActionId: z.string().nullable().optional(),
                    }),
                  ),
                  researchRequests: z
                    .array(
                      z.object({
                        linkId: z.string(),
                        reasonCode: z.string(),
                        question: z.string(),
                        maxMinutes: z.coerce.number(),
                        status: z.string(),
                        requestedAt: z.string(),
                      }),
                    )
                    .optional(),
                  stageVersion: z.coerce.number(),
                })
                .nullable()
                .optional(),
              enrichment: z
                .object({
                  stage: z.enum([
                    "DISCOVERY",
                    "ENRICHMENT",
                    "BRUNOVA_FIT",
                    "FILTERING",
                    "SELECTED",
                    "CONTACTED",
                    "CLOSED",
                  ]),
                  version: z.coerce.number(),
                  discoveredAt: z.string().nullable(),
                  lastTouchedAt: z.string().nullable(),
                  contactedAt: z.string().nullable(),
                  closedAt: z.string().nullable(),
                  closureReason: z.string().nullable(),
                  closedBy: z.string().nullable().optional(),
                  stageHistory: z.array(z.unknown()),
                  minimumsByLink: z
                    .record(
                      z.string(),
                      z.object({
                        identity: z.boolean(),
                        operation: z.boolean(),
                        functionInLink: z.boolean(),
                        operatingMarket: z.boolean(),
                        scaleSignal: z.boolean(),
                        accessRoute: z.boolean(),
                      }),
                    )
                    .optional(),
                  attempts: z.array(
                    z
                      .object({
                        attemptId: z.string(),
                        linkId: z.string(),
                        fieldKey: z.string(),
                        dimension: z.string(),
                        question: z.string().optional(),
                        disposition: z.string(),
                        exhausted: z.boolean(),
                        recordedAt: z.string(),
                        aiReceipt: z.unknown().nullable().optional(),
                        sourceReceipts: z.array(
                          z
                            .object({
                              uri: z.string().optional(),
                              outcome: z.string(),
                              receiptHash: z.string().nullable().optional(),
                              excerpt: z.string().optional(),
                            })
                            .passthrough(),
                        ),
                      })
                      .passthrough(),
                  ),
                })
                .nullable()
                .optional(),
            }),
          )
          .optional(),
        directives: z.array(
          z
            .object({
              id: z.string(),
              cycle_id: z.string(),
              market: z.string(),
              node_id: z.string().nullable(),
              target_kind: z.string(),
              instruction: z.string(),
              status: z.string(),
              executed_session_id: z.string().nullable(),
              result_count: z.number(),
              last_error_code: z.string().nullable(),
              created_at: z.string(),
              completed_at: z.string().nullable(),
            })
            .passthrough(),
        ),
        chainProgress: z.array(
          z.object({
            cycle_id: z.string(),
            market: z.enum(["MX", "US"]),
            chain_id: z.string(),
            chain_label: z.string(),
            link_count: z.coerce.number(),
            company_lead_count: z.coerce.number(),
            anchor_hint_count: z.coerce.number(),
            prospect_hint_count: z.coerce.number(),
            focused: z.boolean(),
            delivery_status: z.enum([
              "IN_PROGRESS",
              "READY_FOR_REVIEW",
              "DELIVERED",
            ]),
          }),
        ),
        governance: z
          .array(
            z.object({
              node_id: z.string(),
              decision: z.string(),
              priority: z.number().nullable().optional(),
              reason: z.string().nullable(),
              actor_id: z.string().nullable(),
              updated_at: z.string(),
              history: z
                .array(
                  z.object({
                    operation: z.string(),
                    reason: z.string().nullable(),
                    actor_id: z.string().nullable(),
                    recorded_at: z.string(),
                  }),
                )
                .optional(),
            }),
          )
          .default([]),
        marketPresence: z
          .array(
            z.object({
              node_id: z.string(),
              market: z.enum(["MX", "US"]),
              status: z.string(),
              relation: z.string(),
              source_url: z.string().nullable().optional(),
            }),
          )
          .default([]),
        chainEquivalences: z
          .array(
            z.object({
              chain_id: z.string(),
              counterpart_id: z.string(),
              reason: z.string(),
            }),
          )
          .default([]),
        chainCoverage: z
          .array(
            z.object({
              chain_id: z.string(),
              market: z.enum(["MX", "US"]),
              status: z.enum(["ATTEMPTED", "EXHAUSTED"]),
              summary: z.string(),
              open_gaps: z.unknown(),
              directive_ids: z.unknown(),
              actor_id: z.string().nullable(),
              updated_at: z.string(),
            }),
          )
          .default([]),
      }),
    ),
  explorationHumanDecision: (
    commandId: string,
    body: {
      cycleId: string
      market: "MX" | "US"
      nodeId: string
      operation:
        "PRIORITIZE" | "PAUSE_BRANCH" | "DISCARD_BRANCH" | "REOPEN_BRANCH"
      reason: string
      expectedVersion: number
    },
    csrf: string,
  ) =>
    request(
      "/exploration/human-decisions",
      z.object({ status: z.string(), mapVersion: z.number() }),
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ commandId, request: body }),
      },
    ),
  explorationCompanyDisposition: (
    commandId: string,
    body: {
      cycleId: string
      operation: "DISCARD" | "REOPEN"
      companyId: string
      scope: "GLOBAL" | "CHAIN" | "LINK"
      branchId?: string
      reason: string
      expectedVersions: Partial<Record<"MX" | "US", number>>
    },
    csrf: string,
  ) =>
    request(
      "/exploration/company/disposition-commands",
      z
        .object({
          status: z.string(),
          companyId: z.string(),
          externalEffect: z.boolean(),
        })
        .passthrough(),
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ commandId, request: body }),
      },
    ),
  candidateContactMethod: (
    commandId: string,
    body: {
      cycleId: string
      companyId: string
      expectedStageVersion: number
      channelType: "EMAIL" | "FACEBOOK" | "INSTAGRAM" | "WHATSAPP" | "LINKEDIN"
      channelValue: string
      contactName?: string
      sourceUrl: string
      attribution: string
    },
    csrf: string,
  ) =>
    request(
      "/exploration/contact-methods",
      z
        .object({
          status: z.string(),
          methodId: z.string(),
          externalEffect: z.literal(false),
        })
        .passthrough(),
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ commandId, request: body }),
      },
    ),
  candidateContactAttentionDecision: (
    commandId: string,
    body: {
      cycleId: string
      companyId: string
      replyId: string
      expectedStageVersion: number
      action: "CONFIRM_CLOSE" | "RETURN_TO_CONTACT"
      reason: string
    },
    csrf: string,
  ) => request(
    "/exploration/contact-attention/decisions",
    z.object({ status: z.string(), decisionId: z.string(), companyId: z.string(),
      action: z.string(), externalEffect: z.literal(false) }).passthrough(),
    { method: "POST", headers: { "content-type": "application/json", "x-csrf-token": csrf },
      body: JSON.stringify({ commandId, request: body }) },
  ),
  candidateContactSilenceDecision: (
    commandId: string,
    body: {
      cycleId: string
      companyId: string
      lastIntentId: string
      expectedStageVersion: number
      action: "CONFIRM_CLOSE" | "KEEP_OPEN"
      reason: string
    },
    csrf: string,
  ) => request(
    "/exploration/contact-silence/decisions",
    z.object({ status: z.string(), decisionId: z.string(), companyId: z.string(),
      action: z.string(), externalEffect: z.literal(false) }).passthrough(),
    { method: "POST", headers: { "content-type": "application/json", "x-csrf-token": csrf },
      body: JSON.stringify({ commandId, request: body }) },
  ),
  candidateAttentionCommand: (
    commandId: string,
    body: {
      cycleId: string
      companyId: string
      linkId: string
      expectedStageVersion: number
      action: "OPEN" | "RESOLVE"
      reasonCode:
        | "NO_VERIFIED_CONTACT"
        | "IDENTITY_CONFLICT"
        | "PRIOR_RELATIONSHIP_CONFLICT"
        | "FIT_EVIDENCE_CONFLICT"
      summary: string
      evidenceRefs: string[]
      checkedChannels?: string[]
      resolution?: string
      resolutionAction?:
        | "REGISTER_CONTACT"
        | "CONFIRM_IDENTITY"
        | "KEEP_IDENTITIES_SEPARATE"
        | "LINK_PRIOR_RECORD"
        | "KEEP_SEPARATE"
        | "CORRECT_FIT_THESIS"
        | "CLOSE_NO_FIT"
      contactMethodId?: string
      relatedRecordRef?: string
      supportingActionId?: string
    },
    csrf: string,
  ) =>
    request(
      "/exploration/attention/commands",
      z
        .object({
          status: z.string(),
          eventId: z.string(),
          externalEffect: z.literal(false),
        })
        .passthrough(),
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ commandId, request: body }),
      },
    ),
  candidateAttentionResearchRequest: (
    commandId: string,
    body: {
      cycleId: string
      companyId: string
      linkId: string
      expectedStageVersion: number
      reasonCode:
        | "NO_VERIFIED_CONTACT"
        | "IDENTITY_CONFLICT"
        | "PRIOR_RELATIONSHIP_CONFLICT"
        | "FIT_EVIDENCE_CONFLICT"
      question: string
      maxMinutes: number
    },
    csrf: string,
  ) =>
    request(
      "/exploration/attention/research-requests",
      z
        .object({
          status: z.string(),
          requestId: z.string(),
          externalEffect: z.literal(false),
        })
        .passthrough(),
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ commandId, request: body }),
      },
    ),
  candidateFilteringDecision: (
    commandId: string,
    body: {
      cycleId: string
      companyId: string
      linkId: string
      expectedStageVersion: number
      decision: "CLOSE"
      reason: string
      sourceUrl: string
      scope: "LINK" | "COMPANY"
    },
    csrf: string,
  ) =>
    request(
      "/exploration/filtering/decisions",
      z
        .object({
          status: z.string(),
          decisionId: z.string(),
          externalEffect: z.literal(false),
        })
        .passthrough(),
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ commandId, request: body }),
      },
    ),
  buyerPackage: (cycle: string, account: string) =>
    request(
      `/cycles/${id(cycle)}/accounts/${id(account)}/buyer-dry-run`,
      z.object({
        schemaVersion: version,
        package: z
          .object({
            current: z.boolean(),
            messageability: z.string(),
            result: z.object({
              buyer: z.object({
                state: z.string(),
                selected: z
                  .object({
                    name: z.string(),
                    role: z.string(),
                    companyDomain: z.string(),
                    sourceUri: z.string(),
                    observedAt: z.string(),
                    confidence: z.string(),
                    supports: z.array(z.string()),
                  })
                  .nullable(),
              }),
              contact: z
                .object({
                  type: z.string(),
                  state: z.string(),
                  sourceUri: z.string(),
                })
                .nullable(),
            }),
          })
          .nullable(),
      }),
    ),
  cyclePool: (cycle: string, after?: string) =>
    request(
      `/cycles/${id(cycle)}/pool?limit=25${after ? `&after=${id(after)}` : ""}`,
      z.object({ schemaVersion: version, items: z.array(poolItemSchema) }),
    ),
  cyclePolicy: () => request("/cycle-policy", cyclePolicySchema),
  discovery: () =>
    request(
      "/discovery",
      z.object({
        schemaVersion: version,
        state: z.enum(["NO_ACTIVE_CYCLE", "WORK_PENDING", "WAITING"]),
        reviewBatches: z
          .array(
            z.object({
              id: z.string(),
              cycle_id: z.string(),
              state: z.string(),
              maximum_new: z.number(),
              new_candidates: z.coerce.number(),
              retained_baseline_count: z.number(),
              direction: z.string().nullable(),
              stop_reason: z.string().nullable(),
            }),
          )
          .optional(),
        batchCandidates: z
          .array(
            z.object({
              batch_id: z.string(),
              candidate_id: z.string(),
              name: z.string(),
              identity_state: z.string(),
              admission_state: z.string().nullable(),
              account_id: z.string().nullable(),
              market_context: z.string().nullable(),
              source: z.string(),
              found_because: z.string().nullable().optional(),
              investigation_summary: z.string().nullable().optional(),
              reviewed_next_action: z.string().nullable().optional(),
              screen_state: z.string().optional(),
              research_outcome: z.string().nullable().optional(),
              origin_mode: z.string().optional(),
            }),
          )
          .optional(),
        authenticatedResearch: z
          .array(
            z.object({
              id: z.string(),
              cycle_id: z.string(),
              uri: z.string(),
              profile: z.literal("Jorge"),
              surface: z.string(),
              status: z.string(),
              receipt: z.record(z.string(), z.unknown()).nullable(),
              created_at: z.string(),
              completed_at: z.string().nullable(),
            }),
          )
          .optional(),
        commercialCalibration: z
          .array(
            z
              .object({
                calibration_id: z.string(),
                cycle_id: z.string(),
                candidate_id: z.string(),
                name: z.string().nullable(),
                current_engine_state: z.string(),
                internal_need: z.literal("UNKNOWN"),
                strict_result: z.string(),
                conversation_worthiness: z.string(),
                reason: z.string(),
                material_falsifier: z.string(),
                outreach_learning_goal: z.string(),
                market: z.string(),
              })
              .passthrough(),
          )
          .optional(),
        conversationPreparations: z
          .array(
            z.object({
              id: z.string(),
              cycle_id: z.string(),
              candidate_id: z.string(),
              version: z.number(),
              evidence_snapshot: z.array(z.record(z.string(), z.unknown())),
              body: z
                .object({
                  signalKind: z.enum([
                    "RELATIONSHIP_CHANGE",
                    "REGIONAL_IMPLEMENTATION",
                    "OTHER",
                  ]),
                  hypothesis: z.string(),
                  unknowns: z.array(z.string()),
                  question: z.string(),
                  subject: z.string(),
                  message: z.string(),
                  positions: z.array(
                    z
                      .object({
                        role: z.string(),
                        actor: z.string().nullable().optional(),
                        epistemicStatus: z.string(),
                        reason: z.string(),
                        evidenceObservationId: z.string().nullable().optional(),
                      })
                      .passthrough(),
                  ),
                  chosenPosition: z.number(),
                  claims: z.array(
                    z.object({ text: z.string(), observationId: z.string() }),
                  ),
                  feedbackConsideration: z.string().nullable().optional(),
                })
                .passthrough(),
              body_hash: z.string(),
              created_at: z.string(),
              authority_state: z.literal("PREPARATION_ONLY"),
              effect_authorized: z.literal(false),
              feedback: z.array(
                z.object({
                  id: z.string(),
                  decision: z.string(),
                  target: z.string(),
                  comment: z.string().nullable(),
                  actorId: z.string(),
                  createdAt: z.string(),
                }),
              ),
            }),
          )
          .optional(),
        candidateMessageBindings: z
          .array(
            z.object({
              candidate_id: z.string(),
              cycle_id: z.string(),
              account_id: z.string(),
              proposal_id: z.string(),
              proposal_hash: z.string(),
              message_id: z.string(),
              message_version: z.number(),
              payload_hash: z.string(),
              message_text: z.string(),
              created_at: z.string(),
              proposal_current: z.boolean(),
              message_current: z.boolean(),
              mandate_current: z.boolean(),
              authority_state: z.literal("REHEARSAL_ONLY"),
              executable: z.literal(false),
              effect_authorized: z.literal(false),
            }),
          )
          .optional(),
        commercialRoutes: z
          .array(
            z.object({
              proposal_id: z.string(),
              cycle_id: z.string(),
              candidate_id: z.string(),
              proposal_version: z.number(),
              proposal_hash: z.string(),
              identity_state: z.string(),
              archived: z.boolean(),
              cycle_active: z.boolean(),
              admission_state: z.string().nullable(),
              account_id: z.string().nullable(),
              account_stage: z.string().nullable(),
              research_outcome: z.string().nullable(),
              person_evidence_present: z.boolean(),
              supported_email_present: z.boolean(),
              suppressed: z.boolean(),
              crm_observed_state: z.string().nullable(),
              prior_effect_attempts: z.number(),
              unresolved_effect: z.boolean(),
              effects_disabled: z.boolean(),
              authority_state: z.literal("READINESS_ONLY"),
              executable: z.literal(false),
              effect_authorized: z.literal(false),
              next_gate: z.string(),
              blockers: z.array(z.string()),
            }),
          )
          .optional(),
        buyerMessagePreviews: z
          .array(
            z.object({
              cycle_id: z.string(),
              candidate_id: z.string(),
              proposal_id: z.string(),
              proposal_version: z.number(),
              proposal_hash: z.string(),
              account_id: z.string().nullable(),
              identity_state: z.string(),
              admission_state: z.string().nullable(),
              next_gate: z.string(),
              blockers: z.array(z.string()),
              draft_subject: z.string(),
              draft_message: z.string(),
              draft_question: z.string(),
              evidence_snapshot: z.array(z.unknown()),
              buyer_result_id: z.string().nullable(),
              buyer_current: z.boolean(),
              buyer_messageability: z.string(),
              buyer_state: z.string().nullable(),
              contact_state: z.string().nullable(),
              message_id: z.string().nullable(),
              message_version: z.number().nullable(),
              proposal_current: z.boolean().nullable(),
              message_current: z.boolean().nullable(),
              mandate_current: z.boolean().nullable(),
              preview_gate: z.string(),
              authority_state: z.literal("READ_ONLY_UNVALIDATED_DRAFT"),
              executable: z.literal(false),
              effect_authorized: z.literal(false),
            }),
          )
          .optional(),
        contactEvidencePreviews: z
          .array(
            z.object({
              cycle_id: z.string(),
              candidate_id: z.string(),
              identity_state: z.string(),
              archived: z.boolean(),
              admission_state: z.string().nullable(),
              account_id: z.string().nullable(),
              research_outcome: z.string().nullable(),
              canonical_identity_match: z.boolean().nullable(),
              person_count: z.number(),
              current_person_count: z.number(),
              supported_email_count: z.number(),
              stale_email_count: z.number(),
              conflicted_email_count: z.number(),
              suppressed: z.boolean(),
              crm_observed_state: z.string().nullable(),
              effects_disabled: z.boolean(),
              next_gate: z.string(),
              authority_state: z.literal("EVIDENCE_ONLY"),
              executable: z.literal(false),
              effect_authorized: z.literal(false),
            }),
          )
          .optional(),
        candidateCrmObservations: z
          .array(
            z.object({
              cycle_id: z.string(),
              candidate_id: z.string(),
              proposal_id: z.string(),
              account_id: z.string().nullable(),
              bound_message_id: z.string().nullable(),
              crm_intent_id: z.string().nullable(),
              crm_state: z.string().nullable(),
              crm_message_matches: z.boolean(),
              company_mapped: z.boolean(),
              contact_mapped: z.boolean(),
              association_evidence_origin: z.string().nullable(),
              association_observed: z.boolean(),
              review_gate: z.string(),
              authority_state: z.literal("OBSERVATION_ONLY"),
              executable: z.literal(false),
              effect_authorized: z.literal(false),
            }),
          )
          .optional(),
        roleClaimInventories: z
          .array(
            z.object({
              cycle_id: z.string(),
              candidate_id: z.string(),
              account_id: z.string().nullable(),
              contact_gate: z.string(),
              raw_role_claim_people: z.number(),
              current_first_party_role_claim_people: z.number(),
              explicit_conflict_people: z.number(),
              conflicting_role_people: z.number(),
              review_gate: z.string(),
              authority_state: z.literal("UNINTERPRETED_ROLE_CLAIMS"),
              executable: z.literal(false),
              effect_authorized: z.literal(false),
            }),
          )
          .optional(),
        workAllocation: z
          .array(
            z.object({
              id: z.string(),
              cycle_id: z.string(),
              rationale: z.string(),
              status: z.string(),
              created_at: z.string(),
              expires_at: z.string(),
              inventory_snapshot: z.record(z.string(), z.unknown()),
              items: z.array(
                z.object({
                  position: z.number(),
                  workClass: z.string(),
                  candidateId: z.string().nullable(),
                  accountId: z.string().nullable(),
                  dimension: z.string().nullable(),
                  expectedInformationGain: z.string(),
                  reason: z.string(),
                  stopCondition: z.string(),
                  budget: z.object({
                    maxRequests: z.number(),
                    maxMinutes: z.number(),
                  }),
                  status: z.string(),
                }),
              ),
            }),
          )
          .optional(),
        conversationPolicy: z
          .object({
            version: z.number(),
            cycle_id: z.string(),
            base_policy_version: z.string(),
            base_policy_hash: z.string(),
            definition: z.record(z.string(), z.unknown()),
            definition_hash: z.string(),
            approved_at: z.string(),
            executable: z.boolean(),
            outreach_authorized: z.boolean(),
            account_admission_changed: z.boolean(),
          })
          .nullable()
          .optional(),
        workExecution: z
          .array(
            z.object({
              plan_id: z.string(),
              cycle_id: z.string(),
              status: z.string(),
              created_at: z.string(),
              expires_at: z.string(),
              approved_at: z.string().nullable(),
              semantic_policy_version: z.number().nullable(),
              items: z.array(
                z
                  .object({
                    position: z.number(),
                    candidateId: z.string().nullable(),
                    workClass: z.string(),
                    proposedDimension: z.string().nullable(),
                    selectedDimension: z.string().nullable(),
                    companyValue: z.string().nullable(),
                    jobValue: z.string().nullable(),
                    socialValue: z.string().nullable(),
                    reason: z.string().nullable(),
                    expectedInformationGain: z.string().nullable(),
                    stopCondition: z.string().nullable(),
                    budget: z
                      .object({
                        maxRequests: z.number(),
                        maxMinutes: z.number(),
                      })
                      .nullable(),
                    executionRequest: z
                      .record(z.string(), z.unknown())
                      .nullable(),
                    outcome: z
                      .object({
                        workItemId: z.string(),
                        strictBefore: z.string(),
                        worthinessBefore: z.string(),
                        hypothesisBefore: z.string(),
                        unknownBefore: z.string(),
                        actualToolsSources: z.array(z.unknown()),
                        actualRequests: z.number(),
                        actualMinutes: z.number(),
                        evidenceSummary: z.string(),
                        falsifiers: z.string(),
                        strictAfter: z.string(),
                        worthinessAfter: z.string(),
                        hypothesisChange: z.string(),
                        unknownAfter: z.string(),
                        nextAction: z.string(),
                        selectedDimensionInformative: z.boolean(),
                        changedDecision: z.boolean(),
                        budgetJustified: z.boolean(),
                        betterDimension: z.string().nullable(),
                        enrichmentVsDiscovery: z.string(),
                        remainingUnknownInternal: z.boolean(),
                        recordedAt: z.string(),
                      })
                      .nullable(),
                  })
                  .passthrough(),
              ),
            }),
          )
          .optional(),
        channelCapabilities: z
          .array(
            z.object({
              version: z.number(),
              channel: z.string(),
              capabilities: z.record(z.string(), z.unknown()),
              limitations: z.string(),
              evidence: z.array(z.unknown()),
              assessed_at: z.string(),
            }),
          )
          .optional(),
        targetResolution: z
          .array(
            z.object({
              id: z.string(),
              cycle_id: z.string(),
              source_wave_id: z.string(),
              rationale: z.string(),
              fourth_slot_empty: z.literal(true),
              broad_discovery_paused: z.literal(true),
              outreach_authority: z.literal("NONE"),
              created_at: z.string(),
              items: z.array(z.record(z.string(), z.unknown())),
            }),
          )
          .optional(),
        copyReviews: z
          .array(
            z.object({
              id: z.string(),
              wave_id: z.string(),
              review: z.record(z.string(), z.unknown()),
              effects_authorized: z.literal(false),
              created_at: z.string(),
            }),
          )
          .optional(),
        firstExploratoryEffect: z
          .array(
            z.object({
              company: z.string(),
              decision: z.string(),
              message_version: z.number().nullable(),
              subject: z.string().nullable(),
              text: z.string().nullable(),
              message_hash: z.string().nullable(),
              authorization_id: z.string().nullable(),
              intent_id: z.string().nullable(),
              work_item_id: z.string().nullable(),
              effect_status: z.string().nullable(),
              attempt_id: z.string().nullable(),
              attempted_at: z.string().nullable(),
              provider_observation: z.unknown().nullable(),
              contact_strategy_state: z.string().nullable(),
              next_review_at: z.string().nullable(),
              follow_up_authority: z.string().nullable(),
              logical_attempts: z.number().nullable(),
            }),
          )
          .optional(),
        postEffectReconciliation: z
          .array(
            z.object({
              cycle_id: z.string(),
              scania_message_learning: z
                .record(z.string(), z.unknown())
                .nullable(),
              capability_claim_map: z
                .record(z.string(), z.unknown())
                .nullable(),
              message_quality_policy: z
                .record(z.string(), z.unknown())
                .nullable(),
              n8n_expected_contracts: z.array(z.unknown()).nullable(),
              n8n_health: z.array(z.unknown()),
              operating_model: z.record(z.string(), z.unknown()).nullable(),
              operational_learnings: z.array(z.unknown()).nullable(),
              roadmap: z.record(z.string(), z.unknown()).nullable(),
            }),
          )
          .optional(),
        routineOperatingSessions: z
          .array(
            z
              .object({
                id: z.string(),
                cycle_id: z.string(),
                local_date: z.string(),
                timezone: z.string(),
                window_opens_at: z.string(),
                window_closes_at: z.string(),
                status: z.string(),
                started_at: z.string().nullable(),
                closed_at: z.string().nullable(),
                opened_late: z.boolean(),
                early_stop_reason: z.string().nullable(),
                close_reason: z.string().nullable(),
                decisions: z.array(z.record(z.string(), z.unknown())),
                report: z.record(z.string(), z.unknown()).nullable(),
                capacity: z.record(z.string(), z.unknown()),
                recurrence_state: z.string(),
                prospect_effects_authorized: z.literal(false),
                lease_expires_at: z.string().nullable(),
                cancel_requested_at: z.string().nullable().optional(),
                cancel_requested_by: z.string().nullable().optional(),
                operational_status: z.enum([
                  "ACTIVE",
                  "INTERRUPTED",
                  "TERMINAL",
                ]),
                activity_phase: z.string().nullable().optional(),
                activity_detail: z.string().nullable().optional(),
                current_decision_sequence: z.number().nullable().optional(),
                latest_completed_action: z.string().nullable().optional(),
                latest_meaningful_result: z.string().nullable().optional(),
                wait_reason: z.string().nullable().optional(),
                activity_observed_at: z.string().nullable().optional(),
                wall_clock_seconds: z.number().optional(),
              })
              .passthrough(),
          )
          .optional(),
        routineSemanticTelemetry: z
          .array(
            z.object({
              id: z.string(),
              session_id: z.string(),
              work_class: z.string(),
              dimension: z.string().nullable(),
              started_at: z.string(),
              finished_at: z.string().nullable(),
              elapsed_ms: z.number().nullable(),
              current_elapsed_ms: z.number(),
              status: z.enum([
                "STARTED",
                "SUCCESS",
                "TIMEOUT",
                "FAILED",
                "BYPASSED_DETERMINISTIC_NO_YIELD",
              ]),
              prompt_bytes: z.number(),
              outcome_class: z.string().nullable(),
              deterministic_bypass: z.boolean(),
            }),
          )
          .optional(),
        managementFunnel: z
          .object({
            currentCycle: z.record(
              z.string(),
              z.object({
                value: z.number().nullable(),
                available: z.boolean(),
                definition: z.string(),
              }),
            ),
            recent7Days: z.record(
              z.string(),
              z.object({
                value: z.number().nullable(),
                available: z.boolean(),
                definition: z.string(),
              }),
            ),
          })
          .optional(),
        candidateOutbound: z
          .object({
            cycles: z.array(z.object({
              cycle_id: z.string(),
              contacted_unique_prospects: z.number().nullable(),
              contacted_status: z.string(),
              conversations: z.number().nullable(),
              conversations_status: z.string(),
              positive_responses: z.number().nullable(),
              positive_responses_status: z.string(),
              actionable_bottleneck: z.string(),
            }).passthrough()),
            recent7Days: z.object({
              contacted_prospects: z.number(),
              accepted_sends: z.number(),
              attributed_replies: z.number(),
              positive_companies: z.number(),
              inbox_events_to_review: z.number(),
            }),
            boundary: z.string(),
          })
          .optional(),
        productionOperatingState: z
          .object({
            cycle_id: z.string(),
            mandate_id: z.string(),
            state: z.literal("ACTIVE_CONTINUOUS"),
            portal_acceptance: z.literal("PASS"),
            commercial_gate: z.literal("PANCRACIO_EXACT_EFFECT_REQUIRED"),
            allowed_outbound_channels: z.array(z.string()),
            new_channel_authority: z.literal("HUMAN_ONLY"),
            timezone: z.string(),
            window_start: z.string(),
            window_end: z.string(),
            max_units: z.number().nullable(),
            max_requests: z.number().nullable(),
            max_minutes: z.number().nullable(),
            effective_at: z.string(),
            expires_at: z.string(),
            current: z.boolean(),
            recurrence_authorized: z.boolean(),
            standing_effect_authority: z.literal(false),
          })
          .nullable()
          .optional(),
        routineSourceEconomics: z
          .array(z.record(z.string(), z.unknown()))
          .optional(),
        allocationComparisons: z
          .array(
            z.object({
              session_id: z.string(),
              sequence: z.number(),
              selected_alternative_id: z.string(),
              alternatives: z.array(z.record(z.string(), z.unknown())),
            }),
          )
          .optional(),
        allocationCalibrations: z
          .array(
            z.object({
              id: z.string(),
              cycle_id: z.string(),
              executable: z.literal(false),
              body: z.record(z.string(), z.unknown()),
            }),
          )
          .optional(),
        planningDispositions: z
          .array(
            z.object({
              work_id: z.string(),
              cycle_id: z.string(),
              disposition: z.string(),
              reason: z.string(),
              mission_count: z.number(),
            }),
          )
          .optional(),
        learningWaves: z
          .array(
            z.object({
              id: z.string(),
              cycle_id: z.string(),
              version: z.number(),
              target_class: z.literal("EXPLORATORY_CANDIDATE_LEARNING"),
              semantic_policy_version: z.number(),
              status: z.string(),
              outreach_authority: z.literal("NONE"),
              executable: z.literal(false),
              created_at: z.string(),
              all_candidates: z.array(z.unknown()),
              targets: z.array(
                z.object({
                  position: z.number(),
                  candidateId: z.string(),
                  company: z.string(),
                  strictState: z.string(),
                  conversationWorthiness: z.string(),
                  evidenceSnapshot: z.record(z.string(), z.unknown()),
                  why: z.string(),
                  learningGoal: z.string(),
                  hypothesis: z.string(),
                  falsifier: z.string(),
                  yesLearning: z.string(),
                  noLearning: z.string(),
                  noResponseLimits: z.string(),
                  internalNeed: z.literal("UNKNOWN"),
                  organizationIdentityEvidence: z.unknown(),
                  person: z.record(z.string(), z.unknown()),
                  contactPoints: z.array(z.unknown()),
                  channels: z.array(z.unknown()),
                  contactStrategy: z.record(z.string(), z.unknown()),
                  messages: z.array(z.record(z.string(), z.unknown())),
                  safety: z.record(z.string(), z.unknown()),
                  attemptBudget: z.number(),
                  authorizationState: z.literal("NOT_AUTHORIZED"),
                  effectState: z.literal("NO_EFFECT_INTENT"),
                  humanReviews: z.array(z.unknown()),
                }),
              ),
              reviews: z.array(z.unknown()),
              first_effect: z
                .object({
                  company: z.string(),
                  decision: z.string(),
                  message_version: z.number().nullable(),
                  subject: z.string().nullable(),
                  text: z.string().nullable(),
                  message_hash: z.string().nullable(),
                  authorization_id: z.string().nullable(),
                  intent_id: z.string().nullable(),
                  work_item_id: z.string().nullable(),
                  effect_status: z.string().nullable(),
                  attempt_id: z.string().nullable(),
                  attempted_at: z.string().nullable(),
                  provider_observation: z.unknown().nullable(),
                  contact_strategy_state: z.string().nullable(),
                  next_review_at: z.string().nullable(),
                  follow_up_authority: z.string().nullable(),
                  logical_attempts: z.number().nullable(),
                })
                .nullable()
                .optional(),
              post_effect_reconciliation: z
                .record(z.string(), z.unknown())
                .nullable()
                .optional(),
            }),
          )
          .optional(),
        journeys: z
          .array(
            z.object({
              candidate_id: z.string(),
              executions: z
                .array(
                  z.object({
                    workItemId: z.string(),
                    status: z.string(),
                    direction: z.string(),
                    actorType: z.string(),
                    requests: z.number().nullable(),
                    decision: z.unknown(),
                    evidence: z.unknown(),
                    admission: z.string().nullable(),
                    accountId: z.string().nullable(),
                  }),
                )
                .optional(),
              origins: z.array(
                z.object({
                  source: z.string(),
                  search: z.unknown(),
                  hypothesis: z.string().nullable(),
                  reason: z.string().nullable(),
                  sourceEntity: z.string(),
                  jobTitle: z.string().nullable(),
                  attempts: z.unknown(),
                  requests: z.coerce.number(),
                  runStatus: z.string(),
                }),
              ),
              investigations: z.array(
                z.object({
                  summary: z.string(),
                  nextAction: z.string(),
                  actorType: z.string(),
                  actorId: z.string(),
                  recordedAt: z.string(),
                  attempts: z.array(
                    z.object({
                      mechanism: z.string(),
                      uri: z.string().optional(),
                      query: z.string().optional(),
                      observedAt: z.string(),
                      finding: z.string(),
                      outcome: z.string(),
                    }),
                  ),
                  limitations: z.array(z.string()),
                }),
              ),
              decisions: z.array(z.unknown()),
              historyOmissions: z
                .object({
                  origins: z.object({
                    available: z.number(),
                    shown: z.number(),
                    omitted: z.number(),
                  }),
                  investigations: z.object({
                    available: z.number(),
                    shown: z.number(),
                    omitted: z.number(),
                  }),
                  decisions: z.object({
                    available: z.number(),
                    shown: z.number(),
                    omitted: z.number(),
                  }),
                  executions: z.object({
                    available: z.number(),
                    shown: z.number(),
                    omitted: z.number(),
                  }),
                })
                .optional(),
            }),
          )
          .optional(),
        totals: z.object({
          observations: z.coerce.number(),
          candidates: z.coerce.number(),
          resolved: z.coerce.number(),
          ambiguous: z.coerce.number(),
          unresolved: z.coerce.number(),
          held: z.coerce.number(),
          admitted: z.coerce.number(),
          pending_work: z.coerce.number(),
        }),
        sources: z.array(
          z.object({
            id: z.string(),
            available: z.boolean(),
            health: z.string(),
            markets: z.array(z.string()),
            next_run_at: z.string().nullable().optional(),
            cadence_hours: z.number().optional(),
          }),
        ),
        candidates: z.array(
          z.object({
            id: z.string(),
            name: z.string().nullable(),
            domain: z.string().nullable(),
            identity_state: z.string(),
            screen_state: z.string(),
            reasons: z.array(z.string()),
            missing: z.array(z.string()),
            market_contexts: z.array(z.string()).nullable(),
            sources: z.array(z.string()).nullable(),
            sightings: z.coerce.number(),
            admissions: z.coerce.number(),
            first_seen: z.string().optional(),
            last_seen: z.string().optional(),
            archived: z.boolean().optional(),
            workspace_action: z.string().nullable().optional(),
            workspace_reason: z.string().nullable().optional(),
            workspace_actor_type: z.string().nullable().optional(),
            workspace_actor_id: z.string().nullable().optional(),
            workspace_changed_at: z.string().nullable().optional(),
          }),
        ),
        archivePolicy: z
          .object({
            version: z.number(),
            enabled: z.boolean(),
            terminal_retention_days: z.number(),
            stale_unresolved_retention_days: z.number().nullable(),
            definition: z.record(z.string(), z.unknown()),
            definition_hash: z.string(),
          })
          .nullable()
          .optional(),
        archiveEligibility: z
          .array(
            z.object({
              candidate_id: z.string(),
              policy_version: z.number(),
              eligibility_reason: z.string(),
              eligible_at: z.string(),
            }),
          )
          .optional(),
        planning: z.array(
          z.object({
            id: z.string(),
            actor_type: z.string().optional(),
            direction_actor_type: z.string().nullable().optional(),
            management_direction: z.string().nullable().optional(),
            status: z.string().nullable(),
            hypothesis: z.string().nullable(),
            reason: z.string().nullable(),
            coverage_gap: z.string().nullable(),
            created_at: z.string().optional(),
          }),
        ),
        missions: z.array(
          z.object({
            mission_id: z.string(),
            source: z.string(),
            market: z.string(),
            observations: z.coerce.number(),
            candidates: z.coerce.number(),
            source_failures: z.coerce.number(),
            requests: z.coerce.number(),
          }),
        ),
        displayLimits: z.object({
          missions: z.number(),
          candidates: z.number(),
          planning: z.number(),
          allocationComparisons: z.number().optional(),
          learningWaves: z.number().optional(),
          routineOperatingSessions: z.number().optional(),
        }),
        historyOmissions: z
          .object({
            allocationComparisons: z.object({
              available: z.number(),
              shown: z.number(),
              omitted: z.number(),
            }),
            learningWaves: z.object({
              available: z.number(),
              shown: z.number(),
              omitted: z.number(),
            }),
            routineOperatingSessions: z.object({
              available: z.number(),
              shown: z.number(),
              omitted: z.number(),
            }),
            candidateJourneyEvents: z
              .object({
                available: z.number(),
                shown: z.number(),
                omitted: z.number(),
              })
              .optional(),
          })
          .optional(),
        historicalCollections: z
          .record(
            z.string(),
            z.object({
              fetched: z.number(),
              shown: z.number(),
              omittedFromFetched: z.number(),
              sourceReadLimit: z.number(),
              mayHaveMoreAtSource: z.boolean(),
            }),
          )
          .optional(),
      }),
    ),
  activationPreflight: () =>
    request(
      "/activation-preflight",
      z.object({
        ready: z.boolean(),
        executable: z.literal(false),
        activationAvailable: z.literal(false),
        observedAt: z.string(),
        policyVersion: z.number().nullable(),
        checks: z.array(
          z.object({
            component: z.string(),
            ready: z.boolean(),
            reason: z.string(),
            observedAt: z.string().optional(),
          }),
        ),
      }),
    ),
  operatingModel: () =>
    request(
      "/operating-model",
      z.object({
        currentExecutionScope: z.string(),
        chatRequiredForRuntime: z.boolean(),
        portalRequiredForRuntime: z.boolean(),
        activity: z.array(
          z.object({
            mode: z.string(),
            event: z.string(),
            heartbeat_at: z.string(),
            current: z.boolean(),
            completed: z.string().nullable(),
            pending_signals: z.string().nullable(),
            schedule: z
              .object({
                hour: z.number(),
                minute: z.number(),
                timeZone: z.string(),
              })
              .nullable(),
          }),
        ),
      }),
    ),
  policySettings: () =>
    request(
      "/policy-candidate",
      z.object({
        version: z.number(),
        policyHash: z.string(),
        executable: z.literal(false),
        activationAvailable: z.literal(false),
        settings: z.array(
          z.object({
            key: z.string(),
            value: z.unknown().optional(),
            editable: z.boolean(),
            mutability: z.string(),
          }),
        ),
      }),
    ),
  policyChange: (
    commandId: string,
    body: Record<string, unknown>,
    csrf: string,
  ) =>
    request(
      "/commands/policy-candidate",
      z.object({
        proposalId: z.string().optional(),
        proposalHash: z.string().optional(),
        version: z.number().nullable().optional(),
        wakeRequired: z.literal(false),
      }),
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ commandId, request: body }),
      },
    ),
  candidateWorkspace: (
    commandId: string,
    candidateId: string,
    action: "ARCHIVE_CANDIDATE" | "RESTORE_CANDIDATE",
    reason: string,
    csrf: string,
  ) =>
    request(
      "/commands/discovery",
      z.object({
        status: z.string(),
        candidateId: z.string(),
        workspaceState: z.enum(["ACTIVE", "ARCHIVED"]),
        wakeRequired: z.literal(false),
      }),
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({
          commandId,
          request: { operation: action, candidateId, reason },
        }),
      },
    ),
  conversationFeedback: (
    commandId: string,
    proposalId: string,
    decision: "APPROVE" | "COMMENT" | "CORRECT",
    target:
      "PATTERN" | "POSITION" | "EVIDENCE" | "QUESTION" | "MESSAGE" | "GENERAL",
    comment: string,
    csrf: string,
  ) =>
    request(
      "/commands/discovery",
      z.object({
        status: z.string(),
        proposalId: z.string(),
        candidateId: z.string(),
        effectCreated: z.literal(false),
        wakeRequired: z.literal(false),
        blocking: z.literal(false),
      }),
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({
          commandId,
          request: {
            operation: "RECORD_CONVERSATION_FEEDBACK",
            proposalId,
            decision,
            target,
            comment,
          },
        }),
      },
    ),
  reviewExploratoryTarget: (
    commandId: string,
    waveId: string,
    position: number,
    decision: "APPROVE_FOR_FUTURE_7EB2" | "ADJUST" | "REMOVE" | "HOLD",
    csrf: string,
  ) =>
    request(
      "/commands/discovery",
      z.object({
        status: z.string(),
        waveId: z.string(),
        position: z.number(),
        decision: z.string(),
        effectCreated: z.literal(false),
        wakeRequired: z.literal(false),
      }),
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({
          commandId,
          request: {
            operation: "REVIEW_EXPLORATORY_TARGET",
            waveId,
            position,
            decision,
          },
        }),
      },
    ),
  cycleReview: (cycle: string) =>
    request(
      `/cycles/${id(cycle)}/review`,
      z.object({ schemaVersion: version, review: cycleReviewSchema }),
    ),
  commercialFunnel: (cycle: string) =>
    request(`/cycles/${id(cycle)}/commercial-funnel`, z.object({ schemaVersion: version, funnel: commercialFunnelSchema })),
  commercialRevenueTraces: (cycle: string) => request(
    `/commercial-revenue/traces?cycleId=${id(cycle)}`,
    z.object({truncated:z.boolean(),items:z.array(z.object({
      companyId:z.string(),companyName:z.string(),outboundAttemptCount:z.number(),contactChannels:z.array(z.string()),
      intentRefs:z.array(z.string()),providerReceiptRefs:z.array(z.string()),contactEvidenceUrls:z.array(z.string()),
      replyId:z.string().nullable(),intentId:z.string().nullable(),channel:z.string().nullable(),receivedAt:z.string().nullable(),
      replyClassification:z.string().nullable(),interestSummary:z.string().nullable(),
      qualifiedProviderCompanyId:z.string().nullable(),qualificationConfirmedAt:z.string().nullable(),
      wonAttestationId:z.string().nullable(),wonAmount:z.string().nullable(),wonCurrency:z.string().nullable(),
      wonEvidenceUrl:z.string().nullable(),wonEvidenceNote:z.string().nullable(),wonAttestedAt:z.string().nullable(),
      collectedAmount:z.string().nullable(),collectionStage:z.string(),receiptRefs:z.array(z.string()),
      receiptEvidenceUrls:z.array(z.string()),receiptAttestedAt:z.string().nullable(),
    }))}),
  ),
  cycleCommand: (
    commandId: string,
    body: Record<string, unknown>,
    csrf: string,
  ) =>
    request(
      "/commands/cycle-control/cycle",
      z.object({ cycleVersion: z.number(), wakeRequired: z.boolean() }),
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ commandId, request: body }),
      },
    ),
  approveWave: (
    commandId: string,
    body: Record<string, unknown>,
    csrf: string,
  ) =>
    request(
      "/commands/cycle-control/approve-wave",
      z.object({ cycleVersion: z.number(), wakeRequired: z.boolean() }),
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ commandId, request: body }),
      },
    ),
  reconsiderAccount: (
    commandId: string,
    body: Record<string, unknown>,
    csrf: string,
  ) =>
    request(
      "/commands/cycle-control/reconsideration",
      z.object({ wakeRequired: z.boolean() }),
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ commandId, request: body }),
      },
    ),
  crm: (cycle: string, account: string) =>
    request(
      `/cycles/${id(cycle)}/crm?accountId=${id(account)}&limit=20`,
      z.object({ schemaVersion: version, items: z.array(crmSchema) }),
    ),
  crmCommand: (
    operation: string,
    commandId: string,
    body: Record<string, unknown>,
    csrf: string,
  ) =>
    request(
      `/commands/crm/${id(operation)}`,
      z.object({ commandId: z.string(), wakeRequired: z.boolean() }),
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ commandId, request: body }),
      },
    ),
  contract: () =>
    request(
      "/contract",
      z.object({
        schemaVersion: version,
        attentionSurfaceVersion: z.literal("3g-v1"),
      }),
    ),
  cycles: () => request("/cycles?limit=100", page(cycleSchema)),
  accounts: (cycle: string, outcome: string, cursor = "") =>
    request(
      `/cycles/${id(cycle)}/accounts?limit=20${outcome ? `&outcome=${id(outcome)}` : ""}${cursor ? `&cursor=${id(cursor)}` : ""}`,
      page(accountSchema),
    ),
  detail: (cycle: string, account: string) =>
    request(`/cycles/${id(cycle)}/accounts/${id(account)}`, detailSchema),
  attention: (cycle: string, active: boolean) =>
    request(
      `/cycles/${id(cycle)}/attention?active=${active}`,
      z.object({ schemaVersion: version, items: z.array(attentionSchema) }),
    ),
  attentionDetail: (attention: string) =>
    request(`/attention/${id(attention)}`, attentionSchema),
  counts: (cycle: string) =>
    request(`/cycles/${id(cycle)}/attention-counts`, countsSchema),
  health: () => request("/engine-health", healthSchema),
  work: (cycle: string, cursor = "", state = "") =>
    request(
      `/work?limit=20${cycle ? `&cycleId=${id(cycle)}` : ""}${cursor ? `&cursor=${id(cursor)}` : ""}${state ? `&state=${id(state)}` : ""}`,
      page(workSchema),
    ),
  disposition: (body: DispositionInput, csrf: string) =>
    request(
      "/commands/record-attention-disposition",
      z.object({
        schemaVersion: version,
        status: z.enum(["accepted", "already_applied"]),
        refill: z.object({
          activated: z.array(z.string()),
          withdrawn: z.array(z.string()),
        }),
        nextStageReady: z.boolean(),
      }),
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify(body),
      },
    ),
  logout: async (csrf: string) => {
    const r = await fetch("/api/acquisition/v1/auth/logout", {
      method: "POST",
      credentials: "same-origin",
      headers: { "x-csrf-token": csrf },
    })
    if (!r.ok) throw new AcquisitionError(r.status)
  },
}
