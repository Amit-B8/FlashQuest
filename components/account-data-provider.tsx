"use client"

import { createContext, useContext, useEffect, useRef, useState } from "react"
import { AuthModal, useAuth } from "@/components/auth-modal"
import { createClient } from "@/lib/supabase/client"
import { applyOperation, demoSet, emptyData, readGuestData, writeGuestData, type AccountData, type Operation } from "@/lib/account-data"
import { Button } from "@/components/ui/button"

type Pending = { id: string; createdAt: number; operation: Operation }
type Snapshot = { data: AccountData; revision: number }
type Context = { data: AccountData; dispatch: (operation: Operation) => boolean; syncing: boolean }
function describeSyncError(failure: unknown) {
  const details = failure as { message?: string; code?: string } | null
  const message = details?.message || "Could not connect to cloud storage. Please check your connection."
  return details?.code ? `${message} (code: ${details.code})` : message
}
const DataContext = createContext<Context | null>(null)
export function useAccountData() {
  const context = useContext(DataContext)
  if (!context) throw new Error("AccountDataProvider is required")
  return context
}

export function AccountDataProvider({ children }: { children: React.ReactNode }) {
  const { user, loading, error } = useAuth()
  if (loading) return <Loading />
  if (error) return <div role="alert" className="p-8">{error}<Button onClick={() => window.location.reload()}>Reload</Button></div>
  // Remount all game state when the account changes. Never carry one user's data into another.
  return <AccountSession key={user?.id ?? "guest"} userId={user?.id ?? null}>{children}</AccountSession>
}
function Loading() { return <div role="status" className="flex min-h-screen items-center justify-center text-slate-600">Loading your FlashQuest…</div> }

