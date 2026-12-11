# Brunia operations console

The authenticated Portal route `/api/brunia/v1/operations` is the only browser
entry point. It checks `VIEW_BRUNIA` for reads, `MANAGE_BRUNIA` plus same-origin
and session CSRF for writes, and replaces any browser-supplied actor with the
verified Portal identity. The Next.js server sends the Store and admin keys to
the private Brunia Store. Keys never reach the browser.

On Brunova_latest, the public `/_brunia_store/internal/ai/admin` route remains
blocked. The web container reaches the Store through a host-only Nginx listener
on the Docker bridge (`deploy/nginx-brunia-ops-bridge.conf`). The listener is
limited to `/internal/ai/admin`, bound to the bridge address, and still requires
both Store keys. The web `.env` sets `BRUNIA_STORE_URL` to
`http://host.docker.internal:18083`; Compose resolves that name to the host
gateway (currently `172.17.0.1`, while the Compose bridge is `172.18.0.1`).
The listener binds both private addresses and allows requests only from the
Compose subnet. Recheck Docker's gateway and subnet before reinstalling this
Nginx file if the Compose network is recreated.

Before a release, back up `brunia_ai_accounts`, `brunia_ai_policy`, and
`brunia_ai_events`; apply Store migrations in one transaction, then update and
restart `brunia-store`. Verify `/healthz` and an authenticated admin read before
deploying the web revision. Verify the Portal route from a real authorized
session after deployment. An unauthenticated read must return 401 and a
cross-origin write must return 403.
