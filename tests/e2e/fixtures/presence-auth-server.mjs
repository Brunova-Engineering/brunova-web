import { createServer } from "node:http"

const port = Number(process.env.PRESENCE_AUTH_PORT || 3193)
const session = {
  authenticated: true,
  actor: {
    email: "nat-fixture@example.invalid",
    capabilities: ["VIEW_PRESENCE", "MANAGE_PRESENCE", "VIEW_ACQUISITION"],
  },
  csrfToken: "presence-browser-csrf-fixture",
  expiresAt: "2099-01-01T00:00:00Z",
}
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
      "__Host-brunova_portal_session=presence-browser-fixture"
  ) {
    response.end(JSON.stringify(session))
    return
  }
  response.writeHead(401)
  response.end(JSON.stringify({ authenticated: false }))
}).listen(port, "127.0.0.1", () =>
  process.stdout.write(`Synthetic session server on ${port}\n`),
)