function AccountSession({ userId, children }: { userId: string | null; children: React.ReactNode }) {
  const [data, setData] = useState<AccountData>(emptyData)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [syncing, setSyncing] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const [copyStatus, setCopyStatus] = useState("")
  const errorRef = useRef(error)
  errorRef.current = error
  const retryRunning = useRef(false)
  const current = useRef(data)
  const confirmed = useRef<Snapshot>({ data: emptyData(), revision: 0 })
  const pending = useRef<Pending[]>([])
  const active = useRef(false)
  const working = useRef(false)
  const refreshVersion = useRef(0)
  const retry = useRef<() => void>(() => {})
  const pendingKey = `flashquest-pending:${userId}:`
  const lastCreatedAt = useRef(0)
  const makePending = (operation: Operation): Pending => {
    lastCreatedAt.current = Math.max(Date.now(), lastCreatedAt.current + 1)
    return { id: crypto.randomUUID(), createdAt: lastCreatedAt.current, operation }
  }
  const publish = (value: AccountData) => { current.current = value; if (active.current) setData(value) }
  // One key per operation prevents two browser tabs from overwriting each other's queue.
  const persistQueue = () => { if (userId) for (const item of pending.current) localStorage.setItem(pendingKey + item.id, JSON.stringify(item)) }
  const finishPending = () => {
    const item = pending.current[0]
    localStorage.removeItem(pendingKey + item.id)
    pending.current.shift()
  }
  const project = () => {
    let projected = confirmed.current.data
    for (const item of pending.current) {
      try { projected = applyOperation(projected, item.operation) } catch { /* The queue handles conflicts after checking server receipts. */ }
    }
    publish(projected)
  }

  const flush = async () => {
    if (!userId || working.current || !active.current) return
    const supabase = createClient()!
    working.current = true; setSyncing(true); refreshVersion.current++
    try {
      let conflicts = 0
      while (pending.current.length && active.current) {
        const item = pending.current[0]
        // Check the receipt before replaying: a previous response may have been lost.
        const receipt = await supabase.from("account_mutations").select("mutation_id").eq("user_id", userId).eq("mutation_id", item.id).maybeSingle()
        if (receipt.error) throw receipt.error
        if (!active.current) return
        if (receipt.data) {
          const latest = await supabase.rpc("load_account_data")
          if (latest.error) throw latest.error
          if (!active.current) return
          confirmed.current = latest.data as Snapshot
          finishPending(); project(); continue
        }
        let next: AccountData
        try { next = applyOperation(confirmed.current.data, item.operation) }
        catch (conflict) {
          // Preserve the rejected edit for recovery instead of overwriting a newer card.
          localStorage.setItem(`flashquest-conflict:${userId}:${item.id}`, JSON.stringify(item))
          setNotice(conflict instanceof Error ? conflict.message : "A change conflicted with another device.")
          finishPending(); project(); continue
        }
        const result = await supabase.rpc("save_account_data", { expected_revision: confirmed.current.revision, new_data: next, mutation: item.id })
        if (result.error) throw result.error
        if (!active.current) return
        confirmed.current = { data: result.data.data, revision: result.data.revision }
        if (result.data.applied) { finishPending(); conflicts = 0 }
        else if (++conflicts > 8) throw new Error("Another device is busy saving. Please retry in a moment.")
        project()
      }
      if (active.current && pending.current.length === 0) setError("")
    } catch (failure) {
      if (active.current) setError(describeSyncError(failure))
    } finally { working.current = false; if (active.current) setSyncing(pending.current.length > 0) }
  }

  useEffect(() => {
    active.current = true
    let generation = 0
    const initialize = async () => {
      const attempt = ++generation
      try {
        if (!userId) {
          const guest = readGuestData()
          if (localStorage.getItem("flashquest-sets") === null) guest.sets = [demoSet]
          writeGuestData(guest)
          if (!active.current || attempt !== generation) return
          publish(guest); setReady(true); setError(""); return
        }
        pending.current = Object.keys(localStorage).filter(key => key.startsWith(pendingKey))
          .map(key => JSON.parse(localStorage.getItem(key)!) as Pending).sort((a, b) => a.createdAt - b.createdAt)
        lastCreatedAt.current = pending.current.at(-1)?.createdAt ?? 0
        const result = await createClient()!.rpc("load_account_data")
        if (result.error) throw result.error
        if (!active.current || attempt !== generation) return
        confirmed.current = result.data as Snapshot
        // Claim legacy guest storage once, before any async upload. Other accounts cannot import it.
        let claim = localStorage.getItem("flashquest-guest-claim")
        if (!claim) {
          claim = JSON.stringify({ userId, id: crypto.randomUUID() })
          localStorage.setItem("flashquest-guest-claim", claim)
        }
        const owner = JSON.parse(claim) as { userId: string; id: string }
        if (owner.userId === userId && !confirmed.current.data.imports.includes(owner.id) && !pending.current.some(p => p.operation.type === "import" && p.operation.id === owner.id)) {
          pending.current.push(makePending({ type: "import", id: owner.id, data: readGuestData() }))
          persistQueue()
        }
        project(); setReady(true); await flush()
      } catch (failure) {
        if (active.current && attempt === generation) setError(describeSyncError(failure))
      }
    }
    void initialize()
    const refresh = async () => {
      if (document.visibilityState !== "visible" || working.current || !readyRef.current) return
      if (!userId) {
        try { publish(readGuestData()); setError("") } catch (failure) { setError(describeSyncError(failure)) }
        return
      }
      if (pending.current.length) { await flush(); return }
      const version = ++refreshVersion.current
      try {
        const result = await createClient()!.rpc("load_account_data")
        if (!active.current || version !== refreshVersion.current || pending.current.length) return
        if (result.error) throw result.error
        confirmed.current = result.data as Snapshot; publish(confirmed.current.data); setError("")
      } catch (failure) { if (active.current && version === refreshVersion.current) setError(describeSyncError(failure)) }
    }
    const onStorage = (event: StorageEvent) => { if (event.key?.startsWith("flashquest-") && !userId) void refresh() }
    const onOnline = async () => {
      if (retryRunning.current || working.current) return
      retryRunning.current = true; setRetrying(true); setCopyStatus("")
      try {
        if (!readyRef.current) await initialize()
        else if (pending.current.length) await flush()
        else await refresh()
      } finally {
        retryRunning.current = false
        if (active.current) setRetrying(false)
      }
    }
    retry.current = onOnline
    // A persistent server/schema error needs intervention, not a retry every 15 seconds.
    const refreshWhenHealthy = () => { if (!errorRef.current) void refresh() }
    const onBeforeUnload = (event: BeforeUnloadEvent) => { if (pending.current.length) { event.preventDefault(); event.returnValue = "" } }
    const timer = window.setInterval(refreshWhenHealthy, 15000)
    window.addEventListener("focus", refreshWhenHealthy)
    window.addEventListener("online", onOnline)
    window.addEventListener("storage", onStorage)
    window.addEventListener("beforeunload", onBeforeUnload)
    document.addEventListener("visibilitychange", refreshWhenHealthy)
    return () => {
      active.current = false; generation++; refreshVersion.current++
      clearInterval(timer)
      window.removeEventListener("focus", refreshWhenHealthy); window.removeEventListener("online", onOnline)
      window.removeEventListener("storage", onStorage); window.removeEventListener("beforeunload", onBeforeUnload)
      document.removeEventListener("visibilitychange", refreshWhenHealthy)
    }
    // A new account gets a new component and its own queue.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId])
  const readyRef = useRef(ready)
  readyRef.current = ready

  const dispatch = (operation: Operation) => {
    if (!ready || error) return false
    try {
      // Read guest storage at the time of mutation to include changes from another tab.
      const next = applyOperation(userId ? current.current : readGuestData(), operation)
      if (userId) {
        const item = makePending(operation)
        const updated = [...pending.current, item]
        // Persist before showing success, so reloads cannot lose queued work.
        localStorage.setItem(pendingKey + item.id, JSON.stringify(item))
        pending.current = updated
        publish(next); void flush()
      } else { writeGuestData(next); publish(next) }
      return true
    } catch (failure) { setNotice(failure instanceof Error ? failure.message : "Could not save this change on your device."); return false }
  }
  return <DataContext.Provider value={{ data, dispatch, syncing }}>
    {error && <div role="alert" className="sticky top-0 z-[60] space-y-3 border-b border-amber-300 bg-amber-50 p-4 text-center text-sm text-amber-950">
      <p className="font-semibold">Progress could not sync</p>
      <p className="mx-auto max-w-2xl select-text break-words rounded-md border border-amber-200 bg-white p-3 font-mono text-xs">{error}</p>
      <p>{pending.current.length ? "Your changes are kept on this device until they can upload." : "Your saved progress has not been replaced. Fix the error above, then retry."}</p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button disabled={retrying} onClick={() => retry.current()} variant="outline">{retrying ? "Retrying…" : "Retry sync"}</Button>
        <Button variant="outline" onClick={async () => {
          try { await navigator.clipboard.writeText(error); setCopyStatus("Error copied. Paste it into your message.") }
          catch { setCopyStatus("Select and copy the error text shown above.") }
        }}>Copy error details</Button>
        {!ready && <AuthModal syncBusy={pending.current.length > 0} />}
      </div>
      {copyStatus && <p role="status">{copyStatus}</p>}
    </div>}
    {notice && <div role="alert" className="relative z-50 bg-amber-50 p-3 text-center text-sm">{notice} <button onClick={() => setNotice("")} className="underline">Dismiss</button></div>}
    {ready ? <><div role="status" className="bg-white/80 px-4 py-1 text-center text-xs text-slate-600">{userId ? error ? "Sync paused" : syncing ? "Saving your progress…" : "Progress saved to your account" : "Guest mode · Progress is saved on this device"}</div><div inert={error ? true : undefined}>{children}</div></> : !error && <Loading />}
  </DataContext.Provider>
}
