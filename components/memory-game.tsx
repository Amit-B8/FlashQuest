"use client"

import { useState, useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { ArrowLeft, Trophy } from "lucide-react"
import { useCoins } from "@/hooks/use-coins"

type MemoryGameProps = {
  onBack: () => void
}

const EMOJIS = ["🎯", "🎨", "🎭", "🎪", "🎬", "🎮", "🎲", "🎸"]

export function MemoryGame({ onBack }: MemoryGameProps) {
  const { coins, addCoins } = useCoins()
  const [cards, setCards] = useState<{ id: number; emoji: string; flipped: boolean; matched: boolean }[]>([])
  const [moves, setMoves] = useState(0)
  const [gameComplete, setGameComplete] = useState(false)

  const round = useRef(0)
  const rewarded = useRef(false)
  const selected = useRef<number[]>([])
  const board = useRef(cards)
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())

  const cancelRound = () => {
    round.current++
    for (const timer of timers.current) clearTimeout(timer)
    timers.current.clear()
    selected.current = []
  }

  useEffect(() => {
    initializeGame()
    return cancelRound
  }, [])

  const initializeGame = () => {
    cancelRound()
    rewarded.current = false
    const shuffled = [...EMOJIS, ...EMOJIS]
      .sort(() => Math.random() - 0.5)
      .map((emoji, id) => ({ id, emoji, flipped: false, matched: false }))
    board.current = shuffled
    setCards(shuffled)
    setMoves(0)
    setGameComplete(false)
  }

  const leaveGame = () => {
    cancelRound()
    onBack()
  }

  const handleCardClick = (index: number) => {
    const card = board.current[index]
    if (!card || rewarded.current || selected.current.length === 2 || card.flipped || card.matched) return
    board.current = board.current.map((c, i) => i === index ? { ...c, flipped: true } : c)
    setCards(board.current)
    selected.current = [...selected.current, index]
    if (selected.current.length !== 2) return

    setMoves(value => value + 1)
    const [first, second] = selected.current
    const matched = board.current[first].emoji === board.current[second].emoji
    const roundId = round.current
    const timer = setTimeout(() => {
      timers.current.delete(timer)
      if (round.current !== roundId) return
      board.current = board.current.map((c, i) =>
        i === first || i === second ? { ...c, matched, flipped: matched } : c)
      setCards(board.current)
      selected.current = []
        if (board.current.every(c => c.matched) && !rewarded.current) {
        rewarded.current = true
        setGameComplete(true)
        addCoins(5)
      }
    }, matched ? 500 : 1000)
    timers.current.add(timer)
  }

  return (
    <div className="min-h-screen min-w-0 [overflow-wrap:anywhere] p-4 sm:p-6">
      <div className="max-w-2xl mx-auto">
        <Button variant="ghost" onClick={leaveGame} className="mb-6">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Shop
        </Button>

        <div className="flex flex-col items-start gap-4 sm:flex-row sm:justify-between sm:items-center mb-6">
          <h1 className="text-3xl font-bold">Memory Match</h1>
          <div className="min-w-0 flex flex-wrap gap-4 items-center">
            <div className="text-center">
              <p className="text-sm text-black font-bold">Moves</p>
              <p className="text-2xl font-bold">{moves}</p>
            </div>
            <Card className="px-4 py-2 bg-yellow-100 border-yellow-300">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-yellow-600" />
                <span className="font-bold text-yellow-900">{coins}</span>
              </div>
            </Card>
          </div>
        </div>

        {gameComplete && (
          <Card className="p-6 mb-6 bg-gradient-to-r from-green-100 to-emerald-100 border-green-300">
            <h2 className="text-2xl font-bold text-green-900 mb-2">You Won!</h2>
            <p className="text-green-800 mb-4">Completed in {moves} moves. +5 coins!</p>
            <Button onClick={leaveGame} className="bg-green-600 hover:bg-green-700">
              Return to Shop
            </Button>
          </Card>
        )}

        <div className="grid grid-cols-4 gap-2 sm:gap-4">
          {cards.map((card, index) => (
            <button
              type="button"
              aria-label={`Card ${index + 1} of ${cards.length}: ${card.matched ? "matched " + card.emoji : card.flipped ? "revealed " + card.emoji : "face down"}`}
              aria-disabled={card.flipped || card.matched || gameComplete}
              key={card.id}
              onClick={() => handleCardClick(index)}
              className={`rounded-xl border shadow-sm focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-700 focus-visible:ring-offset-2 aspect-square flex items-center justify-center text-2xl sm:text-4xl cursor-pointer transition-all ${
                card.flipped || card.matched
                  ? "bg-white shadow-lg"
                  : "bg-gradient-to-br from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600"
              } ${card.matched ? "opacity-50" : ""}`}
            >
              {card.flipped || card.matched ? card.emoji : "?"}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
