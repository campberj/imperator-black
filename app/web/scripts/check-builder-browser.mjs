import assert from 'node:assert/strict'
import { readFileSync, mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
const fixture = JSON.parse(readFileSync(new URL('../../tests/Imperator.Core.Tests/Fixtures/pack-reference.json', import.meta.url), 'utf8')).packs
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}) })
try {
  const page = await browser.newPage({ viewport: { width: 1180, height: 1120 } })
  await page.goto(process.env.BUILDER_URL ?? 'http://127.0.0.1:4173/imperator-black/#builder')
  const importPack = pack => page.getByLabel('Import pack').setInputFiles({ name: pack.id + '.ibpack.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(pack)) })
  await importPack(fixture.void_corsairs.pack)
  await page.getByText('0 rule messages · 7 priced troops').waitFor()
  const capture = async name => {
    if (!process.env.CAPTURE_DIR) return
    mkdirSync(process.env.CAPTURE_DIR, { recursive: true })
    await page.screenshot({ path: process.env.CAPTURE_DIR + '/' + name + '.jpg', type: 'jpeg', quality: 65 })
  }
  await capture('packs')
  await page.getByRole('button', { name: 'Share link', exact: true }).click()
  await page.getByLabel('Pack share link').waitFor()
  const link = await page.getByLabel('Pack share link').inputValue()
  assert.ok(link.includes('#builder?pack='))
  await page.getByRole('button', { name: 'Kit', exact: true }).click()
  await page.getByText('Base cost: 3.8', { exact: true }).waitFor()
  const ranged = page.getByRole('region', { name: 'Ranged weapon', exact: true })
  const damage = ranged.getByRole('combobox', { name: 'Damage', exact: true })
  await damage.waitFor()
  assert.deepEqual(await damage.locator('option').allTextContents(), ['2d4', '2d6'])
  await capture('kit')
  await page.getByRole('button', { name: 'Troop', exact: true }).click()
  await page.getByText('86 TV · 7 Requisition', { exact: true }).waitFor()
  await capture('troop')
  await page.getByRole('button', { name: 'Packs', exact: true }).click()
  await importPack(fixture.broken_pack.pack)
  const messages = page.getByRole('list', { name: 'Pack rule messages' })
  await messages.waitFor()
  const errors = await messages.locator('li').allTextContents()
  assert.deepEqual([...new Set(errors.map(e => e.split(':')[0]))].sort(), [...fixture.broken_pack.error_subjects].sort())
  const shared = await browser.newPage()
  await shared.goto(link)
  await shared.getByText('0 rule messages · 7 priced troops').waitFor()
  await shared.close()
  console.log('Browser builder: prices, picker limits, share roundtrip and broken pack passed.')
} finally { await browser.close() }
