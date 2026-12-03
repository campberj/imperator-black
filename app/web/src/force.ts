import { useEffect, useState } from 'react'
import { apiFetch } from './transport'

export type Slot = { troop: string; count: number; weapon?: string; armour?: string; gear?: string[] }
export type Team = { id: string; name: string; type: string; standard?: string; slots: Slot[] }
export type Character = { troop: string; joins?: string; weapon?: string; armour?: string; gear?: string[] }
export type Soldier = { troop: string; group: number; weapon?: string; armour?: string; gear?: string[] }
export type Plan = { name: string; faction: string; setting: 'fireteam' | 'soldier'; source: string; sourceId?: string; tvLimit?: number; modelLimit?: number; fireteams: Team[]; characters: Character[]; soldiers: Soldier[] }
export type Result = { tv: number; models: number; fireteams: number; characters: number; findings: { code: string; subject?: string; message: string }[]; team_totals: { id: string; tv: number; models: number }[]; character_totals: { index: number; tv: number }[]; troop_values: Record<string, number> }

/** Task 20 Core force checker; shared by the ordinary and campaign planners. */
export function useForceCheck(plan: Plan) {
  const [checked, setChecked] = useState<{ plan: Plan; result: Result }>()
  const [error, setError] = useState('')
  useEffect(() => {
    const abort = new AbortController()
    const timer = window.setTimeout(() => {
      apiFetch('/forces/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(plan), signal: abort.signal })
        .then(async r => { if (!r.ok) throw new Error(`Force check: ${r.status}`); return await r.json() as Result })
        .then(result => { if (!abort.signal.aborted) { setChecked({ plan, result }); setError('') } })
        .catch(e => { if (!abort.signal.aborted) setError(String(e)) })
    }, 180)
    return () => { window.clearTimeout(timer); abort.abort() }
  }, [plan])
  return { result: checked?.plan === plan ? checked.result : undefined, error }
}
