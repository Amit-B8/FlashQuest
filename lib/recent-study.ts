export type RecentStudy = { setId: string; mode: "flip" | "type" }
const KEY = "flashquest-recent-study"

export function readRecentStudy(): RecentStudy | null {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || "null")
    return value && typeof value.setId === "string" && (value.mode === "flip" || value.mode === "type") ? value : null
  } catch { return null }
}

export function rememberStudy(value: RecentStudy) {
  // A blocked or full browser store should never prevent starting a quiz.
  try { localStorage.setItem(KEY, JSON.stringify(value)) } catch {}
}
