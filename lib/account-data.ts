export type Flashcard = { question: string; answer: string; image?: string }
export type FlashcardSet = { id: string; name: string; cards: Flashcard[] }
export type PetStatus = { id: string; deathTime: number }
export type AccountData = {
  sets: FlashcardSet[]
  coins: number
  pets: PetStatus[]
  ownedAvatars: string[]
  currentAvatar: string
  ownedBackgrounds: string[]
  activeBackground: string
  unlockedGames: string[]
  imports: string[]
}

export const emptyData = (): AccountData => ({ sets: [], coins: 0, pets: [], ownedAvatars: ["default"], currentAvatar: "default", ownedBackgrounds: ["default"], activeBackground: "default", unlockedGames: [], imports: [] })
export const demoSet: FlashcardSet = { id: "demo-set", name: "🚀 Start Here: Demo", cards: [
  { question: "What is Iron Man's real name?", answer: "Tony Stark" },
  { question: "What is the name of the basketball team in Illinois?", answer: "Chicago Bulls" },
  { question: "What is 12 x 12?", answer: "144" },
  { question: "What is the chemical formula for water?", answer: "H2O" },
  { question: "What is the capital of France?", answer: "Paris" },
] }

export type Operation =
  | { type: "coins"; amount: number }
  | { type: "add-set"; set: FlashcardSet }
  | { type: "remove-set"; id: string }
  | { type: "rename-set"; id: string; name: string }
  | { type: "add-card"; id: string; card: Flashcard }
  | { type: "edit-card"; id: string; index: number; before: Flashcard; card?: Flashcard }
  | { type: "purchase"; kind: "avatar" | "background" | "game" | "pet"; id: string; cost: number; deathTime?: number }
  | { type: "equip"; kind: "avatar" | "background"; id: string }
  | { type: "lock-game"; id: string }
  | { type: "pet-care"; id: string; cost: number; now: number; revive: boolean }
  | { type: "import"; id: string; data: AccountData }

const union = (a: string[], b: string[]) => [...new Set([...a, ...b])]
export function applyOperation(data: AccountData, op: Operation): AccountData {
  switch (op.type) {
    case "coins":
      if (!Number.isSafeInteger(op.amount) || data.coins + op.amount < 0) throw new Error("Not enough coins.")
      return { ...data, coins: data.coins + op.amount }
    case "add-set": return { ...data, sets: [...data.sets.filter(s => s.id !== op.set.id), op.set] }
    case "remove-set": return { ...data, sets: data.sets.filter(s => s.id !== op.id) }
    case "rename-set": return { ...data, sets: data.sets.map(s => s.id === op.id ? { ...s, name: op.name } : s) }
    case "add-card":
    case "edit-card": {
      if (!data.sets.some(s => s.id === op.id)) throw new Error("This set was deleted on another device.")
      return { ...data, sets: data.sets.map(s => {
        if (s.id !== op.id) return s
        if (op.type === "add-card") return { ...s, cards: [...s.cards, op.card] }
        const existing = s.cards[op.index]
        // PostgreSQL JSONB can reorder object keys; compare content, not serialization.
        if (!existing || existing.question !== op.before.question || existing.answer !== op.before.answer || existing.image !== op.before.image) throw new Error("This card changed on another device. Reload it before editing again.")
        return { ...s, cards: op.card ? s.cards.map((c, i) => i === op.index ? op.card! : c) : s.cards.filter((_, i) => i !== op.index) }
      }) }
    }
    case "purchase": {
      const key = op.kind === "avatar" ? "ownedAvatars" : op.kind === "background" ? "ownedBackgrounds" : "unlockedGames"
      if (op.kind === "pet" ? data.pets.some(p => p.id === op.id) : data[key].includes(op.id)) return data
      if (op.cost < 0 || data.coins < op.cost) throw new Error("Not enough coins.")
      return op.kind === "pet"
        ? { ...data, coins: data.coins - op.cost, pets: [...data.pets, { id: op.id, deathTime: op.deathTime! }] }
        : { ...data, coins: data.coins - op.cost, [key]: [...data[key], op.id] }
    }
    case "equip": return op.kind === "avatar"
      ? { ...data, currentAvatar: data.ownedAvatars.includes(op.id) ? op.id : data.currentAvatar }
      : { ...data, activeBackground: data.ownedBackgrounds.includes(op.id) ? op.id : data.activeBackground }
    case "lock-game": return { ...data, unlockedGames: data.unlockedGames.filter(id => id !== op.id) }
    case "pet-care": {
      const pet = data.pets.find(p => p.id === op.id)
      if (!pet || (op.revive ? pet.deathTime > op.now : pet.deathTime <= op.now)) return data
      if (data.coins < op.cost) throw new Error("Not enough coins to care for this pet.")
      return { ...data, coins: data.coins - op.cost, pets: data.pets.map(p => p.id !== op.id ? p : { ...p, deathTime: op.revive ? op.now + 20 * 60 * 60 * 1000 : p.deathTime + 30 * 60 * 1000 }) }
    }
    case "import": {
      if (data.imports.includes(op.id)) return data
      const guest = op.data
      return { ...data,
        sets: [...data.sets, ...guest.sets.filter(s => !data.sets.some(existing => existing.id === s.id))],
        pets: [...data.pets, ...guest.pets.filter(p => !data.pets.some(existing => existing.id === p.id))],
        coins: Math.max(data.coins, guest.coins),
        ownedAvatars: union(data.ownedAvatars, guest.ownedAvatars),
        ownedBackgrounds: union(data.ownedBackgrounds, guest.ownedBackgrounds),
        unlockedGames: union(data.unlockedGames, guest.unlockedGames),
        currentAvatar: data.currentAvatar === "default" ? guest.currentAvatar : data.currentAvatar,
        activeBackground: data.activeBackground === "default" ? guest.activeBackground : data.activeBackground,
        imports: [...data.imports, op.id],
      }
    }
  }
}

export const guestKeys = { sets: "flashquest-sets", coins: "flashquest-coins", pets: "flashquest-pets", ownedAvatars: "flashquest-avatars-owned", currentAvatar: "flashquest-avatar-current", ownedBackgrounds: "flashquest-owned-bgs", activeBackground: "flashquest-active-bg", unlockedGames: "flashquest-shop" } as const
export function readGuestData(): AccountData {
  const data = emptyData()
  for (const [field, key] of Object.entries(guestKeys)) {
    const raw = localStorage.getItem(key)
    if (raw === null) continue
    const value = field === "currentAvatar" || field === "activeBackground" ? raw : JSON.parse(raw)
    const expected = data[field as keyof typeof guestKeys]
    if (Array.isArray(expected) ? !Array.isArray(value) : typeof value !== typeof expected) throw new Error("Saved guest data could not be read. Your original data has been kept.")
    Object.assign(data, { [field]: value })
  }
  if (!Number.isSafeInteger(data.coins) || data.coins < 0) throw new Error("Saved guest coins are invalid. Your original data has been kept.")
  return data
}
export function writeGuestData(data: AccountData) {
  for (const [field, key] of Object.entries(guestKeys)) {
    const value = data[field as keyof typeof guestKeys]
    localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value))
  }
}
