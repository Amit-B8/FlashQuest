"use client"

import * as React from "react"
import { Eye, EyeOff, LogIn, LogOut, UserRound } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import type { User } from "@supabase/supabase-js"

const AuthContext = React.createContext<{ user: User | null; loading: boolean; error: string }>({ user: null, loading: true, error: "" })
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<User | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState("")
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const hash = new URLSearchParams(window.location.hash.slice(1))
    if (window.location.pathname !== "/reset-password" && hash.has("token_hash")) {
      window.location.replace(`/reset-password#${hash.toString()}`)
      return
    }
    if (window.location.pathname !== "/reset-password" && (params.has("error") || hash.has("error"))) {
      window.location.replace("/reset-password?error=expired")
      return
    }
    const supabase = createClient()
    if (!supabase) { setLoading(false); return }
    let active = true
    let receivedEvent = false
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      // Do not await Supabase calls inside its auth lock.
      receivedEvent = true
      if (!active) return
      setUser(session?.user ?? null); setLoading(false); setError("")
      if (event === "PASSWORD_RECOVERY" && window.location.pathname !== "/reset-password") window.location.assign("/reset-password")
    })
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active || receivedEvent) return
      if (error) setError(error.message)
      else setUser(data.session?.user ?? null)
      setLoading(false)
    }).catch(() => { if (active) { setError("Your session could not be loaded. Please reload and try again."); setLoading(false) } })
    return () => { active = false; listener.subscription.unsubscribe() }
  }, [])
  return <AuthContext.Provider value={{ user, loading, error }}>{children}</AuthContext.Provider>
}
export const useAuth = () => React.useContext(AuthContext)

