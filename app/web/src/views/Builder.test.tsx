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
      weapon_base: fixture.weapon_base, forces: {},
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
