export { cn } from "cn"

/**
 * Returns a safe in-app path from the `?next=` query parameter, or "/".
 * Used after login/signup so the RequireAuth redirect is preserved.
 */
export function getPostAuthPath(): string {
  if (typeof window === "undefined") {
    return "/"
  }

  const next = new URLSearchParams(window.location.search).get("next")

  if (!next || !next.startsWith("/") || next.startsWith("//")) {
    return "/"
  }

  return next
}
