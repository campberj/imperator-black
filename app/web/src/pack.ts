import type { Armour, Content, MeleeWeapon, RangedWeapon, Troop } from './content'
import { indexContent } from './content'
import { apiFetch } from './transport'

export type PackTroop = Omit<Troop, 'faction'>
export type PackRanged = RangedWeapon & { class?: string }
export type PackCopy = { id: string; name: string; copy_of: string; text?: string }
export type PackTeam = { id: string; name: string; type?: string; summary?: string; slots?: { troop: string; count: number }[] }
export type PackForce = { id: string; name: string; size?: string; fireteams?: string[]; characters?: string[] }
export interface Pack {
  kind: string; format: number; id: string; name: string; author: string; pack_version: number; content_version: string; mode: string
  faction: { name: string; side: string; summary: string }
  weapons?: { ranged?: PackRanged[]; melee?: MeleeWeapon[] }
  armour?: Armour[]; gear?: PackCopy[]; grenades?: PackCopy[]; troops?: PackTroop[]
  fireteams?: PackTeam[]; forces?: PackForce[]
}
export type Price = { tv: number; requisition: number; breakdown: Record<string, number> }
export type RangedChoices = { damage: string[]; short_range: number[]; ap: number[]; auto: number[]; explosion: number[]; keywords: string[] }
export type PackRosterRow = { troop: string; count: number; tv: number; total_tv: number; requisition: number }
export type PackForceSummary = { tv: number; limit: number; models: number; roster: PackRosterRow[]; findings: { code: string; subject?: string; message: string }[] }
export type PackResult = {
  errors: string[]; troops: Record<string, Price>; weapon_base: Record<string, number>; forces: Record<string, number>
  kit: Record<string, { cost: number; per?: string }>; ranged_choices: Record<string, RangedChoices>; troop_fields?: Record<string, Record<string, string[]>>; force_details?: Record<string, PackForceSummary>
}
export type Building = {
  pack: { format: number }; modes: { id: string; name: string; text: string }[]
  faction: { sides: string[] }; damage_steps: string[]
  weapon_classes: { id: string; name: string; text: string; short_range: number[] }[]
  melee_class: { legendary: { damage_max: string; ap_max: number }; text: string }
  armour: { value: number[]; keywords: string[]; text: string }
  open_bounds: { armour: number[]; ap: number[]; attributes: number[]; move: number[]; wounds: number[]; size: number[] }
}
export function newPack(content: Content): Pack {
  return { kind: 'pack', format: content.building.pack.format, id: '', name: '', author: '', pack_version: 1,
    content_version: content.core.version, mode: content.building.modes[0].id, faction: { name: '', side: content.building.faction.sides[0], summary: '' },
    weapons: { ranged: [], melee: [] }, armour: [], gear: [], grenades: [], troops: [], fireteams: [], forces: [] }
}
export function baseline(content: Content): PackTroop {
  const b = content.values.baseline
  return { id: '', name: '', role: '', rank: content.core.ranks[0].id, class: content.rosters.classes?.[0].id,
    stats: Object.fromEntries(content.core.attributes.map(a => [a.id, ({ move: b.move, wounds: b.wounds, size: b.size })[a.id] ?? 0])),
    armour: content.armour.armour.find(a => a.value === 0)?.id ?? '', weapon: null, melee: null, gear: [], grenades: [], skills: {} }
}
export function parsePack(json: string): Pack {
  const data = JSON.parse(json)
  if (!data || typeof data !== 'object' || typeof data.id !== 'string' || typeof data.name !== 'string' ||
    typeof data.content_version !== 'string' || typeof data.mode !== 'string' || !data.faction ||
    typeof data.faction.name !== 'string') throw new Error('Expected a pack JSON document.')
  const arrays = [data.weapons?.ranged, data.weapons?.melee, data.armour, data.gear, data.grenades, data.troops, data.fireteams, data.forces]
  if (arrays.some(items => items !== undefined && (!Array.isArray(items) || items.some(item => !item || typeof item.id !== 'string' || typeof item.name !== 'string'))))
    throw new Error('Pack collections must contain named items with ids.')
  if (data.troops?.some((t: PackTroop) => !t.stats || !Array.isArray(t.gear) || !Array.isArray(t.grenades) || !t.skills))
    throw new Error('Troops must have stats, gear, grenades and skills.')
  return data
}
export async function checkPack(pack: Pack, signal?: AbortSignal): Promise<PackResult> {
  const response = await apiFetch('/packs/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(pack), signal })
  if (!response.ok) throw new Error(`Pack check failed: ${response.status}`)
  return response.json()
}
const storageKey = 'imperator-packs-v1'
export type Draft = { pack: Pack; previous?: PackResult }
export function readDrafts(): Draft[] {
  try {
    const drafts = JSON.parse(localStorage.getItem(storageKey) ?? '[]') as Draft[]
    return drafts.map(d => ({ ...d, pack: parsePack(JSON.stringify(d.pack)) }))
  } catch { return [] }
}
export function saveDrafts(drafts: Draft[]) {
  try { localStorage.setItem(storageKey, JSON.stringify(drafts)) } catch { /* file export is the durable copy */ }
}
export async function sharePack(pack: Pack): Promise<string> {
  const stream = new Blob([JSON.stringify(pack)]).stream().pipeThrough(new CompressionStream('gzip'))
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  const encoded = btoa(Array.from(bytes, b => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  const url = new URL(location.href)
  url.hash = 'builder?pack=' + encoded
  if (url.href.length > 8000) throw new Error('This pack is too large for a share link. Export the file instead.')
  return url.href
}
export async function unpackShare(encoded: string): Promise<Pack> {
  const bytes = Uint8Array.from(atob(encoded.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return parsePack(await new Response(stream).text())
}
export const exportPack = (pack: Pack) => JSON.stringify(pack, null, 2) + '\n'
export function downloadPack(pack: Pack) {
  const href = URL.createObjectURL(new Blob([exportPack(pack)], { type: 'application/json' }))
  const a = document.createElement('a'); a.href = href; a.download = pack.id + '.ibpack.json'; a.click()
  setTimeout(() => URL.revokeObjectURL(href), 0)
}
// Display only: the pack's own kit overlays core kit, never any other saved pack.
export function packContent(content: Content, pack: Pack): Content {
  const merge = <T extends { id: string }>(core: T[], custom: T[]) => [...new Map([...core, ...custom].map(x => [x.id, x])).values()]
  const copies = <T extends { id: string; name: string }>(core: T[], items: PackCopy[]) => items.flatMap(item => {
    const original = core.find(x => x.id === item.copy_of)
    return original ? [{ ...original, id: item.id, name: item.name }] : []
  })
  return { ...content,
    armour: { armour: merge(content.armour.armour, pack.armour ?? []) },
    weapons: { ranged: merge(content.weapons.ranged, pack.weapons?.ranged ?? []), melee: merge(content.weapons.melee, pack.weapons?.melee ?? []),
      thrown: merge(content.weapons.thrown, copies(content.weapons.thrown, pack.grenades ?? [])) },
    gear: { gear: merge(content.gear.gear, copies(content.gear.gear, pack.gear ?? [])) },
    troops: { troops: [...content.troops.troops, ...(pack.troops ?? []).map(t => ({ ...t, faction: pack.id }))] },
    factions: { ...content.factions, factions: [...content.factions.factions, { ...pack.faction, id: pack.id, side: pack.faction.side as 'player' | 'enemy' }] },
  }
}
export const packLookup = (content: Content, pack: Pack) => indexContent(packContent(content, pack))
