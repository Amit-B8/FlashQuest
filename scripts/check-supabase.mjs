// Read-only check. Run: node --env-file=.env.local scripts/check-supabase.mjs
const base = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
if (!base || !key) throw new Error("Supabase public environment variables are missing.")
for (const path of ["/auth/v1/settings", "/rest/v1/account_data?select=revision&limit=0"]) {
  try {
    const response = await fetch(base + path, { headers: { apikey: key, Authorization: `Bearer ${key}` } })
    const body = await response.json()
    console.log(JSON.stringify({ endpoint: path, status: response.status, code: body.code, message: body.message, emailEnabled: body.external?.email }))
  } catch { console.log(JSON.stringify({ endpoint: path, error: "Connection failed" })) }
}
