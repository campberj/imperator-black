import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}) })
const dir = process.env.CAPTURE_DIR ?? '/tmp/campaign-screens'
mkdirSync(dir, { recursive: true })
const page = await browser.newPage({ viewport: { width: 1200, height: 1000 }, colorScheme: 'light' })
try {
  // Fixed report seed for a repeatable screenshot and the Core injury/advance outcomes.
  await page.addInitScript(() => {
    const next = crypto.getRandomValues.bind(crypto)
    crypto.getRandomValues = array => {
      if (array instanceof Int32Array && array.length === 1) { array[0] = 1; return array }
      return next(array)
    }
  })
  const click = name => page.getByRole('button', { name, exact: true }).click()
  const heading = name => page.getByRole('heading', { name, exact: true }).waitFor()
  const capture = name => page.screenshot({ path: dir + '/' + name + '.png', fullPage: true })
  await page.goto('http://127.0.0.1:5173/#campaigns')
  await page.getByLabel('Campaign name').fill('Foundry Moon · Republic detachment')
  await click('Create campaign')
  await heading('Start a short arc')
  await page.waitForFunction(() => Array.from(document.querySelectorAll('select')).some(s => s.value === 'fireteam'))
  await page.getByLabel('Force selection').selectOption('soldier')
  await click('Start arc')
  await heading('Campaign hub')
  await capture('01-hub')
  for (const label of ['1', '2A', '3']) {
    await click('Brief mission ' + label)
    await heading('Briefing · Mission ' + label)
    if (label === '1') {
      for (const name of ['Cody', 'Rook', 'Echo']) {
        await page.getByLabel('New soldier name').fill(name)
        await page.getByLabel('Troop', { exact: true }).selectOption('rep_clone_trooper')
        await click('Add soldier')
      }
      await page.getByText(/\d+ \/ 325 TV/).waitFor()
      await capture('02-briefing')
    } else {
      await page.getByLabel(/Cody · Clone Trooper/).check()
    }
    await click('Deploy force')
    await heading('Debrief · Mission ' + label)
    await page.getByLabel('Mission grade').selectOption(label === '3' ? 'Marginal' : 'Decisive')
    await page.getByLabel('Cody: Objective done').check()
    await page.getByLabel('Cody: Enemy Down').check()
    if (label === '1') {
      await page.getByLabel('Rook: Dead').check()
      await page.getByLabel('Echo: Down at any point').check()
      await page.getByLabel('Echo: Medic treated').check()
    }
    await page.getByLabel('Deed').fill('Secured the extraction under fire')
    if (label === '1') await capture('03-debrief-entry')
    await click('Report mission')
    // A report may require a legal advance choice before finalising.
    if (label !== '3') await heading('After-action · Mission ' + label)
    else await page.waitForFunction(() => document.body.textContent.includes('Arc complete') || document.body.textContent.includes('Choose advance'))
    for (let n = 0; n < 8 && await page.getByRole('button', { name: 'Confirm advance' }).count(); n++) {
      const advance = page.getByLabel('Advance', { exact: true })
      await advance.selectOption({ index: 1 })
      await Promise.all([page.waitForResponse(r => r.url().endsWith('/advance') && r.ok()), click('Confirm advance')])
      await page.waitForTimeout(100)
    }
    if (label === '1') await capture('03-debrief')
  }
  await heading('Arc complete')
  await page.getByRole('heading', { name: 'Decisive', exact: true }).waitFor()
  await page.getByRole('heading', { name: 'Roll of honour' }).waitFor()
  assert.ok(await page.getByText('Rook · Clone Trooper', { exact: true }).count())
  await capture('04-end')
  await page.reload()
  await heading('Arc complete')
} catch (error) {
  await page.screenshot({ path: dir + '/failure.png', fullPage: true }).catch(() => {})
  console.error(await page.locator('body').innerText().catch(() => 'Page unavailable'))
  throw error
} finally { await browser.close() }
