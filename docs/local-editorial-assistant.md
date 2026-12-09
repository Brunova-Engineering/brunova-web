# Editorial assistant API contract

Local development only; no deployment authorized. See `presence-editorial-vps.md` for verified VPS infrastructure and the deployment gate.

## Model feedback

`POST /api/local-assistant` (retained route name) accepts mode `chat|improve`, section (1..80), channel (`LinkedIn|Instagram|TikTok|Facebook|General`), context (serialized <=20000), messages (1..12, each user/assistant, <=3000 characters, last role user), and an optional stable commandId for idempotent retries. Entire request <=60000 UTF-8 bytes. Improve requires one field and rough draft (1..1200).

Fields: audience, pain, offer, differentiator, objective, priority, role, topics, voice, formats, language, cadence, cta, success, boundaries. Priority accepts Alta, Normal or Baja. Response: `{reply, model, baseline, suggestion:{field,text,reason}}`; field may be none. Text <=1200, reason <=400, reply <=6000. Structured output is validated; improvements must target exactly the requested field. A response never applies a definition automatically. Human acceptance checks the baseline and supports undo.

OpenAI Responses API uses a server-only key, configurable model (gpt-5-mini default), store:false, <=1600 output tokens, minimal reasoning and a 40-second timeout. No provider tools or autonomous publishing. Before generation the server reads canonical definitions and accepted decisions from Redis and includes at most ten recent shared turns plus the new message. Unaccepted suggestions are conversation, not approved strategy.

Production requires the existing OIDC session, MANAGE_PRESENCE, canonical same-origin and session CSRF. Local identity requires explicit preview flag, non-production runtime and loopback host. GET readiness returns configuration and CSRF only, never credentials. Ten attempts/minute, one model request at a time. Errors: 400 invalid; 401 login; 403 origin/capability/CSRF; 404 disabled local preview; 413 oversized; 429 rate limit; 502 invalid provider output/failure; 503 missing configuration/shared memory; 504 timeout. Upstream bodies and secrets are never returned.

## Shared context

`GET /api/presence-assistant/memory?section=...&channel=...` requires VIEW_PRESENCE. Returns current versioned definitions, shared turns with author/time and accepted decisions, plus CSRF. `POST` requires MANAGE_PRESENCE and CSRF, JSON <=40000 bytes, a commandId, section/channel and operation field|append|mark|import. Field writes require expectedValue; an atomic conflict returns 409. Invalid commands return 400, unavailable Redis 503. Replayed command IDs do not duplicate writes. Imports never overwrite existing shared work.

Redis keeps up to 100 shared turns and twenty decisions, no TTL. Prefix/database separate Presence from other VPS applications. Browser polls every five seconds while visible, displaying forty turns. Unsent drafts remain private in the browser; a local cache failure does not undo a successful server save. Concurrent conflicting edits preserve drafts and require review rather than silently overwriting another person's work.

## Verification

Unit tests cover UI editing, stale suggestions, async cancellation, draft preservation, provider failures and production authorization. Real local Redis tests use independent clients and a disposable unique test prefix, never VPS data. Official OpenAI documentation was used for Responses and structured output. Real provider feedback is also verified through localhost UI; this does not establish a production deployment result.

## Persistent widget and live view context

The Presence workspace owns one floating assistant surface. Views register context through a binding instead of owning separate bubbles. Opening, closing and minimizing are explicit actions; section/channel navigation does not replace the surface. Its open preference survives remounts in this browser tab via sessionStorage, separate from Redis conversation persistence. Private unsent messages remain keyed to section/channel and are restored when returning. In-flight responses from a previous scope are aborted/ignored by the UI and cannot overwrite a new view.

The context contains the current human-readable section, channel and filters, a bounded list of visible content, its total count and loading status. Sending is disabled while the view is loading. The model prioritizes current view context over older conversation and must not echo internal status codes. Navigation remains accessible above the modeless panel, including on mobile. Current implementation is verified through all eight Presence phases and channel changes, with a real model correctly recognizing the one LinkedIn draft filtered to requested changes. No production deployment is implied.
