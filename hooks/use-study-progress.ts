"use client"

import { useEffect, useState } from "react"
import { currentDay, emptyProgress, progressSchema, QUESTS, recordAnswer, recordSession, type StudyProgress } from "@/lib/study-progress"
import { writeLocalSave } from "@/lib/local-save"

export const PROGRESS_KEY = "flashquest-progress"
function readProgress() {
  const raw = localStorage.getItem(PROGRESS_KEY)
  return currentDay(raw ? progressSchema.parse(JSON.parse(raw)) : emptyProgress())
}
export function useStudyProgress() {
  const [progress, setProgress] = useState(emptyProgress)
  const [error, setError] = useState("")
  useEffect(() => {
    const load = () => {
      try { setProgress(readProgress()); setError("") }
      catch { setError("Study progress could not load. Export a backup before changing browser data.") }
    }
    load()
    window.addEventListener("study-updated", load)
    window.addEventListener("storage", load)
    window.addEventListener("focus", load)
    const timer = window.setInterval(load, 60000)
    return () => {
      window.removeEventListener("study-updated", load)
      window.removeEventListener("storage", load)
      window.removeEventListener("focus", load)
      clearInterval(timer)
    }
  }, [])
  const update = (change: (p: StudyProgress) => StudyProgress, bonus = 0) => {
    try {
      const p = change(readProgress())
      const values: Record<string, string> = { [PROGRESS_KEY]: JSON.stringify(p) }
      if (bonus) {
        const coins = Number(localStorage.getItem("flashquest-coins") || 0)
        if (!Number.isSafeInteger(coins) || coins < 0) throw new Error("Invalid coins")
        values["flashquest-coins"] = String(coins + bonus)
      }
      writeLocalSave(values)
      setProgress(p)
      setError("")
      window.dispatchEvent(new Event("study-updated"))
      window.dispatchEvent(new Event("coins-updated"))
      return true
    } catch {
      setError("Progress could not save. Your browser may be out of storage space.")
      return false
    }
  }
  const claimQuest = (id: string) => {
    const quest = QUESTS.find(q => q.id === id)
    if (!quest) return false
    try {
      const p = readProgress()
      if (p.daily.claimed.includes(id) || p.daily[quest.field] < quest.target) return false
      return update(current => ({ ...current, daily: { ...current.daily, claimed: [...current.daily.claimed, id] } }), quest.reward)
    } catch { setError("Quest reward could not save."); return false }
  }
  return {
    progress, error, claimQuest,
    answer: (correct: boolean) => update(p => recordAnswer(p, correct)),
    finish: (id: string, correct: number, total: number, boss = false) => update(p => recordSession(p, id, correct, total, boss), boss ? 25 : 0),
  }
}

