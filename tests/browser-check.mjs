// Start the app on port 3100 first. These tests intercept Supabase; no emails or live data are changed.
import { chromium, expect } from "@playwright/test"
import { existsSync, readFileSync, mkdirSync } from "node:fs"
import ts from "typescript"
const source = readFileSync(new URL("../lib/account-data.ts", import.meta.url), "utf8")
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText
const { emptyData } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`)
const baseURL = process.env.TEST_BASE_URL || "http://127.0.0.1:3100"
const chrome = process.env.TEST_BROWSER_PATH || ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find(existsSync)
const browser = await chromium.launch({ headless: true, ...(chrome ? { executablePath: chrome } : {}) })
const accounts = new Map()
const users = new Map()
const errors = []
let recoveryRequests = 0
let passwordUpdates = 0
let recoveryVerifications = 0
const usedRecoveryTokens = new Set()
let failSave = false
let loseResponse = false
let loadFailure = false
let failedLoads = 0
function userFor(email) {
  if (!users.has(email)) users.set(email, { id: email === "alice@example.com" ? "00000000-0000-4000-8000-000000000001" : "00000000-0000-4000-8000-000000000002", aud: "authenticated", role: "authenticated", email, app_metadata: { provider: "email" }, user_metadata: {}, created_at: new Date().toISOString() })
  return users.get(email)
}
function session(user) {
  const now = Math.floor(Date.now() / 1000)
  const token = [Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url"), Buffer.from(JSON.stringify({ sub: user.id, exp: now + 3600, iat: now, aud: "authenticated", role: "authenticated" })).toString("base64url"), "signature"].join(".")
  return { access_token: token, refresh_token: "test-refresh", expires_in: 3600, expires_at: now + 3600, token_type: "bearer", user }
}
async function device(viewport) {
  const context = await browser.newContext({ viewport })
  let currentUser = null
  await context.route("**/auth/v1/**", async route => {
    const request = route.request()
    const url = new URL(request.url())
    const body = request.postDataJSON() || {}
    let result = {}
    if (url.pathname.endsWith("/token")) { currentUser = userFor(body.email || "alice@example.com"); result = session(currentUser) }
    else if (url.pathname.endsWith("/signup")) { currentUser = userFor(body.email); currentUser.user_metadata = body.data || {}; result = { user: currentUser } }
    else if (url.pathname.endsWith("/recover")) {
      expect(url.searchParams.get("redirect_to")).toBe(`${baseURL}/reset-password`)
      recoveryRequests++
    }
    else if (url.pathname.endsWith("/verify")) {
      expect(body.type).toBe("recovery")
      recoveryVerifications++
      if (body.token_hash === "expired-token" || usedRecoveryTokens.has(body.token_hash)) return route.fulfill({ status: 403, json: { code: "otp_expired", msg: "Email link is invalid or has expired" } })
      usedRecoveryTokens.add(body.token_hash)
      currentUser = userFor("alice@example.com")
      result = session(currentUser)
    }
    else if (url.pathname.endsWith("/user")) {
      if (body.data) currentUser.user_metadata = body.data
      if (body.password) passwordUpdates++
      result = currentUser
    } else if (url.pathname.endsWith("/logout")) currentUser = null
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(result) })
  })
  await context.route("**/rest/v1/**", async route => {
    if (!currentUser) return route.fulfill({ status: 401, json: { message: "Not signed in" } })
    if (!accounts.has(currentUser.id)) accounts.set(currentUser.id, { data: emptyData(), revision: 0, receipts: new Set() })
    const account = accounts.get(currentUser.id)
    const url = new URL(route.request().url())
    const body = route.request().postDataJSON() || {}
    let result
    if (url.pathname.endsWith("/load_account_data")) {
      if (loadFailure) {
        failedLoads++
        await new Promise(resolve => setTimeout(resolve, 300))
        return route.fulfill({ status: 400, json: { code: "42703", message: "column s.name does not exist" } })
      }
      result = { data: account.data, revision: account.revision }
    }
    else if (url.pathname.endsWith("/save_account_data")) {
      if (failSave) return route.fulfill({ status: 503, json: { message: "Test connection interrupted" } })
      const applied = account.receipts.has(body.mutation) || body.expected_revision === account.revision
      if (applied && !account.receipts.has(body.mutation)) { account.data = body.new_data; account.revision++; account.receipts.add(body.mutation) }
      result = { applied, data: account.data, revision: account.revision }
      if (loseResponse) { loseResponse = false; return route.abort("failed") }
    } else if (url.pathname.endsWith("/account_mutations")) {
      const id = url.searchParams.get("mutation_id")?.replace("eq.", "")
      result = account.receipts.has(id) ? { mutation_id: id } : null
    } else throw new Error(`Unexpected database request: ${url.pathname}`)
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(result) })
  })
  const page = await context.newPage()
  page.on("pageerror", error => errors.push(error.message))
  return { context, page }
}
async function login(page, email) {
  await page.getByRole("button", { name: "Log in / Sign up" }).click()
  await page.getByLabel("Email address", { exact: true }).fill(email)
  await page.getByLabel("Password", { exact: true }).fill("test-password")
  await page.getByRole("button", { name: "Log in to FlashQuest" }).click()
  await expect(page.getByText("Progress saved to your account", { exact: true })).toBeVisible()
}
try {
  const desktop = await device({ width: 1280, height: 900 })
  const phone = await device({ width: 390, height: 844 })
  const page = desktop.page
  await page.goto(baseURL)
  await expect(page.getByText("Guest mode", { exact: false })).toBeVisible()
  await page.evaluate(() => { localStorage.setItem("flashquest-coins", "500"); localStorage.setItem("flashquest-avatars-owned", '["default","robot"]') })
  await page.reload()
  await page.getByRole("button", { name: "Log in / Sign up" }).click()
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible()
  await page.getByRole("button", { name: "Create account", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Start your FlashQuest" })).toBeVisible()
  await expect(page.getByLabel("Display name", { exact: false })).toBeVisible()
  await page.getByLabel("Password", { exact: true }).fill("test-password")
  await page.getByRole("button", { name: "Show password", exact: true }).click()
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "text")
  await page.getByRole("button", { name: "Hide password", exact: true }).click()
  await page.getByRole("button", { name: "Log in", exact: true }).click()
  await page.getByRole("button", { name: "Forgot password?" }).click()
  await page.getByLabel("Email address", { exact: true }).fill("alice@example.com")
  await page.getByRole("button", { name: "Send reset link", exact: true }).click()
  await expect(page.getByText("If an account exists", { exact: false })).toBeVisible()
  expect(recoveryRequests).toBe(1)
  await page.getByRole("button", { name: "Back to log in" }).click()
  await page.getByLabel("Password", { exact: true }).fill("test-password")
  await page.getByRole("button", { name: "Log in to FlashQuest" }).click()
  await expect(page.getByText("Progress saved to your account", { exact: true })).toBeVisible()
  const alice = accounts.get(userFor("alice@example.com").id)
  expect(alice.data.coins).toBe(500)
  expect(alice.data.ownedAvatars).toContain("robot")
  await page.getByRole("button", { name: "My account", exact: true }).click()
  await page.getByLabel("Display name", { exact: false }).fill("QuestHero")
  await page.getByRole("button", { name: "Save display name" }).click()
  await expect(page.getByText("Your display name has been saved.")).toBeVisible()
  await page.getByRole("button", { name: "Close", exact: true }).click()
  await expect(page.getByRole("button", { name: "QuestHero", exact: true })).toBeVisible()
  await phone.page.goto(baseURL)
  await login(phone.page, "alice@example.com")
  await expect(phone.page.getByRole("button", { name: "QuestHero", exact: true })).toBeVisible()
  await phone.page.getByRole("button", { name: /Shop Unlock/ }).click()
  await phone.page.getByRole("button", { name: "Buy Ticket (10)", exact: true }).click()
  await expect.poll(() => alice.data.coins).toBe(490)
  await page.evaluate(() => window.dispatchEvent(new Event("focus")))
  await expect(page.getByText("490", { exact: true })).toBeVisible()
  // A committed write whose response is lost must not charge twice on retry.
  loseResponse = true
  await phone.page.getByRole("button", { name: "Buy Ticket (15)", exact: true }).click()
  await expect(phone.page.getByRole("button", { name: "Retry sync" })).toBeVisible()
  await phone.page.getByRole("button", { name: "Retry sync" }).click()
  await expect(phone.page.getByText("Progress saved to your account", { exact: true })).toBeVisible()
  expect(alice.data.coins).toBe(475)
  // Keep a failed purchase through a reload, then upload it once.
  failSave = true
  await phone.page.getByRole("heading", { name: "Pirate", exact: true }).locator("..").getByRole("button", { name: "Buy", exact: true }).click()
  await expect(phone.page.getByRole("button", { name: "Retry sync" })).toBeVisible()
  phone.page.on("dialog", dialog => dialog.accept())
  await phone.page.reload()
  await expect(phone.page.getByRole("button", { name: "Retry sync" })).toBeVisible()
  failSave = false
  await phone.page.getByRole("button", { name: "Retry sync" }).click()
  await expect(phone.page.getByText("Progress saved to your account", { exact: true })).toBeVisible()
  expect(alice.data.coins).toBe(275)
  await phone.page.getByRole("button", { name: /Shop Unlock/ }).click()
  await phone.page.getByRole("heading", { name: "Buddy", exact: true }).locator("..").getByRole("button", { name: "Adopt", exact: true }).click()
  await phone.page.getByRole("heading", { name: "Pirate", exact: true }).locator("..").getByRole("button", { name: "Equip", exact: true }).click()
  await expect.poll(() => alice.data.currentAvatar).toBe("pirate")
  await phone.page.getByRole("button", { name: "Back", exact: true }).click()
  await phone.page.getByRole("button", { name: /FEED/ }).click()
  await expect.poll(() => alice.data.coins).toBe(215)
  await page.evaluate(() => window.dispatchEvent(new Event("focus")))
  await expect(page.getByText("Buddy", { exact: true })).toBeVisible()
  await expect(page.getByText("215", { exact: true })).toBeVisible()
  await phone.page.getByRole("button", { name: /Create Set/ }).click()
  await phone.page.getByPlaceholder("Set Name (e.g., Spanish Vocab, Anatomy)").fill("Across devices")
  await phone.page.getByPlaceholder("Enter question text...").fill("Does this sync?")
  await phone.page.getByPlaceholder("Enter answer text...").fill("Yes, including cards.")
  await phone.page.getByRole("button", { name: "Add Card", exact: true }).first().click()
  await phone.page.getByRole("button", { name: "Save Set", exact: true }).click()
  await expect.poll(() => alice.data.sets.some(set => set.name === "Across devices")).toBe(true)
  await page.evaluate(() => window.dispatchEvent(new Event("focus")))
  await page.getByRole("button", { name: /Create Set/ }).click()
  await expect(page.getByText("Across devices", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: /Back/ }).first().click()
  // Switching accounts cannot import the previous account's guest progress.
  await page.getByRole("button", { name: "QuestHero", exact: true }).click()
  await page.getByRole("button", { name: "Log out on this device" }).click()
  await login(page, "bob@example.com")
  expect(accounts.get(userFor("bob@example.com").id).data.coins).toBe(0)
  await phone.page.goto(`${baseURL}/reset-password`)
  await phone.page.getByLabel("New password", { exact: true }).fill("new-password")
  await phone.page.getByLabel("Confirm new password", { exact: true }).fill("different-password")
  await phone.page.getByRole("button", { name: "Update password", exact: true }).click()
  await expect(phone.page.getByText("Your passwords do not match.")).toBeVisible()
  await phone.page.getByLabel("Confirm new password", { exact: true }).fill("new-password")
  await phone.page.getByRole("button", { name: "Update password", exact: true }).click()
  await expect(phone.page.getByRole("heading", { name: "Password updated" })).toBeVisible()
  expect(passwordUpdates).toBe(1)
  mkdirSync("test-results", { recursive: true })
  await page.getByRole("button", { name: "My account", exact: true }).click()
  await page.getByRole("button", { name: "Log out on this device" }).click()
  await page.getByRole("button", { name: "Log in / Sign up" }).click()
  await page.screenshot({ path: "test-results/login-desktop.png", animations: "disabled" })
  await phone.page.goto(`${baseURL}/reset-password?error=expired`)
  await expect(phone.page.getByRole("button", { name: "Send a new reset link" })).toBeVisible()
  await phone.page.screenshot({ path: "test-results/reset-mobile.png", animations: "disabled" })
  // The actual error URL reported by the user must open recovery, not the home screen.
  const recovery = await device({ width: 390, height: 844 })
  await recovery.page.goto(`${baseURL}/?error=access_denied&error_code=otp_expired#error=access_denied&error_code=otp_expired`)
  await expect(recovery.page).toHaveURL(`${baseURL}/reset-password?error=expired`)
  await expect(recovery.page.getByRole("button", { name: "Send a new reset link" })).toBeVisible()
  await recovery.page.getByLabel("Email address", { exact: true }).fill("alice@example.com")
  await recovery.page.getByRole("button", { name: "Send a new reset link" }).click()
  await expect(recovery.page.getByRole("button", { name: /Send again in/ })).toBeDisabled()
  // A scanner visiting the link must not consume it. It can be opened on another device.
  await recovery.page.goto(`${baseURL}/reset-password#token_hash=fresh-token`)
  await expect(recovery.page.getByRole("button", { name: "Continue to reset password" })).toBeVisible()
  expect(recoveryVerifications).toBe(0)
  expect(recovery.page.url()).toBe(`${baseURL}/reset-password`)
  const otherBrowser = await device({ width: 1280, height: 900 })
  await otherBrowser.page.goto(`${baseURL}/reset-password#token_hash=fresh-token`)
  await otherBrowser.page.getByRole("button", { name: "Continue to reset password" }).click()
  await expect(otherBrowser.page.getByLabel("New password", { exact: true })).toBeVisible()
  expect(recoveryVerifications).toBe(1)
  await otherBrowser.page.getByLabel("New password", { exact: true }).fill("recovered-password")
  await otherBrowser.page.getByLabel("Confirm new password", { exact: true }).fill("recovered-password")
  await otherBrowser.page.getByRole("button", { name: "Update password", exact: true }).click()
  await expect(otherBrowser.page.getByRole("heading", { name: "Password updated" })).toBeVisible()
  expect(passwordUpdates).toBe(2)
  // A used or expired token must not allow a password change, even with an existing session.
  await otherBrowser.page.goto(`${baseURL}/reset-password#token_hash=fresh-token`)
  await otherBrowser.page.getByRole("button", { name: "Continue to reset password" }).click()
  await expect(otherBrowser.page.getByRole("button", { name: "Send a new reset link" })).toBeVisible()
  await expect(otherBrowser.page.getByLabel("New password", { exact: true })).toHaveCount(0)
  await recovery.page.goto(`${baseURL}/#token_hash=expired-token`)
  await recovery.page.getByRole("button", { name: "Continue to reset password" }).click()
  await expect(recovery.page.getByRole("button", { name: "Send a new reset link" })).toBeVisible()
  await recovery.page.goto(`${baseURL}/auth/callback?next=https://example.com`)
  await expect(recovery.page).toHaveURL(`${baseURL}/reset-password?error=expired`)
  // Persistent database errors remain visible and don't retry on focus or a timer.
  const diagnostic = await device({ width: 390, height: 844 })
  await diagnostic.page.clock.install()
  await diagnostic.page.goto(baseURL)
  loadFailure = true
  await diagnostic.page.getByRole("button", { name: "Log in / Sign up" }).click()
  await diagnostic.page.getByLabel("Email address", { exact: true }).fill("alice@example.com")
  await diagnostic.page.getByLabel("Password", { exact: true }).fill("test-password")
  await diagnostic.page.getByRole("button", { name: "Log in to FlashQuest" }).click()
  const detail = diagnostic.page.getByText("column s.name does not exist (code: 42703)", { exact: true })
  await expect(detail).toBeVisible()
  const initialFailedLoads = failedLoads // React Strict Mode can issue two initial reads in development.
  await diagnostic.page.evaluate(() => { window.dispatchEvent(new Event("focus")); document.dispatchEvent(new Event("visibilitychange")) })
  await diagnostic.page.clock.fastForward(16000)
  await expect(detail).toBeVisible()
  expect(failedLoads).toBe(initialFailedLoads)
  await diagnostic.page.getByRole("button", { name: "Retry sync", exact: true }).click()
  await expect(diagnostic.page.getByRole("button", { name: "Retrying…", exact: true })).toBeDisabled()
  await expect(detail).toBeVisible()
  await expect(diagnostic.page.getByRole("button", { name: "Retry sync", exact: true })).toBeEnabled()
  expect(failedLoads).toBe(initialFailedLoads + 1)
  await diagnostic.context.grantPermissions(["clipboard-read", "clipboard-write"])
  await diagnostic.page.getByRole("button", { name: "Copy error details" }).click()
  await expect(diagnostic.page.getByText("Error copied. Paste it into your message.")).toBeVisible()
  expect(await diagnostic.page.evaluate(() => navigator.clipboard.readText())).toContain("42703")
  loadFailure = false
  await diagnostic.page.getByRole("button", { name: "Retry sync", exact: true }).click()
  await expect(diagnostic.page.getByText("Progress saved to your account", { exact: true })).toBeVisible()
  await expect(detail).toHaveCount(0)
  expect(errors).toEqual([])
  console.log("Browser checks passed: login/signup UI, password visibility, reset, display name, two-device sync, retry/reload, and account isolation.")
} finally { await browser.close() }
