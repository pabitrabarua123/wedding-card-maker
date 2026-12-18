export async function request<T = void>(action: string, data: object = {}): Promise<T> {
  const res = await fetch("/api/studio", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...data }),
  })
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new Error(body?.error || "Unable to complete this request. Please try again.")
  return body as T
}
export function message(error: unknown) {
  return error instanceof Error ? error.message : "Please try again."
}
export function shareUrl(slug: string, token?: string) {
  return location.origin + "/w/" + slug + (token ? "?guest=" + token : "")
}
