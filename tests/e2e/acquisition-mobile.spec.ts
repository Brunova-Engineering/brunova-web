import { expect, test, type Page } from "@playwright/test"
import { mkdir } from "node:fs/promises"

const company =
  "Distribuidora Internacional de Alimentos Congelados y Logística Especializada"
const cycle = "synthetic-mobile"
const account = "account-mobile"
const explanation =
  "La empresa está evaluando cómo coordinar sus operaciones y conservar evidencia de las decisiones. ".repeat(
    4,
  )
const recordedAt = "2026-12-03T15:00:00Z"
const profiles = ["SELECTED", "CONTACTED"].map((stage, index) => ({
  companyId: `company-${index}`,
  cycleId: cycle,
  displayName: `${company} ${index + 1}`,
  identityStatus: "CONFIRMED",
  aliases: [],
  leadNodeIds: [`lead-${index}`],
  fields: [],
  tags: [],
  contactMethods: [
    {
      methodId: `method-${index}`,
      channelType: "EMAIL",
      channelValue: "operaciones@distribuidora-internacional.example.invalid",
      contactName: "Responsable de operaciones y coordinación de instalaciones",
      sourceUrl: "https://example.invalid/contacto",
      attribution: explanation,
      stageVersion: 5,
      recordedAt,
    },
  ],
  links: [
    {
      linkId: "link",
      market: "MX",
      function: "Distribución regional de alimentos congelados",
      evidenceStatus: "OBSERVED",
    },
  ],
  attention: null,
  enrichment: {
    stage,
    version: 5,
    discoveredAt: recordedAt,
    lastTouchedAt: recordedAt,
    contactedAt: stage === "CONTACTED" ? recordedAt : null,
    closedAt: null,
    closureReason: null,
    stageHistory: [],
    attempts: [],
  },
}))
const kinds = [
  "MACRO_INDUSTRY",
  "SPECIALTY",
  "ACTIVITY",
  "SUPPLY_CHAIN",
  "LINK",
]
const nodeIds = ["industry", "specialty", "activity", "chain", "link"]
const map = {
  cycleId: cycle,
  headers: [],
  directives: [],
  chainProgress: [],
  companyProfiles: profiles,
  nodes: [
    ...kinds.map((kind, index) => ({
      id: nodeIds[index],
      cycle_id: cycle,
      market: "MX",
      kind,
      label: [
        "Alimentos",
        "Cadena de frío",
        "Almacenamiento y distribución",
        "Logística refrigerada",
        "Distribución regional",
      ][index],
      state: "PENDING",
      attributes: {},
      parents: index
        ? [{ parentId: nodeIds[index - 1], relation: "SUPPLY_CHAIN" }]
        : [],
      claims: [],
      created_at: recordedAt,
      updated_at: recordedAt,
    })),
    ...profiles.map((profile, index) => ({
      id: `lead-${index}`,
      cycle_id: cycle,
      market: "MX",
      kind: "COMPANY_LEAD",
      label: profile.displayName,
      state: "PENDING",
      attributes: {},
      parents: [{ parentId: "link", relation: "PROSPECT" }],
      claims: [],
      created_at: recordedAt,
      updated_at: recordedAt,
    })),
  ],
}
const attention = {
  schemaVersion: "1",
  attention_id: "attention-mobile",
  account_id: account,
  cycle_id: cycle,
  displayName: company,
  domain: "distribuidora-internacional-alimentos-congelados.example.invalid",
  status: "ACTIVE",
  version: 2,
  eligible: true,
  stale: false,
  reconsideration_required: false,
  next_stage_ready: false,
  human: null,
  allowedDispositions: ["CONTINUE", "HOLD", "REJECT"],
  result: {
    tier: "HIGH",
    evidenceConfidence: "HIGH",
    hypothesisConfidence: "MEDIUM",
    recommendation: "REVIEW_ACCOUNT_PRIORITY",
    whyNow: [
      { assertionId: "fact", observedContext: explanation, validAsOf: null },
    ],
    hardStops: [],
    limitingFactors: ["UNKNOWNS_REMAIN_EXPLICIT"],
    supportingAssertionIds: ["fact"],
    knownUnknowns: [explanation],
    materialUnknowns: [],
    policyId: "brunova-systems-account-priority",
    policyVersion: "1",
    hypothesisRefs: [{ assertionId: "hypothesis", falsifier: explanation }],
  },
}