export function PasswordInput({ id, label = "Password", autoComplete = "current-password", ...props }: React.ComponentProps<typeof Input> & { label?: string }) {
  const [visible, setVisible] = React.useState(false)
  return <div className="space-y-2">
    <label htmlFor={id} className="text-sm font-medium">{label}</label>
    <div className="relative">
      <Input {...props} id={id} autoComplete={autoComplete} type={visible ? "text" : "password"} className="pr-12" />
      <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`} aria-pressed={visible} className="absolute right-0 top-0 flex h-full w-11 items-center justify-center rounded-md text-slate-600 focus-visible:outline-2 focus-visible:outline-blue-600">
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  </div>
}

export function AuthModal({ syncBusy = false }: { syncBusy?: boolean }) {
  const { user, loading } = useAuth()
  const [open, setOpen] = React.useState(false)
  const [mode, setMode] = React.useState<"sign-in" | "sign-up" | "reset">("sign-in")
  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [username, setUsername] = React.useState("")
  const [message, setMessage] = React.useState("")
  const [isError, setIsError] = React.useState(false)
  const [submitting, setSubmitting] = React.useState(false)
  const supabase = createClient()
  const changeMode = (next: typeof mode) => { setMode(next); setMessage(""); setPassword("") }
  const changeOpen = (next: boolean) => {
    if (submitting) return
    setOpen(next); setMessage(""); setPassword(""); setUsername(user?.user_metadata?.username ?? "")
  }
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!supabase) return
    setSubmitting(true); setMessage(""); setIsError(false)
    try {
      if (user) {
        const { error } = await supabase.auth.updateUser({ data: { username: username.trim() } })
        if (error) throw error
        setMessage("Your display name has been saved.")
      } else if (mode === "reset") {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` })
        if (error) throw error
        setMessage("If an account exists for this email, a reset link is on its way. Check your inbox and spam folder, and use only the newest email. If the link fails, open Forgot password again to request a new one.")
      } else {
        const { data, error } = mode === "sign-in"
          ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
          : await supabase.auth.signUp({ email: email.trim(), password, options: { data: { username: username.trim() }, emailRedirectTo: `${window.location.origin}/auth/callback` } })
        if (error) throw error
        setPassword("")
        if (data.session) setOpen(false)
        else setMessage("Check your email to confirm your account, then return here to log in. If you already have an account, use Log in or Forgot password.")
      }
    } catch (error) { setIsError(true); setMessage(error instanceof Error ? error.message : "Something went wrong. Please try again.") }
    finally { setSubmitting(false) }
  }
  const signOut = async () => {
    if (!supabase || syncBusy) return
    setSubmitting(true)
    try {
      const { error } = await supabase.auth.signOut({ scope: "local" })
      if (error) throw error
      setOpen(false); setPassword("")
    } catch (error) { setIsError(true); setMessage(error instanceof Error ? error.message : "Could not log out. Please try again.") }
    finally { setSubmitting(false) }
  }
  if (loading) return null
  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogTrigger asChild><Button variant={user ? "outline" : "default"} className={user ? "bg-white/90" : "bg-slate-900 text-white hover:bg-slate-700"}>
      {user ? <UserRound className="mr-2 h-4 w-4" /> : <LogIn className="mr-2 h-4 w-4" />}
      <span className="max-w-36 truncate">{user ? user.user_metadata?.username || "My account" : "Log in / Sign up"}</span>
    </Button></DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl bg-white text-slate-900 shadow-xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-2xl">{user ? "Your account" : mode === "sign-in" ? "Welcome back" : mode === "sign-up" ? "Start your FlashQuest" : "Reset your password"}</DialogTitle>
          <DialogDescription>{user ? "Choose the name shown in FlashQuest on all your devices." : mode === "reset" ? "Enter your account email and we’ll send you a reset link." : "Keep your flashcards, coins, pets, and purchases with you on every device."}</DialogDescription>
        </DialogHeader>
        {!user && mode !== "reset" && <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1" aria-label="Account options">
          {(["sign-in", "sign-up"] as const).map(tab => <Button key={tab} type="button" disabled={submitting} aria-pressed={mode === tab} onClick={() => changeMode(tab)} className={mode === tab ? "bg-blue-600 text-white hover:bg-blue-700 shadow-sm" : "bg-transparent text-slate-700 hover:bg-white"}>{tab === "sign-in" ? "Log in" : "Create account"}</Button>)}
        </div>}
        {!supabase && <p role="status" className="text-sm text-amber-800">Cloud accounts are not configured yet. You can still play as a guest on this device.</p>}
        <form onSubmit={submit} className="space-y-4">
          <fieldset disabled={submitting || !supabase} className="space-y-4">
            {(user || mode === "sign-up") && <div className="space-y-2"><label htmlFor="auth-username" className="text-sm font-medium">Display name <span className="font-normal text-slate-500">(optional)</span></label><Input id="auth-username" autoComplete="nickname" maxLength={32} placeholder="What should we call you?" value={username} onChange={e => setUsername(e.target.value)} /><p className="text-xs text-slate-500">Your email stays off the home screen. You’ll still log in with your email.</p></div>}
            {user ? <p className="break-all text-sm text-slate-600">Signed in as {user.email}</p> : <div className="space-y-2"><label htmlFor="auth-email" className="text-sm font-medium">Email address</label><Input id="auth-email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} required /></div>}
            {!user && mode !== "reset" && <PasswordInput id="auth-password" autoComplete={mode === "sign-up" ? "new-password" : "current-password"} minLength={mode === "sign-up" ? 8 : undefined} value={password} onChange={e => setPassword(e.target.value)} required />}
            {!user && mode === "sign-up" && <p className="text-xs text-slate-500">Use at least 8 characters. Existing guest progress on this device is imported once when you log in.</p>}
            {!user && mode === "sign-in" && <button type="button" onClick={() => changeMode("reset")} className="text-sm font-medium text-blue-700 underline underline-offset-4">Forgot password?</button>}
            <Button type="submit" className="w-full bg-blue-600 text-white hover:bg-blue-700">{submitting ? "Please wait…" : user ? "Save display name" : mode === "sign-in" ? "Log in to FlashQuest" : mode === "sign-up" ? "Create my account" : "Send reset link"}</Button>
          </fieldset>
          {message && <p role={isError ? "alert" : "status"} className={`text-sm ${isError ? "text-red-700" : "text-green-800"}`}>{message}</p>}
          {!user && mode === "reset" && <Button type="button" variant="ghost" disabled={submitting} onClick={() => changeMode("sign-in")} className="w-full">Back to log in</Button>}
          {user && <Button type="button" variant="outline" disabled={submitting || syncBusy} onClick={signOut} className="w-full"><LogOut className="mr-2 h-4 w-4" />{syncBusy ? "Finish syncing before logging out" : "Log out on this device"}</Button>}
        </form>
      </DialogContent>
    </Dialog>
}
