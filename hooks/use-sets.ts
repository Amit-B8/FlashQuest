"use client"

import { useState, useEffect } from "react"

import { setsSchema, validationMessage, type Flashcard, type FlashcardSet } from "@/lib/validation"
export type { Flashcard, FlashcardSet } from "@/lib/validation"

// --- 1. DEFINE THE DEFAULT SET HERE ---
const DEFAULT_SET: FlashcardSet = {
  id: "demo-set",
  name: "🚀 Start Here: Demo",
  cards: [
    { question: "What is Iron Man's real name?", answer: "Tony Stark" },
    { question: "What is the name of the basketball team in Illinois?", answer: "Chicago Bulls" },
    { question: "What is 12 x 12?", answer: "144" },
    { question: "What is the chemical formula for water?", answer: "H2O" },
    { question: "What is the capital of France?", answer: "Paris" }
  ]
}

const KEY = "flashquest-sets"
const EVENT = "flashquest-sets-updated"
export function useSets() {
  const [sets, setSets] = useState<FlashcardSet[]>([])
  const [error, setError] = useState("")
  useEffect(() => {
    const load = () => {
      try {
        const stored = localStorage.getItem(KEY)
        const parsed = setsSchema.parse(stored ? JSON.parse(stored) : [DEFAULT_SET])
        const serialized = JSON.stringify(parsed)
        // Persist IDs for legacy cards once, so edits keep the same identity.
        if (serialized !== stored) localStorage.setItem(KEY, serialized)
        setSets(parsed)
        setError("")
      } catch (error) {
        setError("Sets could not load: " + validationMessage(error) + " Export a backup before changing browser data.")
      }
    }
    load()
    window.addEventListener(EVENT, load)
    window.addEventListener("storage", load)
    return () => { window.removeEventListener(EVENT, load); window.removeEventListener("storage", load) }
  }, [])

  const changeSets = (change: (latest: FlashcardSet[]) => FlashcardSet[]) => {
    const latest = setsSchema.parse(JSON.parse(localStorage.getItem(KEY) || "[]"))
    const validated = setsSchema.parse(change(latest))
    // Storage first: validation/quota failures must not replace the displayed save.
    localStorage.setItem(KEY, JSON.stringify(validated))
    setSets(validated)
    setError("")
    window.dispatchEvent(new Event(EVENT))
  }
  const addSet = (set: FlashcardSet) => changeSets(latest => [...latest, set])
  const toggleFavorite = (id: string) => changeSets(latest => latest.map(s => s.id === id ? { ...s, favorite: !s.favorite } : s))
  const removeSet = (id: string) => changeSets(latest => latest.filter(s => s.id !== id))
  const renameSet = (id: string, name: string) => changeSets(latest => latest.map(s => s.id === id ? { ...s, name } : s))
  const addCardToSet = (id: string, card: Flashcard) => changeSets(latest => latest.map(s => s.id === id ? { ...s, cards: [...s.cards, card] } : s))
  const updateCard = (id: string, index: number, card: Flashcard) => changeSets(latest => latest.map(s => s.id === id ? {
    ...s, cards: s.cards.map((original, i) => i === index ? { ...card, id: original.id } : original),
  } : s))
  const deleteCard = (id: string, index: number) => changeSets(latest => latest.map(s => s.id === id ? {
    ...s, cards: s.cards.filter((_, i) => i !== index),
  } : s))
  return { sets, error, toggleFavorite, addSet, removeSet, renameSet, addCardToSet, updateCard, deleteCard }
}