async function installFixture(page: Page) {
  const mutations: string[] = []
  await page.route("**/api/acquisition/v1/**", async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace(
      "/api/acquisition/v1",
      "",
    )
    if (path === "/auth/session") return route.continue()
    if (request.method() !== "GET") {
      mutations.push(path)
      return route.fulfill({
        status: 503,
        json: { code: "SYNTHETIC_READ_ONLY" },
      })
    }
    const emptyPage = { items: [], nextCursor: null }
    const responses: Record<string, unknown> = {
      "/contract": { schemaVersion: "1", attentionSurfaceVersion: "3g-v1" },
      "/cycles": {
        items: [
          {
            schemaVersion: "1",
            cycleId: cycle,
            status: "CALIBRATION",
            policy: { id: "cycle-mobile", version: "1" },
            outcomeCounts: { qualified: 25 },
            stageCounts: { total: 25 },
          },
        ],
        nextCursor: null,
      },
      "/engine-health": {
        schemaVersion: "1",
        databaseReady: true,
        realAcquisitionDataAllowed: false,
        externalEffectsMode: "disabled",
        pendingWorkCount: 0,
        oldestPendingAt: null,
      },
      "/work": emptyPage,
      [`/cycles/${cycle}/attention`]: {
        schemaVersion: "1",
        items: [attention],
      },
      "/attention/attention-mobile": attention,
      [`/cycles/${cycle}/accounts`]: emptyPage,
      [`/cycles/${cycle}/accounts/${account}`]: {
        schemaVersion: "1",
        accountId: account,
        cycleId: cycle,
        canonicalIdentity: { domain: attention.domain, displayName: company },
        researchOutcome: "QUALIFIED",
        stage: "RESEARCH_DECIDED",
        latestMaterialActivityAt: null,
        rationale: { summary: explanation },
        sourceObservations: [
          {
            id: "source",
            canonical_uri: `https://example.invalid/${"registered-source-with-long-identity-".repeat(5)}`,
            observed_at: null,
          },
        ],
        knownUnknowns: [explanation],
        materialEvents: [],
        assertions: [
          {
            id: "fact",
            epistemic_status: "OBSERVED_FACT",
            statement: explanation,
            confidence: "HIGH",
          },
          {
            id: "hypothesis",
            epistemic_status: "WORKING_HYPOTHESIS",
            statement: explanation,
            confidence: "MEDIUM",
            falsifier: explanation,
          },
          {
            id: "unknown",
            epistemic_status: "UNKNOWN",
            statement: explanation,
            confidence: "HIGH",
          },
        ],
      },
      [`/cycles/${cycle}/attention-counts`]: {
        schemaVersion: "1",
        configured: true,
        counts: {
          capacity: 5,
          prioritized_count: 25,
          active_count: 1,
          overflow_count: 14,
          eligible_unresolved_count: 19,
          candidate_count: 18,
        },
        tiers: { high: 10, medium: 9, low: 6 },
      },
      [`/cycles/${cycle}/review`]: {
        schemaVersion: "1",
        review: {
          cycleId: cycle,
          control: null,
          pool: {},
          markets: [],
          waves: [],
          attempts: 0,
          newProspects: 0,
          attemptsToday: 0,
          responses: {},
          quality: {},
          zeroResponseMeansFailure: false,
          automaticIcpMutation: false,
          productionExecution: "DISABLED",
        },
      },
      [`/cycles/${cycle}/pool`]: { schemaVersion: "1", items: [] },
      "/discovery": {
        schemaVersion: "1",
        state: "WAITING",
        displayLimits: { missions: 50, candidates: 50, planning: 20 },
        totals: {
          observations: 0,
          candidates: 0,
          resolved: 0,
          ambiguous: 0,
          unresolved: 0,
          held: 0,
          admitted: 0,
          pending_work: 0,
        },
        sources: [],
        missions: [],
        planning: [],
        candidates: [],
      },
      "/commercial-revenue/traces": { truncated: false, items: [] },
      "/exploration/map": map,
      "/exploration/contact-preparations": {
        truncated: false,
        preparations: [
          {
            companyId: "company-0",
            linkId: "link",
            preparationId: "preparation-mobile",
            methodId: "method-0",
            stageVersion: 5,
            channelType: "EMAIL",
            recipientLabel:
              "Responsable de operaciones y coordinación de instalaciones",
            subject:
              "Coordinación de instalaciones y documentación de excepciones",
            messageText: explanation,
            rationale: explanation,
            evidenceRefs: [],
            recordedAt,
            sendAuthorized: false,
          },
        ],
      },
      "/exploration/contact-attempts": { truncated: false, attempts: [] },
      "/exploration/contact-replies": { truncated: false, replies: [] },
      "/exploration/contact-crm-outcomes": { truncated: false, outcomes: [] },
      "/exploration/contact-cadence": { truncated: false, candidates: [] },
      [`/cycles/${cycle}/commercial-funnel`]: {
        schemaVersion: "1",
        funnel: {
          cycle_id: cycle,
          contacted_unique_prospects: 12,
          contacted_status: "OBSERVED",
          conversations: 2,
          conversations_status: "OBSERVED",
          positive_responses: 1,
          positive_responses_status: "OBSERVED",
          conversation_conversion: 2 / 12,
          conversation_conversion_status: "UNKNOWN_INBOUND_COVERAGE",
          positive_conversion: 1 / 2,
          positive_conversion_status: "OBSERVED",
          replies_observed: 2,
          replies_evidence: "ENGINE_REPLY_LEDGER_OBSERVED",
          interpreted_replies: 2,
          provider_accepted_send_events: 12,
          delivery_evidence: "PROVIDER_ACCEPTED_NOT_INBOX_DELIVERY",
          actionable_bottleneck: "ADVANCE_POSITIVE_CONVERSATIONS",
          funnel_scope: "ENGINE_OUTBOUND_ONLY",
          inbound_coverage_status: "COMPLETE",
          email_channel_approved: false,
          email_grant_current: false,
          new_email_companies: 1,
          new_email_drafts: 0,
          qualified_companies: 0,
          channels: ["EMAIL", "WHATSAPP", "LINKEDIN"].map((channel) => ({
            channel,
            companies: 4,
            recorded_conversations: 1,
            interested_companies: 0,
          })),
        },
      },
    }
    const value = responses[path]
    return value === undefined
      ? route.fulfill({ status: 503, json: { code: "SYNTHETIC_UNAVAILABLE" } })
      : route.fulfill({ json: value })
  })
  return mutations
}

