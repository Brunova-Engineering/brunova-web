let csrfToken = ""
export function rememberEditorialCSRF(token: unknown) {
  if (typeof token === "string") csrfToken = token
}
export function editorialHeaders() {
  return {
    "content-type": "application/json",
    ...(csrfToken ? { "x-csrf-token": csrfToken } : {}),
  }
}
