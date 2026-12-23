import { chromium, expect } from '@playwright/test'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error' && message.text().includes('Speech error')) errors.push(message.text()) })
  await page.addInitScript(() => {
    window.speechInstances = []
    window.SpeechRecognition = class {
      constructor() { window.speechInstances.push(this) }
      start() { if (window.failSpeechStart) throw new Error('Start failed') }
      abort() {}
    }
  })
  await page.goto(process.env.TEST_URL || 'http://localhost:3000')
  await page.evaluate(() => localStorage.setItem('flashquest-sets', JSON.stringify([
    { id: 'speech-test', name: 'Speech test', cards: [{ question: 'Question', answer: 'Answer' }] },
  ])))
  await page.reload()
  await page.getByRole('button', { name: /Test Yourself/ }).click()
  await page.getByRole('button', { name: 'Flashcards', exact: true }).click()
  await page.getByRole('button', { name: 'Say Answer', exact: true }).click()
  await page.evaluate(() => window.speechInstances.at(-1).onerror({ error: 'network' }))
  await expect(page.locator('p[role="alert"]')).toContainText("couldn't connect")
  await page.getByRole('button', { name: 'Say Answer', exact: true }).click()
  await page.evaluate(() => {
    const recognition = window.speechInstances.at(-1)
    recognition.onresult({ results: [[{ transcript: 'Answer' }]] })
    recognition.onend()
  })
  await expect(page.getByText('You said:', { exact: true }).locator('..')).toContainText('Answer')
  await expect(page.locator('p[role="alert"]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Say Answer', exact: true }).click()
  await page.evaluate(() => window.speechInstances.at(-1).onerror({ error: 'not-allowed' }))
  await expect(page.locator('p[role="alert"]')).toContainText('Microphone access was blocked')
  await page.evaluate(() => { window.failSpeechStart = true })
  await page.getByRole('button', { name: 'Say Answer', exact: true }).click()
  await expect(page.locator('p[role="alert"]')).toContainText("Voice input couldn't start")
  await expect(page.getByRole('button', { name: 'Say Answer', exact: true })).toBeEnabled()
  await page.getByRole('button', { name: 'Show Answer', exact: true }).click()
  await expect(page.getByRole('button', { name: /Got It!/ })).toBeVisible()
  assert.deepEqual(errors, [])
  console.log('PASS: simulated network and permission failures, successful retry, startup exception, study fallback; no speech error overlay')
} finally {
  await browser.close()
}
