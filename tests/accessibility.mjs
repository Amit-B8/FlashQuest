import { chromium, expect } from '@playwright/test'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage()
  await page.goto(process.env.TEST_URL || 'http://localhost:3105')
  await page.evaluate(() => {
    localStorage.setItem('flashquest-sets', JSON.stringify([{ id: 'keyboard', name: 'Keyboard set', cards: [{ id: 'one', question: 'Question one', answer: 'Answer one' }] }]))
    localStorage.setItem('flashquest-shop', JSON.stringify(['memory-game']))
  })
  await page.reload()
  for (const mode of ['Create Set', 'Test Yourself']) {
    await page.getByRole('button', { name: new RegExp(mode) }).click()
    if (mode === 'Create Set') await page.getByRole('heading', { name: 'Keyboard set', exact: true }).click()
    else await page.getByRole('button', { name: 'Expand Keyboard set', exact: true }).click()
    const opener = page.getByRole('button', { name: 'Edit card 1 in Keyboard set', exact: true })
    await opener.focus()
    await page.keyboard.press('Enter')
    const modal = page.getByRole('dialog', { name: 'Edit Card', exact: true })
    await expect(modal).toBeVisible()
    await expect(modal.getByLabel('Question', { exact: true })).toBeFocused()
    for (const key of ['Tab', 'Shift+Tab']) {
      for (let n = 0; n < 10; n++) {
        await page.keyboard.press(key)
        assert.ok(await modal.evaluate(e => e.contains(document.activeElement)), 'Focus must stay in the dialog')
      }
    }
    await page.keyboard.press('Escape')
    await expect(modal).toHaveCount(0)
    await expect(opener).toBeFocused()
    await page.keyboard.press('Enter')
    await modal.getByLabel('Question', { exact: true }).fill('Unsaved edit')
    for (const action of [() => page.keyboard.press('Escape'), () => page.mouse.click(5, 5), () => modal.getByRole('button', { name: 'Cancel', exact: true }).click()]) {
      const confirmation = page.waitForEvent('dialog').then(async d => { assert.match(d.message(), /Discard/); await d.dismiss() })
      await action()
      await confirmation
      await expect(modal).toBeVisible()
      await expect(modal.getByLabel('Question', { exact: true })).toHaveValue('Unsaved edit')
      assert.ok(await modal.evaluate(e => e.contains(document.activeElement)))
    }
    const confirmation = page.waitForEvent('dialog').then(d => d.accept())
    await page.keyboard.press('Escape')
    await confirmation
    await expect(modal).toHaveCount(0)
    await expect(opener).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(modal.getByLabel('Question', { exact: true })).toHaveValue('Question one')
    await modal.getByRole('button', { name: 'Save Card', exact: true }).click()
    await expect(modal).toHaveCount(0)
    await expect(opener).toBeFocused()
    await page.getByRole('button', { name: 'Back to Home', exact: true }).click()
    console.log(`PASS: ${mode} dialog labels, focus trap, focus return, Escape/backdrop/Cancel warnings`)
  }
} finally { await browser.close() }
