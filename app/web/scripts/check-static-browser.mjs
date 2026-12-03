// CI only: actual browser on a static server, with no API running.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}) })
try {
  const page = await browser.newPage()
  const apiRequests = []
  page.on('request', request => {
    const pathname = new URL(request.url()).pathname
    if (/^\/(content|values|fireteams|forces|packs|campaigns)(\/|$)/.test(pathname)) apiRequests.push(pathname)
  })
  const start = Date.now()
  await page.goto('http://127.0.0.1:4173/imperator-black/')
  await page.getByText(/Troop Value \(TV\):/).first().waitFor({ timeout: 30000 })
  console.log('Browser cold navigation to visible first price:', Date.now() - start, 'ms')
  await page.getByRole('link', { name: 'Reference', exact: true }).click()
  await page.getByRole('heading', { name: 'Gear', exact: true }).waitFor()
  await page.getByRole('link', { name: 'Force planner', exact: true }).click()
  await page.getByRole('heading', { name: 'Force planner', exact: true }).waitFor()
  await page.getByText('0 TV', { exact: true }).waitFor()
  assert.equal(await page.getByRole('link', { name: 'Deck maps', exact: true }).count(), 0)
  assert.equal(await page.getByRole('link', { name: 'Short arcs', exact: true }).count(), 0)
  assert.deepEqual(apiRequests, [])
} finally { await browser.close() }