async function screenshot(page: Page, name: string) {
  await mkdir("/tmp/brunova-acquisition-mobile-evidence", { recursive: true })
  await page.screenshot({
    path: `/tmp/brunova-acquisition-mobile-evidence/${name}.png`,
    fullPage: true,
  })
}

async function expectFits(page: Page) {
  const overflow = await page.evaluate(() => ({
    width: innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    offenders: [...document.querySelectorAll(".acq *, .acq-dialog[open] *")]
      .filter((element) => {
        const r = element.getBoundingClientRect()
        return (
          r.width > 0 &&
          (r.left < -1 || r.right > innerWidth + 1) &&
          !element.closest(".acq-tabs, .acq-funnel-channels, .acq-zoom-path")
        )
      })
      .slice(0, 8)
      .map((element) => ({
        tag: element.tagName,
        cls: element.className,
        text: element.textContent?.slice(0, 80),
        box: element.getBoundingClientRect().toJSON(),
        wrapping: getComputedStyle(element).overflowWrap,
        whiteSpace: getComputedStyle(element).whiteSpace,
      })),
  }))
  expect(overflow, JSON.stringify(overflow)).toMatchObject({
    width: page.viewportSize()!.width,
    scrollWidth: page.viewportSize()!.width,
    offenders: [],
  })
}

