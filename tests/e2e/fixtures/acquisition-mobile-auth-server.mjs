import { createServer } from "node:http"

const port = Number(process.env.PRESENCE_AUTH_PORT || 3283)
createServer((request, response) => {
  response.setHeader("content-type", "application/json")
  response.setHeader("cache-control", "no-store")
  if (request.url === "/health") {
    response.end(JSON.stringify({ fixture: true }))
    return
  }
  if (
    request.method === "GET" &&
    request.url === "/api/acquisition/v1/auth/session" &&
    request.headers.cookie ===
      "__Host-brunova_portal_session=acquisition-mobile-fixture"
  ) {
    response.end(
      JSON.stringify({
        authenticated: true,
        actor: {
          email: "reviewer@example.invalid",
          capabilities: [
            "VIEW_ACQUISITION",
            "VIEW_HEALTH",
            "RECORD_ATTENTION_DISPOSITION",
          ],
        },
        csrfToken: "synthetic-mobile-csrf",
        expiresAt: "2099-01-01T00:00:00Z",
      }),
    )
    return
  }
  response.writeHead(401)
  response.end(JSON.stringify({ authenticated: false }))
}).listen(port, "127.0.0.1", () =>
  process.stdout.write(`Synthetic Acquisition session server on ${port}\n`),
)
