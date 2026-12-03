import { apiFetch } from './transport'
import type { Mission } from './mission'
import type { Team, Plan } from './force'

export type CampaignSummary = { id: string; name: string; version: number; contentVersion: string }
export type CampaignDefinition = { id: string; name: string; format: string; source: string; faction: string; summary: string; force_selection: 'fireteam' | 'soldier'; start: string; missions: { label: string; file: string; mission: Mission & { next: { grade: string; to: string; report: string; text: string }[] } }[]; results: { grade: string; text: string }[] }
export type Effects = { initiative?: string | null; alertStart?: number | null; forceTv?: number | null; removeContacts?: number | null }
export type Injury = { a: number; b: number; modifiers: { value: number; text: string }[]; total: number; id: string; text: string; attributeRoll?: number; attribute?: string }
export type Advance = { roll: number; choice: string; text: string }
export type Soldier = { name: string; troop: string; fireteam: string | null; status: string; xp: number; missionsOut: number; attributes: Record<string, number | null>; skills: Record<string, number>; rank: string; injuries: Injury[]; advances: Advance[]; replacedStatus?: string | null }
export type Fate = { soldier: string; down: boolean; dead: boolean; captured: boolean; bleedingOrCritical: boolean; medic: boolean; objective: boolean; enemyDown: boolean }
export type Report = { label: string; grade: string; report: string; next: string; effects: Effects; fates: Fate[]; citation: string; citationDeed: string; seed: number }
export type Pending = { soldier: string; roll: number; options: { id: string; text: string }[] }
export type Arc = { definitionId: string; contentVersion: string; faction: string; forceSelection: 'fireteam' | 'soldier'; phase: 'hub' | 'briefed' | 'deployed' | 'reported' | 'ended'; next: string; effects: Effects; roster: Soldier[]; history: Report[]; brief: { label: string; missionId: string; title: string; effects: Effects; tv: number; models: number } | null; deployment: { soldiers: string[]; plan: Plan; tv: number; models: number } | null; experience: { soldier: string; amount: number; reasons: string[]; updated: Soldier }[]; pending: Pending[]; result: { grade: string; text: string } | null; teams: Team[] | null }
export type CampaignState = CampaignSummary & { arc: Arc | null }
export type Selection = { name: string; troop: string; fireteam: string | null }

export async function campaignRequest<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await apiFetch(path, body === undefined ? { signal } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal })
  if (!response.ok) {
    const error = await response.json().catch(() => ({})) as { error?: string; detail?: string }
    throw new Error(error.error ?? error.detail ?? `Campaign API: ${response.status}`)
  }
  return response.json() as Promise<T>
}
