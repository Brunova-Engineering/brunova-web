# Known-Errors

- **Status: documented, unresolved in the excerpt:** Contact delivery is intentionally disabled and fails closed pending required production configuration.
- **Status: documented as pre-existing:** One QA closure reported 19 public-site Playwright failures unrelated to its Acquisition changes; their causes and status at the surveyed head are UNKNOWN.
- **Status: pending human review:** Phase 8.2 visual review and Human Portal Acceptance were not closed in their respective documents.

## Evidence

- `docs/operations/PRODUCTION_DEPLOYMENT.md`
- `docs/qa/INCREMENT_7EC5_HUMAN_ACCEPTANCE_CLOSURE.md`
- `docs/design/PHASE_8_2_HOMEPAGE_REFINEMENT.md`

- **Resolved 2026-12-05:** Presence metadata-only video previews could remain black before the reviewer pressed play. PR #92 initializes a paused, untouched clip to its first decodable frame when metadata arrives, without autoplay/audio and without overriding a later user seek. The change passed 305 unit tests (4 skipped), typecheck and lint; production visual verification is recorded with the creative-review evidence under `output/presence-creative-2026-12-05` in the active Codex workspace.
- **Operational preference confirmed 2026-12-05:** Access the Brunova Portal and Presence using Chrome profile **Brunova** / existing Brunova Office session, not Jorge's personal profile; switch to that profile before requesting a sign-in.

- **Resolved 2026-12-05:** Presence execution controls no longer sit in a lower-page panel; Presence and Acquisition now expose them in the persistent header across tabs (PR #94). A historical STARTED acknowledgement is explicitly labelled as the last Mac request, separately from current running state (PR #95). Both deployments passed CI; authenticated production checks used Chrome profile Brunova without starting real engine runs or approving content. Evidence: `output/engine-header-2026-12-05` in the active Codex workspace.
