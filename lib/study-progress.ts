import { z } from "zod"

const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)
export const progressSchema = z.object({
  answers: count, correct: count, sessions: count, perfect: count, bosses: count,
  xp: count, streak: count, bestStreak: count.default(0), lastStudyDay: z.string(),
  daily: z.object({ day: z.string(), answers: count, sessions: count, claimed: z.array(z.string()) }),
  best: z.record(z.number().min(0).max(100)),
})
export type StudyProgress = z.infer<typeof progressSchema>
export const emptyProgress = (): StudyProgress => ({
  answers: 0, correct: 0, sessions: 0, perfect: 0, bosses: 0, xp: 0, streak: 0,
  bestStreak: 0, lastStudyDay: "", daily: { day: "", answers: 0, sessions: 0, claimed: [] }, best: {},
})
export function dayKey(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-")
}
export function currentDay(progress: StudyProgress, date = new Date()): StudyProgress {
  return progress.daily.day === dayKey(date) ? progress : {
    ...progress, daily: { day: dayKey(date), answers: 0, sessions: 0, claimed: [] },
  }
}
export function recordAnswer(progress: StudyProgress, correct: boolean, date = new Date()): StudyProgress {
  const p = currentDay(progress, date)
  const yesterday = new Date(date)
  yesterday.setDate(yesterday.getDate() - 1)
  const streak = p.lastStudyDay === dayKey(date) ? p.streak : p.lastStudyDay === dayKey(yesterday) ? p.streak + 1 : 1
  return {
    ...p, answers: p.answers + 1, correct: p.correct + Number(correct), xp: p.xp + (correct ? 10 : 2),
    streak, bestStreak: Math.max(p.bestStreak, streak),
    lastStudyDay: dayKey(date), daily: { ...p.daily, answers: p.daily.answers + 1 },
  }
}
export function recordSession(progress: StudyProgress, setId: string, correct: number, total: number, boss = false): StudyProgress {
  if (total <= 0) return progress
  const p = currentDay(progress)
  const accuracy = Math.round(correct / total * 100)
  return { ...p, sessions: p.sessions + 1, perfect: p.perfect + Number(correct === total),
    bosses: p.bosses + Number(boss), xp: p.xp + 20 + (boss ? 50 : 0),
    daily: { ...p.daily, sessions: p.daily.sessions + 1 },
    best: { ...p.best, [setId]: Math.max(p.best[setId] || 0, accuracy) },
  }
}
export const QUESTS = [
  { id: "cards", title: "Warm up your brain", description: "Study 10 cards", target: 10, reward: 15, field: "answers" },
  { id: "round", title: "Finish what you started", description: "Complete a study round", target: 1, reward: 10, field: "sessions" },
  { id: "extra", title: "Go the extra mile", description: "Study 25 cards", target: 25, reward: 25, field: "answers" },
] as const
export const ACHIEVEMENTS = [
  { title: "First steps", description: "Finish your first round", field: "sessions", target: 1, icon: "🌱" },
  { title: "Perfect round", description: "Get every card right in a round", field: "perfect", target: 1, icon: "🎯" },
  { title: "Century club", description: "Answer 100 cards correctly", field: "correct", target: 100, icon: "💯" },
  { title: "On a roll", description: "Reach a 3-day study streak", field: "bestStreak", target: 3, icon: "🔥" },
  { title: "Boss slayer", description: "Win a flashcard boss battle", field: "bosses", target: 1, icon: "⚔️" },
  { title: "Study legend", description: "Finish 50 rounds", field: "sessions", target: 50, icon: "👑" },
] as const

