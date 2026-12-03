import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { content, lookup } from '../test-content'
import definitions from '../../../../content/dist/campaigns.json'
import type { Arc, CampaignDefinition, CampaignState, Fate, Selection, Soldier } from '../campaign'
import type { Plan } from '../force'
import { Campaigns } from './Campaigns'

const definition = definitions.campaigns.find(d => d.id === 'foundry-moon') as unknown as CampaignDefinition
const soldier: Soldier = { name: 'Cody', troop: 'rep_clone_trooper', fireteam: '1', status: 'fit', xp: 0, missionsOut: 0, rank: 'regular', attributes: {}, skills: {}, injuries: [], advances: [] }
const base: Arc = { definitionId: definition.id, contentVersion: content.core.version, faction: definition.faction, forceSelection: 'soldier', phase: 'hub', next: definition.start, effects: {}, roster: [], history: [], brief: null, deployment: null, experience: [], pending: [], result: null, teams: [] }
const state = (arc: Arc | null): CampaignState => ({ id: 'demo', name: 'Foundry Moon campaign', version: 1, contentVersion: content.core.version, arc })
function brief(a: Arc): Arc {
  const entry = definition.missions.find(m => m.label === a.next)!
  return { ...a, phase: 'briefed', brief: { label: entry.label, missionId: entry.mission.id, title: entry.mission.title, effects: a.effects, tv: entry.mission.force_limit!.tv, models: entry.mission.force_limit!.models }, deployment: null }
}
function fake(initial: Arc | null = base) {
  let current = state(structuredClone(initial))
  const requests: { url: string; body?: unknown }[] = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    requests.push({ url, body })
    if (url === '/campaigns') return Response.json([current])
    if (url === '/campaign-definitions') return Response.json([definition])
    if (url === '/campaign-definitions/foundry-moon') return Response.json(definition)
    if (url === '/campaigns/demo') return Response.json(current)
    if (url === '/forces/check') {
      const plan = body as Plan
      return Response.json({ tv: plan.soldiers.length ? 41 : 0, models: plan.soldiers.length, findings: [], team_totals: [], character_totals: [], troop_values: {} })
    }
    const a = current.arc!
    let next: Arc
    switch (url.split('/').at(-1)) {
      case 'start': next = structuredClone(base); break
      case 'brief': next = brief(a); break
      case 'deploy': {
        const names = (body.soldiers as Selection[]).map(s => s.name)
        next = { ...a, phase: 'deployed', roster: a.roster.length ? a.roster : [soldier], deployment: { soldiers: names, plan: {} as Plan, tv: 41, models: names.length } }; break
      }
      case 'report': {
        const label = a.brief!.label
        // Canned Task 26 projections, not a copy of the Core rule implementation.
        const branch = definition.missions.find(m => m.label === label)!.mission.next[0] as { grade: string; to: string; report: string }
        const final = label === '3'
        const updated = { ...soldier, xp: label === '1' ? 5 : label === '2A' ? 8 : 10, advances: [{ roll: 1, choice: 'Shoot', text: 'Advance from API' }] }
        next = { ...a, phase: final ? 'ended' : 'reported', roster: [updated], next: branch.to,
          effects: label === '1' ? { initiative: 'player' } : label === '2A' ? { removeContacts: 2 } : {},
          history: [...a.history, { label, grade: body.grade, report: branch.report, next: branch.to, effects: {}, fates: body.fates as Fate[], citation: body.citation, citationDeed: body.citationDeed, seed: body.seed }],
          experience: [{ soldier: 'Cody', amount: 5, reasons: ['XP from API'], updated }],
          pending: label === '1' ? [{ soldier: 'Cody', roll: 6, options: [{ id: 'scout', text: 'Scout from API' }] }] : [],
          result: final ? definition.results[0] : null }
        break
      }
      case 'advance': next = { ...a, pending: [] }; break
      default: return Response.json({ error: 'Unexpected mock request' }, { status: 400 })
    }
    current = { ...current, version: current.version + 1, arc: next }
    return Response.json(current)
  }))
  return { requests, read: () => current }
}
const open = () => { window.location.hash = '#campaigns/demo'; return render(<Campaigns content={content} lookup={lookup} />) }
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const field = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } })
afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.location.hash = '' })

