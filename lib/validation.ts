import { z } from "zod"

export const requiredText = z.string().max(20000, "Text must be 20,000 characters or fewer.")
  .refine(value => value.trim().length > 0, "Enter a name, question, and answer; blank text is not allowed.")
const id = z.string().min(1).max(200).refine(value => value.trim().length > 0, "IDs cannot be blank.")
export const cardSchema = z.object({
  id: id.optional(), question: requiredText, answer: requiredText,
  image: z.string().max(1000000).optional(),
})
export const setSchema = z.object({
  id, name: requiredText, favorite: z.boolean().optional(), cards: z.array(cardSchema).max(10000),
})
export const setsSchema = z.array(setSchema).max(1000).superRefine((sets, ctx) => {
  const setIds = new Set<string>()
  const cardIds = new Set<string>()
  sets.forEach((set, index) => {
    if (setIds.has(set.id)) ctx.addIssue({ code: "custom", path: [index, "id"], message: "Duplicate set IDs are not allowed." })
    setIds.add(set.id)
    set.cards.forEach((card, cardIndex) => {
      if (!card.id) return // Old saves did not have card IDs.
      if (cardIds.has(card.id)) ctx.addIssue({ code: "custom", path: [index, "cards", cardIndex, "id"], message: "Duplicate card IDs are not allowed." })
      cardIds.add(card.id)
    })
  })
}).transform(sets => {
  const used = new Set(sets.flatMap(set => set.cards.flatMap(card => card.id ? [card.id] : [])))
  return sets.map(set => ({ ...set, cards: set.cards.map(card => {
    if (card.id) return card
    let id: string
    do { id = crypto.randomUUID() } while (used.has(id))
    used.add(id)
    return { ...card, id }
  }) }))
})
export type Flashcard = z.infer<typeof cardSchema>
export type FlashcardSet = z.infer<typeof setSchema>
export function validationMessage(error: unknown): string {
  if (error instanceof z.ZodError) return error.issues[0]?.message || "Check the entered data."
  if (error instanceof Error && error.name !== "QuotaExceededError") return error.message
  return "Your changes could not save. Browser storage may be full; export a backup and free some space."
}
