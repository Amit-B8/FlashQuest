"use client"
import { useAccountData } from "@/components/account-data-provider"
import type { Flashcard, FlashcardSet } from "@/lib/account-data"
export type { Flashcard, FlashcardSet } from "@/lib/account-data"

export function useSets() {
  const { data, dispatch } = useAccountData()
  return {
    sets: data.sets,
    addSet: (set: FlashcardSet) => dispatch({ type: "add-set", set }),
    removeSet: (id: string) => dispatch({ type: "remove-set", id }),
    renameSet: (id: string, name: string) => dispatch({ type: "rename-set", id, name }),
    addCardToSet: (id: string, card: Flashcard) => dispatch({ type: "add-card", id, card }),
    updateCard: (id: string, index: number, card: Flashcard, original?: Flashcard) => {
      const before = original ?? data.sets.find(s => s.id === id)?.cards[index]
      return before ? dispatch({ type: "edit-card", id, index, before, card }) : false
    },
    deleteCard: (id: string, index: number) => {
      const before = data.sets.find(s => s.id === id)?.cards[index]
      return before ? dispatch({ type: "edit-card", id, index, before }) : false
    },
  }
}
