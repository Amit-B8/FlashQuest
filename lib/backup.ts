import { z } from "zod"
import { progressSchema } from "./study-progress"
import { writeLocalSave } from "./local-save"

const text = z.string().max(20000)
const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)
const list = z.array(z.string().max(100)).max(1000)
const card = z.object({ question: text, answer: text, image: z.string().max(1000000).optional() })
const sets = z.array(z.object({ id: z.string().min(1).max(200), name: text, favorite: z.boolean().optional(), cards: z.array(card).max(10000) })).max(1000)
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
  "flashquest-sets": sets, "flashquest-pets": pets, "flashquest-shop": list,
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
export function parseBackup(raw: string): Backup {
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
    } else if (schemas[key]) schemas[key].parse(JSON.parse(value))
    else z.string().min(1).max(100).parse(value)
  }
  return backup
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

