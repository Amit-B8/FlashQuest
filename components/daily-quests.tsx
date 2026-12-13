"use client"

import { useStudyProgress } from "@/hooks/use-study-progress"
import { QUESTS } from "@/lib/study-progress"
import { Button } from "@/components/ui/button"

export function DailyQuests() {
  const { progress, claimQuest, error } = useStudyProgress()
  return <section className="w-full mb-8 rounded-2xl bg-white p-5 shadow-sm border border-purple-100 text-slate-900">
    <div className="flex flex-wrap justify-between gap-2 mb-4">
      <h2 className="text-xl font-bold">Today's quests</h2>
      <span className="text-sm text-slate-500">New quests at local midnight</span>
    </div>
    <div className="grid gap-3 sm:grid-cols-3">
      {QUESTS.map(quest => {
        const value = Math.min(progress.daily[quest.field], quest.target)
        const claimed = progress.daily.claimed.includes(quest.id)
        return <div key={quest.id} className="rounded-xl bg-purple-50 p-4 flex flex-col gap-2">
          <h3 className="font-semibold">{quest.title}</h3>
          <p className="text-sm text-slate-600">{quest.description}</p>
          <progress aria-label={quest.description} value={value} max={quest.target} className="w-full accent-purple-600" />
          <p className="text-xs text-slate-600">{value} / {quest.target}</p>
          <Button className="mt-auto" disabled={claimed || value < quest.target || !!error} onClick={() => claimQuest(quest.id)}>
            {claimed ? "Claimed!" : "Claim " + quest.reward + " coins"}
          </Button>
        </div>
      })}
    </div>
    {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}
  </section>
}

