import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'

// Run against npm run dev, or npm run build + npm start with TEST_MODE=production.
const url = process.env.TEST_URL || 'http://localhost:3000'
for (const path of ['/', '/security-test-missing', '/icon.svg']) {
  const response = await fetch(new URL(path, url))
  assert.equal(response.headers.get('x-frame-options'), 'DENY')
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(response.headers.get('referrer-policy'), 'strict-origin-when-cross-origin')
  assert.match(response.headers.get('permissions-policy'), /microphone=\(self\)/)
  const csp = response.headers.get('content-security-policy')
  assert.match(csp, /frame-ancestors 'none'/)
  assert.match(csp, /https:\/\/\*\.supabase\.co wss:\/\/\*\.supabase\.co/)
  if (process.env.TEST_MODE === 'production') assert.ok(!csp.includes("'unsafe-eval'"))
}

const browser = await chromium.launch({
  channel: 'chrome', headless: true, args: ['--use-fake-device-for-media-stream'],
})
try {
  const context = await browser.newContext({ permissions: ['microphone'] })
  const page = await context.newPage()
  await page.addInitScript(() => {
    window.cspViolations = []
    document.addEventListener('securitypolicyviolation', event => {
      window.cspViolations.push(`${event.effectiveDirective}: ${event.blockedURI}`)
    })
  })
  await page.goto(url)
  assert.deepEqual(await page.evaluate(async () => {
    const policy = document.featurePolicy
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const audio = stream.getAudioTracks().length > 0
    stream.getTracks().forEach(track => track.stop())
    return { audio, camera: policy.allowsFeature('camera'), geolocation: policy.allowsFeature('geolocation') }
  }), { audio: true, camera: false, geolocation: false })

  await page.getByRole('button', { name: /Create Set/ }).click()
  await page.locator('input[type="file"][accept^="image/png"]').first().setInputFiles({
    name: 'test.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aSAAAAABJRU5ErkJggg==', 'base64'),
  })
  const preview = page.getByAltText('Preview')
  await expect(preview).toBeVisible()
  await expect.poll(() => preview.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true)
  assert.deepEqual(await page.evaluate(() => window.cspViolations), [])
  console.log('PASS: headers on pages/assets/404s, microphone allowed, camera/location blocked, uploaded image loads, no CSP violations')
} finally {
  await browser.close()
}
