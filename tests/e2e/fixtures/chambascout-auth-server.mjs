import { createServer } from "node:http"
const port = Number(process.env.PRESENCE_AUTH_PORT || 3197)
const session = {
  authenticated: true,
  actor: {
    email: "mobile-fixture@example.invalid",
    capabilities: ["VIEW_CHAMBASCOUT", "MANAGE_CHAMBASCOUT"],
  },
  csrfToken: "brunia-mobile-fixture-csrf",
  expiresAt: "2099-01-01T00:00:00Z",
}
createServer((request, response) => {
  response.setHeader("content-type", "application/json")
  response.setHeader("cache-control", "no-store")
  if (request.url === "/health")
    return response.end(JSON.stringify({ fixture: true }))
  if (
    request.method === "GET" &&
    request.url === "/api/acquisition/v1/auth/session" &&
    request.headers.cookie ===
      "__Host-brunova_portal_session=brunia-mobile-fixture"
  )
    return response.end(JSON.stringify(session))
  response.writeHead(401)
  response.end(JSON.stringify({ authenticated: false }))
}).listen(port, "127.0.0.1")
