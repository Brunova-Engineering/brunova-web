# Architecture

The public site is a Next.js application packaged as a standalone Docker image. Docker Compose runs it on a loopback-bound port behind an HTTPS Nginx proxy. The authenticated Portal contains an Acquisition workspace whose UI reads Engine state and sends Management decisions through an API boundary. Contact delivery uses an n8n webhook when configured.

Management Overview consumes the additive `candidateOutbound` readback from Discovery v1. Its commercial section shows the candidate C.7 seven-day sends, attributed replies and interpreted positive interest, while preserving explicit uncertainty about inbox delivery and unattributed replies. The older Account controlled-effect metrics no longer masquerade as the candidate outreach funnel; an older Backend without `candidateOutbound` shows unavailable measurement rather than legacy counts.

Contacto presents Engine-backed preparation, send, reply interpretation and CRM receipt state. The executive card shows the original reply and exact HubSpot receipt outcome alongside its status; expanded evidence retains the full provenance context. Status and next-decision filters operate on the same bounded projections.

Exploration, Opportunities, and Attention show counts beside market filters from the currently loaded map projection, deduplicating reconciled company identities across lead nodes. Attention reason counts follow the selected market; company tag counts follow the selected branch and other active tags. These are counts of recorded, loaded items, not proof of exhaustive market coverage.

The Acquisition system status contains a compact Management control for exact C.7 effect grants. The modal records an effect, provider identity, bounded expiry and reason through the portal API; it does not send a message. A guarded localhost preview reuses the control with publishing disabled.


## Evidence

- `docs/operations/PRODUCTION_DEPLOYMENT.md`
- `README.md`
- `Dockerfile`
- `docker-compose.yml`
- `components/acquisition/portal.tsx`
- `components/acquisition/contact-workspace.tsx`
- `lib/acquisition-contact-view.ts`
- `docs/qa/INCREMENT_7EC4_MANAGEMENT_WORKFLOWS.md`

The Acquisition exploration map keeps a sticky company profile while the selected six-level path changes. Company dispositions are explicit and versioned at LINK, CHAIN, or GLOBAL scope; scoped discard/reopen commands include a required reason and CSRF token. The profile separates selected-link role/evidence from consolidated company fields and other-link references, and marks conflicting merged field values as provisional with their sources.

Presence and Acquisition share a persistent execution menu in the branded workspace header (PR #94, 2026-12-05). Each engine keeps ownership of its existing permission-checked command and truthful execution state; Acquisition mounts the controller across tabs while conditionally rendering its detailed system view. Presence approval now uses an explicit account/time preview and a distinct human-only approve-and-schedule command. The always-on Presence service owns the durable publishing queue and provider readback receipts; the portal shows schedule/result/cancellation and never asks the operator to download a package or paste a publication URL. Existing editorial approvals require new review and are never auto-enqueued. Live social authorization remains a separate prerequisite; missing grants and TikTok eligibility are shown as blockers. Evidence: `components/layout/engine-header-control.tsx`, `tests/unit/engine-header-control.test.tsx`, `tests/e2e/engine-header.config.ts`.
