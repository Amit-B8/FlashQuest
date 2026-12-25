import { chromium, expect } from '@playwright/test'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const url = process.env.TEST_URL || 'http://localhost:3104'
const keys = ['flashquest-sets', 'flashquest-coins', 'flashquest-pets', 'flashquest-shop', 'flashquest-avatars-owned', 'flashquest-avatar-current', 'flashquest-owned-bgs', 'flashquest-active-bg', 'flashquest-progress']
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(url)
  await page.getByRole('button', { name: /Create Set/ }).click()
  await page.getByPlaceholder('Set Name (e.g., Spanish Vocab, Anatomy)').fill('Image checks')
  await page.getByPlaceholder('Enter question text...').fill('Question')
  await page.getByPlaceholder('Enter answer text...').fill('Answer')
  const input = page.locator('input[type=file][accept^="image/png"]').first()
  const makeImage = async (mime, width = 2) => {
    const data = await page.evaluate(({ mime, width }) => {
      const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = 2
      canvas.getContext('2d').fillRect(0, 0, width, 2)
      return canvas.toDataURL(mime)
    }, { mime, width })
    return Buffer.from(data.split(',')[1], 'base64')
  }
  const rejectUpload = async (file, pattern) => {
    const dialog = page.waitForEvent('dialog').then(async message => {
      assert.match(message.message(), pattern); await message.accept()
    })
    await input.setInputFiles(file)
    await dialog
  }
  const png = await makeImage('image/png')
  for (const mime of ['image/png', 'image/jpeg', 'image/webp', 'image/gif']) {
    const buffer = mime === 'image/gif' ? Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64') : await makeImage(mime)
    await input.setInputFiles({ name: 'test.' + mime.split('/')[1], mimeType: mime, buffer })
    await expect(page.getByAltText('Preview')).toBeVisible()
    await expect.poll(() => page.getByAltText('Preview').getAttribute('src')).toMatch(new RegExp('^data:' + mime))
    await expect(page.getByRole('button', { name: 'Add Card', exact: true })).toBeEnabled()
  }
  const previous = await page.getByAltText('Preview').getAttribute('src')
  await rejectUpload({ name: 'test.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') }, /SVG/)
  await rejectUpload({ name: 'large.png', mimeType: 'image/png', buffer: Buffer.alloc(500001) }, /500 KB/)
  await rejectUpload({ name: 'wide.png', mimeType: 'image/png', buffer: await makeImage('image/png', 2049) }, /2048/)
  await rejectUpload({ name: 'fake.png', mimeType: 'image/png', buffer: Buffer.from('<svg/>') }, /valid image/)
  assert.equal(await page.getByAltText('Preview').getAttribute('src'), previous)
  await page.getByRole('button', { name: 'Add Card', exact: true }).click()
  await page.getByRole('button', { name: /Save Set/ }).click()
  await page.getByRole('button', { name: /Test Yourself/ }).click()
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('flashquest-sets')).find(s => s.name === 'Image checks'))
  assert.ok(saved.cards[0].id)
  // Quiz editing uses the same image checks and preserves identity.
  const setCard = page.locator('[data-slot="card"]').filter({ has: page.getByRole('heading', { name: 'Image checks', exact: true }) })
  await setCard.getByRole('button', { name: 'Add card to Image checks', exact: true }).click()
  const modal = page.getByRole('dialog')
  const modalInput = modal.locator('input[type=file]')
  const dialog = page.waitForEvent('dialog').then(async alert => { assert.match(alert.message(), /SVG/); await alert.accept() })
  await modalInput.setInputFiles({ name: 'bad.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') })
  await dialog
  await modal.getByPlaceholder('e.g. What is the powerhouse of the cell?').fill('Second question')
  await modal.getByPlaceholder('e.g. Mitochondria').fill('Second answer')
  await modalInput.setInputFiles({ name: 'good.png', mimeType: 'image/png', buffer: png })
  await modal.getByRole('button', { name: 'Save Card', exact: true }).click()
  const changed = await page.evaluate(() => JSON.parse(localStorage.getItem('flashquest-sets')).find(s => s.name === 'Image checks'))
  assert.equal(changed.cards[0].id, saved.cards[0].id)
  assert.ok(changed.cards[1].id)
  await page.getByRole('button', { name: 'Back to Home' }).click()
  await page.getByRole('button', { name: /Stats, achievements/ }).click()
  const backup = await page.evaluate(keys => ({ app: 'FlashQuest', version: 1, exportedAt: new Date().toISOString(), data: Object.fromEntries(keys.map(k => [k, localStorage.getItem(k)])) }), keys)
  const backupInput = page.getByLabel('Choose a FlashQuest backup')
  const uploadBackup = async value => backupInput.setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(value)) })
  const invalid = structuredClone(backup)
  const sets = JSON.parse(invalid.data['flashquest-sets']); sets[1].cards[0].image = 'https://example.com/image.png'
  invalid.data['flashquest-sets'] = JSON.stringify(sets)
  await uploadBackup(invalid)
  await expect(page.getByRole('status').filter({ hasText: /remote image links/ })).toBeVisible()
  assert.equal(await page.evaluate(() => localStorage.getItem('flashquest-sets')), backup.data['flashquest-sets'])
  const duplicate = structuredClone(backup)
  duplicate.data['flashquest-sets'] = JSON.stringify([sets[0], sets[0]])
  await uploadBackup(duplicate)
  await expect(page.getByRole('status').filter({ hasText: /Duplicate set IDs/ })).toBeVisible()
  const damaged = structuredClone(backup)
  const damagedSets = JSON.parse(damaged.data['flashquest-sets'])
  damagedSets[1].cards[0].image = 'data:image/png;base64,' + png.subarray(0, 33).toString('base64')
  damaged.data['flashquest-sets'] = JSON.stringify(damagedSets)
  await uploadBackup(damaged)
  await expect(page.getByRole('status').filter({ hasText: /damaged|cannot be read/ })).toBeVisible()
  assert.equal(await page.evaluate(() => localStorage.getItem('flashquest-sets')), backup.data['flashquest-sets'])
  await uploadBackup(backup)
  await expect(page.getByText("Replace this device's progress?", { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Replace and reload', exact: true }).click()
  await page.getByRole('button', { name: /Create Set/ }).waitFor()
  assert.equal(await page.evaluate(() => localStorage.getItem('flashquest-sets')), backup.data['flashquest-sets'])
  assert.deepEqual(errors, [])
  console.log('PASS: four raster formats, size/dimension/type rejection, preserved draft, quiz image checks, stable IDs, invalid import protection and valid restore')
} finally { await browser.close() }
