import { MAX_BACKUP_BYTES, MAX_SAVE_CHARACTERS, decodeImage } from "./image-validation"
import { z } from "zod"
import { progressSchema } from "./study-progress"
import { setsSchema, validationMessage } from "./validation"
import { AVATARS, BACKGROUNDS, PETS, GAMES } from "./data"
import { writeLocalSave } from "./local-save"

const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)
const list = z.array(z.string().max(100)).max(1000).refine(values => new Set(values).size === values.length, "Duplicate owned items are not allowed.")
const pets = z.array(z.object({
  id: z.string().min(1).max(100), deathTime: count,
  name: z.string().max(24).optional(), accessory: z.enum(["none", "bow", "crown", "star"]).optional(),
}).passthrough()).max(100)
export const SAVE_KEYS = [
  "flashquest-sets", "flashquest-coins", "flashquest-pets", "flashquest-shop",
  "flashquest-avatars-owned", "flashquest-avatar-current", "flashquest-owned-bgs",
  "flashquest-active-bg", "flashquest-progress",
] as const
const schemas: Record<string, z.ZodTypeAny> = {
  "flashquest-sets": setsSchema, "flashquest-pets": pets, "flashquest-shop": list,
  "flashquest-avatars-owned": list, "flashquest-owned-bgs": list, "flashquest-progress": progressSchema,
}
const backupSchema = z.object({
  app: z.literal("FlashQuest"), version: z.literal(1), exportedAt: z.string().datetime(),
  data: z.record(z.string().nullable()),
}).strict()
export type Backup = z.infer<typeof backupSchema>

export function createBackup(storage: Storage = localStorage): Backup {
  return { app: "FlashQuest", version: 1, exportedAt: new Date().toISOString(),
    data: Object.fromEntries(SAVE_KEYS.map(key => [key, storage.getItem(key)])) }
}
function validateBackup(raw: string): Backup {
  if (raw.length > MAX_BACKUP_BYTES) throw new Error("Choose a backup smaller than 8 MB.")
  const backup = backupSchema.parse(JSON.parse(raw))
  if (Object.keys(backup.data).length !== SAVE_KEYS.length || SAVE_KEYS.some(key => !(key in backup.data))) {
    throw new Error("This backup is missing save data or uses an unsupported format.")
  }
  for (const key of SAVE_KEYS) {
    const value = backup.data[key]
    if (value === null) continue
    if (key === "flashquest-coins") {
      if (!/^\d+$/.test(value)) throw new Error("Invalid coin balance.")
      count.parse(Number(value))
    } else if (schemas[key]) backup.data[key] = JSON.stringify(schemas[key].parse(JSON.parse(value)))
    else z.string().min(1).max(100).parse(value)
  }
  const owned = (key: string, defaults: string[]) => backup.data[key] === null ? defaults : JSON.parse(backup.data[key]!) as string[]
  const checkCatalog = (ids: string[], catalog: { id: string }[], label: string) => {
    if (ids.some(id => !catalog.some(item => item.id === id))) throw new Error(`This backup contains an unknown ${label}.`)
  }
  const avatars = owned("flashquest-avatars-owned", ["default"])
  const backgrounds = owned("flashquest-owned-bgs", ["default"])
  checkCatalog(avatars, AVATARS, "avatar")
  checkCatalog(backgrounds, BACKGROUNDS, "background")
  checkCatalog(owned("flashquest-shop", []), GAMES, "game")
  if (!avatars.includes(backup.data["flashquest-avatar-current"] ?? "default")) throw new Error("The equipped avatar must be owned.")
  if (!backgrounds.includes(backup.data["flashquest-active-bg"] ?? "default")) throw new Error("The equipped background must be owned.")
  const pets = JSON.parse(backup.data["flashquest-pets"] || "[]") as { id: string }[]
  checkCatalog(pets.map(pet => pet.id), PETS, "pet")
  if (new Set(pets.map(pet => pet.id)).size !== pets.length) throw new Error("Duplicate pets are not allowed.")
  if (Object.values(backup.data).reduce((sum, value) => sum + (value?.length || 0), 0) > MAX_SAVE_CHARACTERS) {
    throw new Error("This backup contains too much data for device storage. Reduce text or images before importing.")
  }
  return backup
}
export function parseBackup(raw: string): Backup {
  try { return validateBackup(raw) }
  catch (error) {
    if (error instanceof SyntaxError) throw new Error("This file is not valid backup JSON. Nothing was changed.")
    throw new Error(validationMessage(error))
  }
}
// Decode sequentially to avoid allocating many images at once during import.
export async function checkBackupImages(backup: Backup): Promise<void> {
  const sets = setsSchema.parse(JSON.parse(backup.data["flashquest-sets"] || "[]"))
  const checked = new Set<string>()
  for (const set of sets) for (const card of set.cards) {
    if (card.image && !checked.has(card.image)) {
      await decodeImage(card.image)
      checked.add(card.image)
    }
  }
}
export function restoreBackup(backup: Backup, storage: Storage = localStorage) {
  const validated = parseBackup(JSON.stringify(backup))
  writeLocalSave(validated.data, storage)
}
export function downloadBackup(backup: Backup, prefix = "flashquest-backup") {
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }))
  const link = document.createElement("a")
  link.href = url
  link.download = prefix + "-" + backup.exportedAt.slice(0, 10) + ".json"
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

