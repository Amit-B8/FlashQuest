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
    const expand = page.getByRole('button', { name: 'Expand Keyboard set', exact: true })
    await expand.focus()
    await page.keyboard.press('Enter')
    const collapse = page.getByRole('button', { name: 'Collapse Keyboard set', exact: true })
    await expect(collapse).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('Space')
    await expect(expand).toHaveAttribute('aria-expanded', 'false')
    await page.keyboard.press('Enter')
    assert.equal(await page.locator('button button').count(), 0)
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
  await page.getByRole('button', { name: /^Shop/ }).click()
  await expect(page.getByRole('button', { name: 'Play (1 Use)', exact: true })).toBeVisible()
  await page.evaluate(() => { Math.random = () => 0.5 })
  await page.getByRole('button', { name: 'Play (1 Use)', exact: true }).click()
  const cards = page.locator('.grid-cols-4 > button')
  await expect(cards).toHaveCount(16)
  const coins = await page.evaluate(() => Number(localStorage.getItem('flashquest-coins') || 0))
  for (let n = 0; n < 8; n++) {
    await expect(cards.nth(n)).toHaveAccessibleName(`Card ${n + 1} of 16: face down`)
    await cards.nth(n).focus()
    await page.keyboard.press('Enter')
    await expect(cards.nth(n)).toHaveAttribute('aria-disabled', 'true')
    await page.keyboard.press('Tab')
    await expect(cards.nth(n + 1)).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(cards.nth(n)).toBeFocused()
    await cards.nth(n + 8).focus()
    await page.keyboard.press('Space')
    await expect(cards.nth(n)).toHaveAccessibleName(new RegExp('matched'))
  }
  await expect(page.getByRole('heading', { name: 'You Won!' })).toBeVisible()
  assert.equal(await page.evaluate(() => Number(localStorage.getItem('flashquest-coins'))), coins + 5)
  console.log('PASS: set expansion and Memory Match work with Enter/Space and expose card states')
} finally { await browser.close() }
