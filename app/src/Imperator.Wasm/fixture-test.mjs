import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { builderApi } from './bin/Release/net10.0/browser-wasm/AppBundle/main.mjs'

const read = name => JSON.parse(readFileSync(new URL('../../tests/Imperator.Core.Tests/Fixtures/' + name, import.meta.url), 'utf8'))
const api = await builderApi()
const troopFixture = read('troop-values-reference.json')
const sorted = items => [...items].sort()
const rows = Object.fromEntries(JSON.parse(api.AllTroops()).map(({ troop, tv, requisition }) => [troop, { tv, requisition }]))
assert.deepEqual(rows, troopFixture.troops)
for (const [id, expected] of Object.entries(troopFixture.troops)) {
  const { tv, requisition } = JSON.parse(api.PriceTroop(id, '{}'))
  assert.deepEqual({ tv, requisition }, expected, id)
}
const packs = read('pack-reference.json')
for (const [id, fixture] of Object.entries(packs.packs)) {
  const result = JSON.parse(api.CheckPack(JSON.stringify(fixture.pack)))
  assert.deepEqual(sorted(new Set(result.errors.map(error => error.split(':')[0]))), sorted(fixture.error_subjects), id)
  assert.deepEqual(Object.fromEntries(Object.entries(result.troops).map(([id, { tv, requisition }]) => [id, { tv, requisition }])), fixture.troops, id)
  assert.deepEqual(result.weapon_base, fixture.weapon_base, id)
  if (id === 'void_corsairs') assert.equal(result.forces.corsair_patrol, 401)
}
const content = JSON.parse(api.ContentJson())
assert.equal(api.ContentVersion(), content.core.version)
assert.ok(JSON.parse(api.FireteamsReference()).fireteams.length > 0)
const plan = { name: 'Gym 2', faction: 'republic', setting: 'fireteam', source: 'custom', tvLimit: 475, modelLimit: 8,
  fireteams: [{ id: 'clone-1', name: 'Clone trooper squad', type: 'line', standard: 'clone_squad', slots: [
    { troop: 'rep_clone_sergeant', count: 1 }, { troop: 'rep_clone_trooper', count: 3 }, { troop: 'rep_clone_heavy', count: 1 }] }],
  characters: [{ troop: 'rep_ahsoka', joins: 'clone-1' }], soldiers: [] }
const force = JSON.parse(api.CheckForce(JSON.stringify(plan)))
assert.equal(force.tv, 381)
assert.equal(force.models, 6)
assert.deepEqual(force.findings, [])
assert.ok(JSON.parse(api.CheckForce(JSON.stringify({ ...plan, tvLimit: 350 }))).findings.some(f => f.code === 'over_tv'))
console.log(`WASM: all ${Object.keys(rows).length} core troops, ${Object.keys(packs.packs).length} packs, fireteams and force checks passed.`)
