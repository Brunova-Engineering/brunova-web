# Presence editorial assistant: existing VPS integration

Local development only until Jorge explicitly authorizes deployment. No push to main: current CI deploys main automatically.

## Verified infrastructure, 2026-12-09

- Host 69.48.202.231 runs Brunova web, Portal Backend and Presence Engine in Docker.
- Existing Redis is `sightbridge-agent-redis-1`, Redis 7, private on `sightbridge-agent_default`. AOF is enabled, last write status OK, persistent volume `sightbridge-agent_redis_data`; eviction policy `noeviction`. Current Sightbridge data is in database 0.
- Reuse this Redis on database 15 and fixed prefix `brunova:presence:editorial:v1`. A separate internal network connects only web and Redis, not the Sightbridge database or other services. No port is published. Database/prefix separation is application-level isolation, not a separate security boundary inside Redis.
- `scripts/prepare-presence-memory.sh --check` is read-only. `--apply` creates the dedicated internal network and adds a private alias to the existing Redis container. It never recreates Redis, removes its volume, changes persistence, flushes keys or changes existing app configuration. This preparation is wired into the deployment script, which has NOT been executed for this change.

## Runtime and authentication

Set runtime OPENAI_API_KEY, OPENAI_MODEL, PRESENCE_REDIS_URL and PRESENCE_REDIS_PREFIX in the existing ignored VPS `.env` at the authorized deployment step. Preserve Jorge's only saved local OpenAI key in `.env.local`; never overwrite/delete it or put it in an image. `.dockerignore` excludes all local env files and the private review snapshot. Runtime env injection follows the current Compose deployment.

Production uses the existing Portal OIDC session. Reads require VIEW_PRESENCE, changes and conversations MANAGE_PRESENCE, same-origin and the session CSRF token. Caller identity is derived from the verified session, never from the request body. Local preview is available only outside NODE_ENV=production with an explicit preview flag and loopback request host. Production cannot activate the synthetic local identity by setting the preview flag.

GET/POST `/api/presence-assistant/memory` read and update a fixed Brunova workspace, keyed by section/channel. Redis stores current definitions, accepted changes, authors, timestamps and up to 100 shared turns. Mutations use command IDs and atomic compare-and-swap; conflicting field edits return 409 and preserve the user's draft. Appending simultaneous conversations merges, it never replaces the full history. Replaying a command is idempotent. No memory TTL: this is persisted editorial work, not a disposable cache. Private unsent drafts stay browser-local.

POST `/api/local-assistant` is the existing preview endpoint, now authenticated in production as well. It reads canonical memory before model generation, stores successful chat turns on the server, and accepts explicit improvement mode for one field. Fields are never applied by the model itself. Provider storage is disabled. On Redis failure the API fails closed instead of claiming shared memory was saved. The browser polls every five seconds while visible; another authorized device receives the same history and definitions. Current local testing uses a separate Redis on 127.0.0.1:16380, DB15 and a distinct local prefix; no test data is written to VPS Redis.

## Deploy gate

Unit/UI and local Redis checks must pass, production image must compile with local preview disabled, and authorization/CSRF denials must be verified. Only then, after Jorge explicitly says to deploy, configure runtime values, execute the existing deployment pipeline and verify from both real authorized sessions. Cross-device production behavior is not claimed verified before this gate.
