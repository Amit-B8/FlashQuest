import { chromium, expect } from '@playwright/test'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const url = process.env.TEST_URL || 'http://localhost:3103'
const long = 'LongUnbrokenText'.repeat(20)
try {
  for (const width of [320, 375, 768]) {
    const context = await browser.newContext({ viewport: { width, height: 800 } })
    const page = await context.newPage()
    const check = async label => {
      const overflow = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth }))
      assert.ok(overflow.scroll <= overflow.width + 1, `${width}px ${label}: page overflow ${JSON.stringify(overflow)}`)
      for (const element of await page.locator('p, h3').all()) {
        if (!(await element.isVisible())) continue
        const box = await element.evaluate(e => ({ scroll: e.scrollWidth, width: e.clientWidth }))
        assert.ok(box.scroll <= box.width + 1, `${width}px ${label}: text overflow`)
      }
    }
    await page.goto(url)
    await page.evaluate(long => {
      localStorage.setItem('flashquest-sets', JSON.stringify([{ id: 'long', name: long, cards: [{ question: long, answer: long }] }]))
      localStorage.setItem('flashquest-coins', '10000')
      localStorage.setItem('flashquest-shop', JSON.stringify(['memory-game']))
      localStorage.setItem('flashquest-pets', JSON.stringify([{ id: 'dog', deathTime: Date.now() + 3600000 }, { id: 'snake', deathTime: 1 }]))
    }, long)
    await page.reload()
    await expect(page.getByRole('button', { name: /FEED/ })).toBeVisible()
    for (const name of [/FEED/, /REVIVE/, /Customize/]) {
      const controls = page.getByRole('button', { name })
      assert.ok(await controls.count(), `Missing pet control ${name}`)
      for (const control of await controls.all()) {
        const bounds = await control.boundingBox()
        assert.ok(bounds.height >= 40 && bounds.x >= 0 && bounds.x + bounds.width <= width + 1)
      }
    }
    await page.getByRole('button', { name: /Create Set/ }).click()
    await page.getByRole('button', { name: 'Expand ' + long, exact: true }).click()
    await check('existing set expanded')
    await page.getByPlaceholder('Set Name (e.g., Spanish Vocab, Anatomy)').fill(long)
    await page.getByPlaceholder('Enter question text...').fill(long)
    await page.getByPlaceholder('Enter answer text...').fill(long)
    await page.getByRole('button', { name: 'Add Card', exact: true }).first().click()
    await check('draft card')
    page.once('dialog', dialog => dialog.accept())
    await page.getByRole('button', { name: 'Back to Home', exact: true }).click()
    await page.getByRole('button', { name: /Test Yourself/ }).click()
    await check('quiz dashboard')
    await page.getByRole('button', { name: 'Flashcards', exact: true }).click()
    await check('question')
    await page.getByRole('button', { name: 'Show Answer', exact: true }).click()
    await check('answer')
    await page.getByRole('button', { name: 'Missed It', exact: true }).click()
    await check('missed questions')
    await page.getByRole('button', { name: 'Back to Dashboard', exact: true }).click()
    await page.getByRole('button', { name: 'Type Test', exact: true }).click()
    await page.getByRole('button', { name: 'Skip this card', exact: true }).click()
    await check('typed answer feedback')
    await page.getByRole('button', { name: 'Exit to Dashboard', exact: true }).click()
    await page.getByRole('button', { name: 'Back to Home', exact: true }).click()
    await page.getByRole('button', { name: /^Shop/ }).click()
    await check('shop')
    await page.getByRole('button', { name: 'Play (1 Use)', exact: true }).click()
    await check('memory game')
    await expect(page.locator('.grid-cols-4 > button')).toHaveCount(16)
    await context.close()
    console.log(`PASS: ${width}px long text, shop, memory game, and 40px pet controls`)
  }
} finally { await browser.close() }
