"use client"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { BackupPanel } from "@/components/backup-panel"
import { useStudyProgress } from "@/hooks/use-study-progress"
import { useSets } from "@/hooks/use-sets"
import { ACHIEVEMENTS, dayKey } from "@/lib/study-progress"

export function ProgressScreen({ onBack }: { onBack: () => void }) {
  const { progress: p, error } = useStudyProgress()
  const { sets } = useSets()
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  const streak = [dayKey(), dayKey(yesterday)].includes(p.lastStudyDay) ? p.streak : 0
  const level = Math.floor(p.xp / 100) + 1
  return <div className="p-4 sm:p-6 space-y-6 text-slate-900">
    <Button variant="outline" onClick={onBack}>Back to Home</Button>
    <header className="rounded-xl bg-white p-5">
      <p className="text-sm font-semibold text-purple-600">YOUR ADVENTURE</p>
      <h1 className="text-3xl font-bold">Study progress</h1>
      <p className="mt-2 text-slate-600">New stats start with this update. Your existing sets and rewards are kept.</p>
    </header>
    {error && <p role="alert" className="bg-white p-4 text-red-700">{error}</p>}
    <Card className="p-5 bg-purple-700 text-white">
      <h2 className="text-2xl font-bold">Level {level}</h2>
      <p>{p.xp} XP earned · {100 - p.xp % 100} XP to level {level + 1}</p>
      <progress aria-label="Experience toward next level" value={p.xp % 100} max={100} className="w-full mt-3 accent-yellow-300" />
      <p className="text-sm mt-2">10 XP per correct card, 2 for a missed card, 20 per completed round.</p>
    </Card>
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {[["Cards studied", p.answers], ["Accuracy", p.answers ? Math.round(p.correct / p.answers * 100) + "%" : "—"], ["Rounds finished", p.sessions], ["Day streak", streak]].map(([label, value]) =>
        <Card key={label} className="p-4 bg-white"><p className="text-sm text-slate-500">{label}</p><p className="text-3xl font-bold">{value}</p></Card>)}
    </div>
    <section>
      <h2 className="text-xl font-bold mb-3">Achievements</h2>
      <div className="grid sm:grid-cols-2 gap-3">
        {ACHIEVEMENTS.map(badge => {
          const value = Math.min(p[badge.field], badge.target)
          const unlocked = value >= badge.target
          return <Card key={badge.title} className={"p-4 " + (unlocked ? "bg-amber-50 border-amber-300" : "bg-white")}>
            <h3 className="font-bold"><span aria-hidden="true">{badge.icon}</span> {badge.title}</h3>
            <p className="text-sm text-slate-600">{badge.description}</p>
            <p className="text-sm font-semibold mt-2">{unlocked ? "Unlocked!" : value + " / " + badge.target}</p>
          </Card>
        })}
      </div>
    </section>
    <Card className="p-5 bg-white">
      <h2 className="text-xl font-bold mb-3">Personal bests</h2>
      <p className="text-sm text-slate-500 mb-3">Best completed-round accuracy for each set, across study modes.</p>
      {sets.length ? sets.map(set => <div key={set.id} className="flex justify-between gap-4 py-2 border-t">
        <span className="break-words min-w-0">{set.name}</span><strong className="shrink-0">{p.best[set.id] === undefined ? "Not played" : p.best[set.id] + "%"}</strong>
      </div>) : <p>Create a set to start tracking personal bests.</p>}
    </Card>
    <BackupPanel />
  </div>
}

