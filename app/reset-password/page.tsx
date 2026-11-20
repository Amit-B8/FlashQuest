"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { PasswordInput, useAuth } from "@/components/auth-modal"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export default function ResetPasswordPage() {
  const { user, loading, error: sessionError } = useAuth()
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [email, setEmail] = useState("")
  const [message, setMessage] = useState("")
  const [invalidLink, setInvalidLink] = useState(false)
  const [tokenHash, setTokenHash] = useState<string | null>(null)
  const [checkedLink, setCheckedLink] = useState(false)
  const [requestMode, setRequestMode] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const verifying = useRef(false)

  useEffect(() => {
    const readLink = () => {
      const query = new URLSearchParams(window.location.search)
      const hash = new URLSearchParams(window.location.hash.slice(1))
      if (query.has("error") || hash.has("error")) {
        setDone(false)
        setTokenHash(null)
        setInvalidLink(true)
        setRequestMode(true)
        window.history.replaceState(null, "", "/reset-password?error=expired")
      } else {
        // The fragment is never sent to our server. Do not consume the token on page load:
        // mail scanners may visit the page before the person opens the email.
        const token = hash.get("token_hash")
        if (token) {
          setDone(false); setMessage(""); setInvalidLink(false)
          setTokenHash(token)
          window.history.replaceState(null, "", "/reset-password")
        }
      }
      setCheckedLink(true)
    }
    readLink()
    window.addEventListener("hashchange", readLink)
    return () => window.removeEventListener("hashchange", readLink)
  }, [])

  useEffect(() => {
    if (!cooldown) return
    const timer = window.setTimeout(() => setCooldown(value => Math.max(0, value - 1)), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  const verifyLink = async () => {
    if (!tokenHash || verifying.current) return
    verifying.current = true
    setBusy(true); setMessage("")
    try {
      const supabase = createClient()
      if (!supabase) throw new Error("Cloud accounts are not configured.")
      const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" })
      if (error) {
        if (error.status === 403 || error.code === "otp_expired") {
          setInvalidLink(true); setRequestMode(true); setTokenHash(null)
          throw new Error("This reset link has expired or was already used. Request a new email below.")
        }
        throw error
      }
      if (!data.session) throw new Error("The link could not be verified. Please try again.")
      setTokenHash(null); setInvalidLink(false); setRequestMode(false)
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not verify the link. Please try again.") }
    finally { verifying.current = false; setBusy(false) }
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (password !== confirm) { setMessage("Your passwords do not match."); return }
    const supabase = createClient()
    if (!supabase || !user || tokenHash || invalidLink) return
    setBusy(true); setMessage("")
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error
      setDone(true); setPassword(""); setConfirm("")
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not update your password. Please try again.") }
    finally { setBusy(false) }
  }

  const resend = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy || cooldown) return
    setBusy(true); setMessage("")
    try {
      const supabase = createClient()
      if (!supabase) throw new Error("Cloud accounts are not configured.")
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` })
      if (error) {
        if (error.status === 429) {
          setCooldown(60)
          throw new Error("Too many email requests. Please wait before trying again. Your email provider may have a longer sending limit.")
        }
        throw error
      }
      setCooldown(60)
      setMessage("If an account exists for this email, a new reset email is on its way. Check your inbox and spam folder. Use only the newest email.")
    } catch (error) { setMessage(error instanceof Error ? error.message : "Please try again.") }
    finally { setBusy(false) }
  }

  const needsEmail = requestMode || invalidLink || !user
  return <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-blue-50 to-purple-50 p-6"><section className="w-full max-w-md space-y-5 rounded-2xl bg-white p-8 shadow-xl">
    <h1 className="text-2xl font-bold">{done ? "Password updated" : tokenHash ? "Reset your password" : invalidLink ? "Let’s get you a new reset link" : needsEmail ? "Reset your password" : "Choose a new password"}</h1>
    {!checkedLink || loading ? <p role="status">Checking your reset link…</p> : done ? <><p>You can now use your new password on any device.</p><Button asChild className="w-full"><Link href="/">Return to FlashQuest</Link></Button></> : tokenHash ? <div className="space-y-4">
      <p>Press Continue to verify your email link and choose a new password.</p>
      <Button onClick={verifyLink} disabled={busy} className="w-full">{busy ? "Verifying…" : "Continue to reset password"}</Button>
      <button disabled={busy} className="text-sm text-blue-700 underline" onClick={() => { setTokenHash(null); setRequestMode(true); setMessage("") }}>Request a different reset email</button>
    </div> : needsEmail ? <form onSubmit={resend} className="space-y-4">
      <p>{invalidLink ? "The previous email link is invalid, expired, or already used. Enter your account email to request a new one." : "Enter your account email and we’ll send you a password reset link."}</p>
      <label htmlFor="reset-email" className="text-sm font-medium">Email address</label>
      <Input id="reset-email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} disabled={busy} />
      <Button disabled={busy || cooldown > 0} type="submit" className="w-full">{busy ? "Sending…" : cooldown > 0 ? `Send again in ${cooldown}s` : "Send a new reset link"}</Button>
    </form> : <form onSubmit={submit} className="space-y-4">
      <p className="break-words text-sm text-slate-600">Updating the password for {user.email}. Use at least 8 characters.</p>
      <PasswordInput id="new-password" label="New password" autoComplete="new-password" minLength={8} value={password} onChange={e => setPassword(e.target.value)} required disabled={busy} />
      <PasswordInput id="confirm-password" label="Confirm new password" autoComplete="new-password" minLength={8} value={confirm} onChange={e => setConfirm(e.target.value)} required disabled={busy} />
      <Button type="submit" disabled={busy} className="w-full">{busy ? "Saving…" : "Update password"}</Button>
    </form>}
    {(message || sessionError) && <p role="status" className="text-sm">{message || sessionError}</p>}
    {!done && <Link href="/" className="block text-center text-sm text-blue-700 underline">Back to FlashQuest</Link>}
  </section></main>
}