for (const theme of ["light", "dark"]) {
  for (const viewport of [
    { width: 320, height: 740 },
    { width: 375, height: 812 },
    { width: 430, height: 932 },
    { width: 844, height: 390 },
  ]) {
    test(`Acquisition ${theme} fits ${viewport.width}x${viewport.height} with local table scroll and review dialog`, async ({
      page,
    }, info) => {
      test.skip(
        info.config.metadata.acquisitionMobileFixture !== true,
        "Requires the dedicated synthetic session fixture",
      )
      await page.setViewportSize(viewport)
      await page.addInitScript(
        (value) => localStorage.setItem("brunova-theme", value),
        theme,
      )
      const mutations = await installFixture(page)
      await page.goto("/es/portal/acquisition")
      await expect(
        page.getByRole("heading", { name: "Adquisición", exact: true }),
      ).toBeVisible()
      await expect(
        page.getByRole("heading", { name: "Del contacto al resultado" }),
      ).toBeVisible()
      await page
        .getByText("Explorar un escenario hipotético", { exact: true })
        .click()
      await screenshot(page, `overview-${theme}-${viewport.width}`)
      await expectFits(page)
      const calculator = page.getByLabel("Contactos hipotéticos", {
        exact: true,
      })
      expect(
        await calculator.evaluate((element) =>
          Number.parseFloat(getComputedStyle(element).fontSize),
        ),
      ).toBeGreaterThanOrEqual(16)
      if (viewport.width <= 600) {
        const trigger = page.locator(".acq-funnel-calculator > summary")
        expect((await trigger.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      }
      const channels = page.locator(".acq-funnel-channels")
      await channels.scrollIntoViewIfNeeded()
      await expect(channels).toBeVisible()
      await channels.focus()
      await expect(channels).toBeFocused()
      if (
        await channels.evaluate(
          (element) => element.scrollWidth > element.clientWidth,
        )
      ) {
        await page.keyboard.press("ArrowRight")
        await expect
          .poll(() => channels.evaluate((element) => element.scrollLeft), {
            message: JSON.stringify(
              await channels.evaluate((element) => ({
                client: element.clientWidth,
                scroll: element.scrollWidth,
                left: element.scrollLeft,
                focused: document.activeElement === element,
              })),
            ),
          })
          .toBeGreaterThan(0)
      }
      await page
        .getByRole("button", { name: "Necesita tu atención", exact: true })
        .click()
      await page
        .getByRole("button", {
          name: "Revisar evidencia y decisión",
          exact: true,
        })
        .first()
        .click()
      const dialog = page.getByRole("dialog")
      await expect(
        dialog.getByRole("heading", { name: company, exact: true }),
      ).toBeVisible()
      await screenshot(page, `detail-${theme}-${viewport.width}`)
      await expectFits(page)
      const close = dialog.getByRole("button", {
        name: "Cerrar detalle",
        exact: true,
      })
      await expect(close).toBeInViewport()
      await dialog.evaluate((element) => {
        element.scrollTop = element.scrollHeight
      })
      await expect(close).toBeInViewport()
      await close.click()
      await expect(dialog).not.toBeVisible()
      for (const label of [
        "Exploración",
        "Oportunidades",
        "Contacto",
        "Resumen",
      ]) {
        const tab = page.getByRole("button", { name: label, exact: true })
        await tab.click()
        await expect(tab).toHaveAttribute("aria-current", "page")
        if (label === "Contacto") {
          await expect(
            page.getByRole("heading", { name: `${company} 1`, exact: true }),
          ).toBeVisible()
          await page
            .getByText("Filtrar por siguiente decisión", { exact: true })
            .click()
          await page
            .getByText("Medios, tesis y trazabilidad", { exact: true })
            .first()
            .click()
          const card = page.locator(".acq-contact-card").first()
          const contrast = await card.evaluate((element) => {
            const luminance = (value: string) => {
              const components = value
                .match(/[\d.]+/g)!
                .slice(0, 3)
                .map(Number)
                .map((component) => {
                  const channel = component / 255
                  return channel <= 0.04045
                    ? channel / 12.92
                    : ((channel + 0.055) / 1.055) ** 2.4
                })
              return (
                components[0]! * 0.2126 +
                components[1]! * 0.7152 +
                components[2]! * 0.0722
              )
            }
            const ink = luminance(
              getComputedStyle(element.querySelector("h3")!).color,
            )
            const surface = luminance(getComputedStyle(element).backgroundColor)
            return (
              (Math.max(ink, surface) + 0.05) / (Math.min(ink, surface) + 0.05)
            )
          })
          expect(contrast).toBeGreaterThanOrEqual(4.5)
          await screenshot(page, `contact-${theme}-${viewport.width}`)
        }
        await expectFits(page)
      }
      expect(mutations).toEqual([])
    })
  }
}
