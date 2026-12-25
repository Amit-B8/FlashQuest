"use client"

import { MAX_BACKUP_BYTES } from "@/lib/image-validation"
import { useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { createBackup, downloadBackup, parseBackup, restoreBackup, checkBackupImages, type Backup } from "@/lib/backup"

export function BackupPanel() {
  const input = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<Backup | null>(null)
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const readFile = async (file?: File) => {
    if (!file) return
    setPending(null)
    setMessage("")
    setBusy(true)
    try {
      if (file.size > MAX_BACKUP_BYTES) throw new Error("Choose a backup smaller than 8 MB.")
      const backup = parseBackup(await file.text())
      await checkBackupImages(backup)
      setPending(backup)
    } catch (error) {
      setMessage(error instanceof Error && !("issues" in error) ? error.message : "This file is not a valid FlashQuest backup. Nothing was changed.")
    } finally { setBusy(false); if (input.current) input.current.value = "" }
  }
  const restore = () => {
    if (!pending) return
    try {
      downloadBackup(createBackup(), "flashquest-before-import")
      restoreBackup(pending)
      window.location.reload()
    } catch {
      setMessage("Import could not finish. Your previous save was kept. Check available browser storage and try again.")
    }
  }
  return <Card className="p-5 bg-white text-slate-900 space-y-3">
    <h2 className="text-xl font-bold">Keep your progress safe</h2>
    <p className="text-sm text-slate-600">Progress lives in this browser. Download a backup to keep it safe or transfer it to another device. This does not sync automatically.</p>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={() => {
        try { downloadBackup(createBackup()); setMessage("Backup downloaded. Keep the file somewhere safe.") }
        catch { setMessage("Your browser could not export the backup.") }
      }}>Download backup</Button>
      <Button variant="outline" disabled={busy} onClick={() => input.current?.click()}>{busy ? "Reading file..." : "Import backup"}</Button>
      <input aria-label="Choose a FlashQuest backup" ref={input} type="file" accept=".json,application/json" className="hidden" onChange={e => void readFile(e.target.files?.[0])} />
    </div>
    {pending && <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 space-y-3">
      <p className="font-semibold">Replace this device's progress?</p>
      <p className="text-sm">Backup from {new Date(pending.exportedAt).toLocaleString()} · {JSON.parse(pending.data["flashquest-sets"] || "[]").length} sets · {pending.data["flashquest-coins"] || "0"} coins.</p>
      <p className="text-sm">Sets, coins, pets, cosmetics, and study stats will be replaced, not combined. A backup of your current save will download first. Pet timers keep their original dates.</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={restore}>Replace and reload</Button>
        <Button variant="outline" onClick={() => setPending(null)}>Cancel</Button>
      </div>
    </div>}
    <p role="status" className="text-sm text-slate-700">{message}</p>
  </Card>
}

