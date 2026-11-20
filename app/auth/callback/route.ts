import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"

// A relative Location keeps the browser on the original host, including behind proxies.
function redirect(path: "/" | "/reset-password" | "/reset-password?error=expired") {
  return new NextResponse(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } })
}

export async function GET(request: Request) {
  const url = new URL(request.url)
  const next = url.searchParams.get("next") === "/reset-password" ? "/reset-password" : "/"
  const code = url.searchParams.get("code")
  if (code) {
    try {
      const supabase = await createClient()
      const { error } = await supabase.auth.exchangeCodeForSession(code)
      if (!error) return redirect(next)
    } catch { /* The destination offers a fresh reset link. */ }
  }
  return redirect("/reset-password?error=expired")
}
