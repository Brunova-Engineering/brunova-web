# Presence: approval schedules publication

The review desk now shows the exact official account and Mexico City time before
“Aprobar y programar”. That command approves the current text and pending media
as one package and requests the Engine's durable schedule. The portal shows
scheduled/publishing/published/failed/uncertain/cancelled receipts, a real provider
link when confirmed, and cancellation before dispatch. Historical editorial
approvals require a new review; they never auto-publish retroactively.

Feedback remains separate and secondary. Caption or feedback editing disables
publishing; plan/account/content/slot changes require a current review. Cancelled
or definitely failed work can return to review; uncertain sends cannot be blindly
resent. The publication package download and pasted-publication-URL form have
been removed from the normal review flow.

Contract authority: brunova-presence-engine/docs/automatic-publication-contract.md.
The Portal Backend requires a verified human, same-origin CSRF and management
capability for all scheduling/reopen/cancel commands. Social credentials are never
in the browser. Generation on the Mac and actual publishing on the server have
separate lifecycles.

Local verification (2026-12-05): Node 24 typecheck and full ESLint; 307 unit tests
pass, four existing skips. Presence Playwright suite 14/14 passes with synthetic
session/data at 320/390/768/1440 px, light/dark and both languages. Approval,
account-unavailable, legacy re-review, cancellation and cancel/review/reschedule
paths are covered. Caption editor Playwright suite 17/17 passes and covers unsaved edits and feedback guards.
No real content was approved or published for these tests.

Production prerequisites: no authorized Brunova social publishing connections
were configured at implementation time. LinkedIn and Meta require owner app
setup/authorization; TikTok requires an eligible publisher for this internal use.
The UI must honestly show those blockers rather than claim a schedule. Official
provider publishing/public visibility cannot be called verified until those grants
exist and an owner approves a real piece under the new intent.
