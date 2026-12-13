"use client"

import { useRef, useState } from "react"
import { useSets, type Flashcard, type FlashcardSet } from "@/hooks/use-sets"
import { useStudyProgress } from "@/hooks/use-study-progress"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"

type Battle = { set: FlashcardSet; cards: Flashcard[]; index: number; hits: number; misses: number; target: number }
export function BossBattle({ onBack }: { onBack: () => void }) {
  const { sets } = useSets()
  const study = useStudyProgress()
  const [battle, setBattle] = useState<Battle | null>(null)
  const [input, setInput] = useState("")
  const [feedback, setFeedback] = useState<"correct" | "wrong" | null>(null)
  const [finished, setFinished] = useState(false)
  const [saved, setSaved] = useState(false)
  const locked = useRef(false)
  const finishing = useRef(false)
  const start = (set: FlashcardSet) => {
    const cards = [...set.cards]
    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[cards[i], cards[j]] = [cards[j], cards[i]]
    }
    cards.splice(10)
    setBattle({ set, cards, index: 0, hits: 0, misses: 0, target: Math.ceil(cards.length * .7) })
    setFinished(false); setSaved(false); setFeedback(null); setInput("")
    locked.current = false; finishing.current = false
  }
  const answer = (skip = false) => {
    if (!battle || locked.current || (!skip && !input.trim())) return
    locked.current = true
    const correct = !skip && input.trim().toLocaleLowerCase() === battle.cards[battle.index].answer.trim().toLocaleLowerCase()
    study.answer(correct)
    setBattle({ ...battle, hits: battle.hits + Number(correct), misses: battle.misses + Number(!correct) })
    setFeedback(correct ? "correct" : "wrong")
  }
  const finish = () => {
    if (!battle || finishing.current) return
    finishing.current = true
    const success = study.finish(battle.set.id, battle.hits, battle.hits + battle.misses, battle.hits >= battle.target)
    setSaved(success)
    setFinished(true)
    if (!success) finishing.current = false
  }
  const next = () => {
    if (!battle || !feedback) return
    if (battle.hits >= battle.target || battle.misses >= 3 || battle.index === battle.cards.length - 1) { finish(); return }
    setBattle({ ...battle, index: battle.index + 1 })
    setInput(""); setFeedback(null); locked.current = false
  }
  const won = !!battle && battle.hits >= battle.target
  return <div className="p-4 sm:p-6 space-y-5 text-slate-900">
    <Button variant="outline" onClick={() => {
      if (!battle || finished || confirm("Leave this battle? Answered cards keep their XP, but you won't earn a victory bonus.")) onBack()
    }}>Back to Home</Button>
    <header className="rounded-2xl bg-slate-900 text-white p-6">
      <p className="text-amber-300 font-semibold">THE KNOWLEDGE KEEP</p>
      <h1 className="text-3xl font-bold">Flashcard boss battle</h1>
      <p className="mt-2 text-slate-200">Face the Book Dragon with your own flashcards. No ticket needed.</p>
    </header>
    {study.error && <p role="alert" className="bg-white p-3 text-red-700">{study.error}</p>}
    {!battle ? <>
      <Card className="bg-white p-5">
        <h2 className="text-xl font-bold">How to play</h2>
        <p className="mt-2">Bring a set with at least 5 cards. Up to 10 random cards are selected. Land hits on 70% of them before losing 3 hearts. Each question gets one attempt; spelling matters, capitalization does not.</p>
        <p className="mt-2 font-semibold text-purple-700">Victory: 25 coins + 50 bonus XP, plus your regular study XP.</p>
      </Card>
      <div className="grid gap-3">
        {sets.map(set => <Card key={set.id} className="bg-white p-4 flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="font-bold break-words">{set.name}</h2><p className="text-sm text-slate-500">{set.cards.length} cards{set.cards.length < 5 ? " · Add at least 5 to enter" : ""}</p></div>
          <Button disabled={set.cards.length < 5} onClick={() => start(set)}>Battle</Button>
        </Card>)}
        {!sets.length && <p className="bg-white rounded-xl p-5">Create a set with at least 5 cards to challenge the dragon.</p>}
      </div>
    </> : finished ? <Card className="bg-white p-6 text-center space-y-4">
      <div className="text-6xl" aria-hidden="true">{won ? "🏆" : "🐉"}</div>
      <h2 className="text-3xl font-bold">{won ? "Dragon defeated!" : "The dragon wins this round"}</h2>
      <p>{battle.hits} hits · {battle.misses} misses</p>
      <p>{saved ? won ? "25 coins and 50 bonus XP saved!" : "Your study XP is saved. Keep practicing and try again!" : "Results haven't saved yet."}</p>
      {!saved && <Button onClick={finish}>Retry saving results</Button>}
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={() => start(battle.set)}>Battle again</Button>
        <Button variant="outline" onClick={() => setBattle(null)}>Choose another set</Button>
      </div>
    </Card> : <>
      <Card className="p-5 bg-white">
        <div className="flex items-center gap-4">
          <span className="text-6xl" aria-hidden="true">🐉</span>
          <div className="flex-1"><h2 className="text-xl font-bold">Book Dragon</h2><p>{Math.max(0, battle.target - battle.hits)} hits remaining</p>
            <progress aria-label="Dragon health" value={Math.max(0, battle.target - battle.hits)} max={battle.target} className="w-full accent-purple-600" />
          </div>
        </div>
        <p className="mt-3 font-semibold" aria-label={(3 - battle.misses) + " hearts remaining"}>{"❤️".repeat(3 - battle.misses)}{"🖤".repeat(battle.misses)}</p>
      </Card>
      <Card className="p-5 sm:p-8 bg-white space-y-4">
        <p className="text-sm text-slate-500">Card {battle.index + 1} of {battle.cards.length} · {battle.set.name}</p>
        {battle.cards[battle.index].image && <img src={battle.cards[battle.index].image} alt="Flashcard visual" className="max-h-52 max-w-full object-contain mx-auto" />}
        <h2 className="text-2xl font-bold break-words">{battle.cards[battle.index].question}</h2>
        <form onSubmit={e => { e.preventDefault(); answer() }} className="space-y-3">
          <label htmlFor="battle-answer" className="sr-only">Your answer</label>
          <Input id="battle-answer" autoFocus value={input} disabled={!!feedback} onChange={e => setInput(e.target.value)} placeholder="Type your answer..." autoComplete="off" />
          {!feedback && <div className="flex gap-2"><Button type="submit" disabled={!input.trim()}>Attack</Button><Button type="button" variant="outline" onClick={() => answer(true)}>Skip (-1 heart)</Button></div>}
        </form>
        {feedback && <div role="status" className={"rounded-lg p-4 " + (feedback === "correct" ? "bg-green-50 text-green-900" : "bg-rose-50 text-rose-900")}>
          <p className="font-bold">{feedback === "correct" ? "Direct hit!" : "Lost a heart. Keep going!"}</p>
          <p className="break-words">Answer: {battle.cards[battle.index].answer}</p>
          <Button className="mt-3" onClick={next}>{battle.hits >= battle.target || battle.misses >= 3 || battle.index === battle.cards.length - 1 ? "See results" : "Next question"}</Button>
        </div>}
      </Card>
    </>}
  </div>
}