test('hub loads saved roster, arc flow and next tasking from the API', async () => {
  fake({ ...base, roster: [soldier] }); open()
  expect(await screen.findByRole('heading', { name: 'Campaign hub' })).toBeTruthy()
  expect(screen.getByRole('rowheader', { name: 'Cody' })).toBeTruthy()
  expect(within(screen.getByRole('region', { name: 'Arc flow' })).getByText('Mission 2A')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Brief mission 1' })).toBeTruthy()
})
test('briefing uses mission limits, carried effects, mission sheet and Task 20 checker', async () => {
  const api = fake(brief({ ...base, next: '2A', effects: { initiative: 'player' }, roster: [soldier] }))
  open()
  expect(await screen.findByRole('heading', { name: 'Briefing · Mission 2A' })).toBeTruthy()
  expect(screen.getByText('player', { exact: true })).toBeTruthy()
  expect(screen.getByText('400 TV · 7 models')).toBeTruthy()
  fireEvent.click(screen.getByText('Mission sheet and cards to print'))
  expect(screen.getByRole('button', { name: 'Print mission sheet' })).toBeTruthy()
  fireEvent.click(screen.getByLabelText(/Cody · Clone Trooper/))
  await waitFor(() => expect(screen.getByText('41 / 400 TV')).toBeTruthy())
  expect(api.requests.some(r => r.url === '/forces/check' && (r.body as Plan).tvLimit === 400)).toBe(true)
})
test('debrief submits every fate and citation and renders returned rolls and advance options', async () => {
  const api = fake({ ...brief(base), phase: 'deployed', roster: [soldier], deployment: { soldiers: ['Cody'], plan: {} as Plan, tv: 41, models: 1 } })
  open()
  expect(await screen.findByRole('heading', { name: 'Debrief · Mission 1' })).toBeTruthy()
  fireEvent.click(screen.getByLabelText('Cody: Down at any point')); field('Deed', 'Held the line')
  click('Report mission')
  expect(await screen.findByRole('heading', { name: 'After-action · Mission 1' })).toBeTruthy()
  expect(screen.getByText(/XP from API/)).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Choose advance · Cody' })).toBeTruthy()
  expect(api.requests.find(r => r.url.endsWith('/report'))?.body).toMatchObject({ grade: 'Decisive', citation: 'Cody', citationDeed: 'Held the line', fates: [{ soldier: 'Cody', down: true }] })
})
test('end screen shows API result and roll of honour on reload', async () => {
  fake({ ...base, phase: 'ended', result: definition.results[0], roster: [{ ...soldier, status: 'replaced', replacedStatus: 'dead' }] }); open()
  expect(await screen.findByRole('heading', { name: 'Arc complete' })).toBeTruthy()
  expect(screen.getByText(definition.results[0].text)).toBeTruthy()
  expect(within(screen.getByRole('heading', { name: 'Roll of honour' }).closest('section')!).getByText('Cody · Clone Trooper')).toBeTruthy()
})
test('plays Foundry Moon 1 Decisive → 2A → 3, survives reload and reaches the end', async () => {
  const api = fake(null)
  window.location.hash = '#campaigns'
  const view = render(<Campaigns content={content} lookup={lookup} />)
  await screen.findByRole('link', { name: 'Foundry Moon campaign' })
  act(() => { window.location.hash = '#campaigns/demo'; window.dispatchEvent(new HashChangeEvent('hashchange')) })
  await screen.findByRole('heading', { name: 'Start a short arc' })
  await waitFor(() => expect((screen.getByLabelText('Force selection') as HTMLSelectElement).value).toBe('fireteam'))
  field('Force selection', 'soldier'); click('Start arc')
  await screen.findByRole('heading', { name: 'Campaign hub' })
  for (const label of ['1', '2A', '3']) {
    click(`Brief mission ${label}`)
    await screen.findByRole('heading', { name: `Briefing · Mission ${label}` })
    if (label === '1') { field('New soldier name', 'Cody'); field('Troop', soldier.troop); click('Add soldier') }
    else fireEvent.click(screen.getByLabelText(/Cody · Clone Trooper/))
    await waitFor(() => expect((screen.getByRole('button', { name: 'Deploy force' }) as HTMLButtonElement).disabled).toBe(false))
    click('Deploy force')
    await screen.findByRole('heading', { name: `Debrief · Mission ${label}` })
    field('Deed', 'Secured extraction'); click('Report mission')
    if (label !== '3') {
      await screen.findByRole('heading', { name: `After-action · Mission ${label}` })
      if (label === '1') { field('Advance', 'scout'); click('Confirm advance'); await waitFor(() => expect(screen.queryByRole('heading', { name: 'Choose advance · Cody' })).toBeNull()) }
    }
  }
  expect(await screen.findByRole('heading', { name: 'Arc complete' })).toBeTruthy()
  expect(api.read().arc?.history.map(r => r.label)).toEqual(['1', '2A', '3'])
  view.unmount(); open()
  expect(await screen.findByRole('heading', { name: 'Arc complete' })).toBeTruthy()
})
