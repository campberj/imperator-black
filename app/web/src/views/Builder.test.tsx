import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { parse } from 'yaml'
import sampleYaml from '../../../../docs/packs/void_corsairs.yaml?raw'
import reference from '../../../../app/tests/Imperator.Core.Tests/Fixtures/pack-reference.json'
import { content } from '../test-content'
import type { Pack, PackResult } from '../pack'
import { Builder } from './Builder'

const sample: Pack = parse(sampleYaml)
const fixtures = reference.packs as Record<string, { errors: string[]; troops: Record<string, { tv: number; requisition: number }>; weapon_base: Record<string, number> }>
let exported: Blob | undefined
let latest: Pack | undefined
const realFetch = globalThis.fetch

beforeEach(() => {
  localStorage.clear()
  exported = undefined
  latest = undefined
  vi.stubGlobal('fetch', vi.fn(async (_path, init: RequestInit) => {
    latest = JSON.parse(String(init.body)) as Pack
    // The live contract is cross-checked against these same fixtures in fixture-test.mjs.
    // When running against the API, every intermediate change is checked by actual Core.
    if (import.meta.env.VITE_TEST_PACK_API) return realFetch(import.meta.env.VITE_TEST_PACK_API + '/packs/check', init)
    const fixture = latest.id === 'broken_pack' ? fixtures.broken_pack : fixtures.void_corsairs
    const result: PackResult = {
      errors: fixture.errors, troops: Object.fromEntries((latest.troops ?? []).filter(t => t.id in fixture.troops).map(t => [t.id, { ...fixture.troops[t.id], breakdown: { baseline: 10 } }])),
      weapon_base: fixture.weapon_base, forces: { corsair_patrol: 401 },
      force_details: { corsair_patrol: { tv: 401, limit: 475, models: 6, findings: [], roster: [
        { troop: 'corsair_captain', count: 1, tv: 86, total_tv: 86, requisition: 7 },
        { troop: 'corsair', count: 3, tv: 45, total_tv: 135, requisition: 4 },
        { troop: 'corsair_gunner', count: 1, tv: 89, total_tv: 89, requisition: 7 },
        { troop: 'corsair_longshot', count: 1, tv: 91, total_tv: 91, requisition: 7 },
      ] } },
      kit: Object.fromEntries(Object.entries(fixture.weapon_base).map(([id, cost]) => [id, { cost }])),
      ranged_choices: Object.fromEntries((latest.weapons?.ranged ?? []).map(w => [w.id, {
        damage: content.building.damage_steps, short_range: Array.from({ length: 60 }, (_, i) => i + 1),
        ap: [0, 1, 2, 3, 4], auto: [0, 1, 2, 3, 4, 5, 6], explosion: [0, 1, 2, 3],
        keywords: content.keywords.weapon.map(k => k.id),
      }])),
    }
    return new Response(JSON.stringify(result))
  }))
  vi.stubGlobal('URL', Object.assign(URL, {
    createObjectURL: vi.fn((blob: Blob) => { exported = blob; return 'blob:test' }),
    revokeObjectURL: vi.fn(),
  }))
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear() })
const button = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const field = (scope: HTMLElement, name: string, value: string | number) =>
  fireEvent.change(within(scope).getByLabelText(name, { exact: true }), { target: { value: String(value) } })
