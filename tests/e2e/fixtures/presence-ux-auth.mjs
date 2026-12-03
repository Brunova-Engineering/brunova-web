// Isolated browser-fixture authentication; never loaded by the deployed app.
import { createServer } from "node:http"

createServer((request, response) => {
  response.setHeader("content-type", "application/json")
  response.setHeader("cache-control", "no-store")
  if (request.url === "/health") {
    response.end(JSON.stringify({ fixture: true }))
    return
  }
  const cookie = request.headers.cookie || ""
  const allowed = ["presence-browser-fixture", "presence-readonly-fixture"]
  const token = cookie.split("=").at(-1)
  if (
    request.url === "/api/acquisition/v1/auth/session" &&
    allowed.includes(token)
  ) {
    response.end(
      JSON.stringify({
        authenticated: true,
        actor: {
          email: "review-fixture@example.invalid",
          capabilities:
            token === "presence-readonly-fixture"
              ? ["VIEW_PRESENCE"]
              : ["VIEW_PRESENCE", "MANAGE_PRESENCE"],
        },
        csrfToken: "presence-ux-csrf-fixture",
        expiresAt: "2099-01-01T00:00:00Z",
      }),
    )
    return
  }
  response.writeHead(401)
  response.end(JSON.stringify({ authenticated: false }))
}).listen(3293, "127.0.0.1", () =>
  process.stdout.write("Synthetic UX session on 3293\n"),
)