const multi = (scope: HTMLElement, name: string, values: string[]) => {
  const select = within(scope).getByLabelText(name, { exact: true }) as HTMLSelectElement
  // Choose in sequence to preserve the exported order.
  for (const value of values) {
    const option = [...select.options].find(o => o.value === value)
    expect(option, name + ': ' + value).toBeTruthy()
    option!.selected = true
    fireEvent.change(select)
  }
}
const section = (title: string) => screen.getByRole('region', { name: title })
const importPack = async (pack: Pack) => {
  fireEvent.change(screen.getByLabelText('Import pack'), { target: { files: [{ text: async () => JSON.stringify(pack) }] } })
  await screen.findByRole('heading', { name: 'Packs' })
}
function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsText(blob)
  })
}
test('builds Void Corsairs kit and troops, retaining the authored fireteams and force for task 31', async () => {
  render(<Builder content={content} />)
  const scaffold = { ...sample, weapons: { ranged: [], melee: [] }, armour: [], gear: [], grenades: [], troops: [] }
  await importPack(scaffold)
  button('Kit')
  for (const weapon of sample.weapons!.ranged!) {
    button('Add ranged weapon')
    const scope = section('Ranged weapon')
    field(scope, 'ID', weapon.id); field(scope, 'Name', weapon.name); field(scope, 'Weapon class', weapon.class!)
    await waitFor(() => expect((within(scope).getByLabelText('Short range') as HTMLSelectElement).querySelector(`option[value="${weapon.short_range}"]`)).toBeTruthy())
    field(scope, 'Short range', weapon.short_range)
    await waitFor(() => expect((within(scope).getByLabelText('Damage') as HTMLSelectElement).querySelector(`option[value="${weapon.damage}"]`)).toBeTruthy())
    field(scope, 'Damage', weapon.damage)
    await waitFor(() => expect((within(scope).getByLabelText('AP') as HTMLSelectElement).querySelector(`option[value="${weapon.ap}"]`)).toBeTruthy())
    field(scope, 'AP', weapon.ap)
    if (weapon.auto) { await waitFor(() => expect((within(scope).getByLabelText('Auto') as HTMLSelectElement).querySelector(`option[value="${weapon.auto}"]`)).toBeTruthy()); field(scope, 'Auto', weapon.auto) }
    if (weapon.explosion) { await waitFor(() => expect((within(scope).getByLabelText('Explosion') as HTMLSelectElement).querySelector(`option[value="${weapon.explosion}"]`)).toBeTruthy()); field(scope, 'Explosion', weapon.explosion) }
    for (const keyword of weapon.keywords) {
      await waitFor(() => expect((within(scope).getByLabelText('Keywords') as HTMLSelectElement).querySelector(`option[value="${keyword}"]`)).toBeTruthy())
      multi(scope, 'Keywords', [keyword])
    }
    await within(scope).findByText('Base cost: ' + fixtures.void_corsairs.weapon_base[weapon.id])
  }
  for (const w of sample.weapons!.melee!) {
    button('Add melee weapon'); const scope = section('Melee weapon')
    field(scope, 'ID', w.id); field(scope, 'Name', w.name); field(scope, 'Damage', w.damage); field(scope, 'AP', w.ap)
  }
  for (const a of sample.armour!) {
    button('Add armour'); const scope = section('Armour')
    field(scope, 'ID', a.id); field(scope, 'Name', a.name); field(scope, 'Value', a.value); multi(scope, 'Keywords', a.keywords)
  }
  for (const [title, items] of [['Gear', sample.gear!], ['Grenade', sample.grenades!]] as const) for (const item of items) {
    button('Add ' + title.toLowerCase()); const scope = section(title)
    field(scope, 'ID', item.id); field(scope, 'Name', item.name); field(scope, 'Copy of', item.copy_of)
    if (item.text) field(scope, 'Description', item.text)
  }
  button('Troop')
  for (const troop of sample.troops!) {
    button('Add troop'); const scope = section('Troop')
    field(scope, 'ID', troop.id); field(scope, 'Name', troop.name); field(scope, 'Role', troop.role)
    field(scope, 'Rank', troop.rank); field(scope, 'Troop class', troop.class!)
    for (const a of content.core.attributes) field(scope, a.name, troop.stats[a.id]!)
    field(scope, 'Armour', troop.armour); field(scope, 'Weapon', troop.weapon!); field(scope, 'Melee', troop.melee!)
    multi(scope, 'Weapon options', troop.weapon_options ?? [])
    multi(scope, 'Gear', troop.gear); multi(scope, 'Grenades', troop.grenades)
    for (const [id, value] of Object.entries(troop.skills)) {
      field(scope, 'Add skill', id)
      field(scope, content.skills.skills.find(s => s.id === id)!.name, value)
    }
    if (troop.miniatures) field(scope, 'Miniatures', troop.miniatures)
    const expected = fixtures.void_corsairs.troops[troop.id]
    await within(scope).findByText(`${expected.tv} TV · ${expected.requisition} Requisition`)
  }
  button('Packs'); button('Export void_corsairs.ibpack.json')
  expect(JSON.parse(await readBlob(exported!))).toEqual(sample)
  expect(latest).toEqual(sample)
}, 45000)
test('imports broken pack, displays each checker message and survives disabled browser storage', async () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('disabled') })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('disabled') })
  render(<Builder content={content} />)
  await importPack(reference.packs.broken_pack.pack as Pack)
  const messages = await screen.findByRole('list', { name: 'Pack rule messages' })
  for (const subject of reference.packs.broken_pack.error_subjects)
    expect(messages.textContent).toContain(subject + ':')
})

test('builds Corsair fireteams and the patrol force through the screens', async () => {
  render(<Builder content={content} />)
  await importPack({ ...sample, fireteams: [], forces: [] })
  button('Fireteams')
  for (const team of sample.fireteams!) {
    button('Add fireteam')
    const scope = section('Fireteam')
    field(scope, 'ID', team.id); field(scope, 'Name', team.name); field(scope, 'Fireteam type', team.type!)
    field(scope, 'Summary', team.summary!)
    for (const [i, slot] of team.slots!.entries()) {
      button('Add slot')
      field(scope, `Slot ${i + 1} troop`, slot.troop); field(scope, `Slot ${i + 1} count`, slot.count)
    }
  }
  button('Forces'); button('Add force')
  const scope = section('Force')
  const force = sample.forces![0]
  field(scope, 'ID', force.id); field(scope, 'Name', force.name); field(scope, 'Game size', force.size!)
  button('Add fireteam'); field(scope, 'Fireteam 1', force.fireteams![0])
  button('Add character'); field(scope, 'Character 1', force.characters![0])
  await within(scope).findByText('401 TV / 475 TV · 6 models')
  button('Packs'); button('Export void_corsairs.ibpack.json')
  expect(JSON.parse(await readBlob(exported!))).toEqual(sample)
})
test('shows broken team findings beside its slots', async () => {
  render(<Builder content={content} />)
  await importPack(reference.packs.broken_pack.pack as Pack)
  button('Fireteams')
  const messages = await screen.findByRole('list', { name: 'fireteam too_many_specialists errors' })
  expect(messages.textContent).toContain('specialist')
})
test('prints pack and force cards, exact names and roster, Open marking', async () => {
  const original = document.title
  render(<Builder content={content} />)
  await importPack({ ...sample, mode: 'open' })
  button('Print')
  await screen.findByText('Troop Value (TV): 86')
  expect(document.title).toBe('ImperatorBlack_void_corsairs-cards')
  expect(screen.getByRole('region', { name: 'Card page 1' }).querySelectorAll('article')).toHaveLength(4)
  expect(screen.getByRole('region', { name: 'Card page 2' }).querySelectorAll('article')).toHaveLength(3)
  expect(screen.getAllByText('Open', { exact: true })).toHaveLength(7)
  field(document.body, 'Print selection', 'corsair_patrol')
  expect(screen.getByRole('region', { name: 'Card page 1' }).querySelectorAll('article')).toHaveLength(4)
  expect(screen.queryByRole('region', { name: 'Card page 2' })).toBeNull()
  button('Roster')
  expect(document.title).toBe('ImperatorBlack_void_corsairs-roster')
  const roster = screen.getByRole('region', { name: 'Roster sheet' })
  expect(within(roster).getByText('401 TV / 475 TV')).toBeTruthy()
  expect(within(roster).getByRole('rowheader', { name: 'Corsair' }).parentElement?.textContent).toContain('135')
  expect(within(roster).getAllByText('Open', { exact: true })).toHaveLength(4)
  button('Packs')
  expect(document.title).toBe(original)
})
