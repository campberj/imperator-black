import { useEffect, useMemo, useState } from 'react'
import type { Content, Lookup, Troop } from '../content'
import { useHashParams } from '../routes'
import { campaignRequest, type Arc, type CampaignDefinition, type CampaignState, type CampaignSummary, type Effects, type Fate, type Selection } from '../campaign'
import { useForceCheck, type Plan, type Team } from '../force'
import { Table } from '../components/Table'
import { UnitCard } from '../components/UnitCard'
import { MissionSheet } from './Missions'

type Command = (command: string, body?: unknown) => Promise<void>
const blankFate = (soldier: string): Fate => ({ soldier, down: false, dead: false, captured: false, bleedingOrCritical: false, medic: false, objective: false, enemyDown: false })
const href = (id: string) => `#campaigns/${id}`
function printCampaign(kind: 'mission' | 'cards') {
  document.body.dataset.campaignPrint = kind
  try { window.print() } finally { delete document.body.dataset.campaignPrint }
}

export function Campaigns({ content, lookup }: { content: Content; lookup: Lookup }) {
  const id = useHashParams().get('id')
  return id ? <CampaignGame key={id} id={id} content={content} lookup={lookup} /> : <CampaignList />
}

function CampaignList() {
  const [list, setList] = useState<CampaignSummary[]>()
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const abort = new AbortController()
    campaignRequest<CampaignSummary[]>('/campaigns', undefined, abort.signal).then(setList).catch(e => { if (!abort.signal.aborted) setError(String(e)) })
    return () => abort.abort()
  }, [])
  async function create() {
    setBusy(true)
    try {
      const state = await campaignRequest<CampaignState>('/campaigns', { name })
      window.location.hash = href(state.id)
    } catch (e) { setError(String(e)) } finally { setBusy(false) }
  }
  return <section className="campaign-game"><h2>Solo campaigns</h2><p className="meta">Development server · saved on this installation</p>
    {error && <p role="alert" className="error">{error}</p>}
    <form className="filters" onSubmit={e => { e.preventDefault(); void create() }}>
      <label>Campaign name<input value={name} required onChange={e => setName(e.target.value)} /></label>
      <button disabled={busy || !name.trim()}>Create campaign</button>
    </form>
    {list ? list.length ? <Table title="Saved campaigns" headers={['Campaign', 'Content version']} rows={list.map(c => [<a key={c.id} href={href(c.id)}>{c.name}</a>, c.contentVersion])} /> : <p>No saved campaigns yet.</p> : <p>Loading campaigns…</p>}
  </section>
}

function CampaignGame({ id, content, lookup }: { id: string; content: Content; lookup: Lookup }) {
  const [state, setState] = useState<CampaignState>()
  const [definition, setDefinition] = useState<CampaignDefinition>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const abort = new AbortController()
    campaignRequest<CampaignState>(`/campaigns/${id}`, undefined, abort.signal).then(setState).catch(e => { if (!abort.signal.aborted) setError(String(e)) })
    return () => abort.abort()
  }, [id])
  const definitionId = state?.arc?.definitionId
  useEffect(() => {
    if (!definitionId) return
    const abort = new AbortController()
    campaignRequest<CampaignDefinition>(`/campaign-definitions/${definitionId}`, undefined, abort.signal).then(setDefinition).catch(e => { if (!abort.signal.aborted) setError(String(e)) })
    return () => abort.abort()
  }, [definitionId])
  const command: Command = async (name, body = {}) => {
    setBusy(true); setError('')
    try { setState(await campaignRequest<CampaignState>(`/campaigns/${id}/${name}`, body)) }
    catch (e) { setError(String(e)) } finally { setBusy(false) }
  }
  const a = state?.arc
  const selected = definition?.missions.find(m => m.label === a?.brief?.label)
  return <section className="campaign-game">
    <div className="campaign-top"><a href="#campaigns">← Saved campaigns</a>{state && <span className="meta">Saved · revision {state.version} · content v{state.contentVersion}</span>}</div>
    <h2 className="campaign-title">{state?.name ?? 'Campaign'}</h2>
    {error && <p role="alert" className="error">{error}</p>}
    {!state ? <p>Loading campaign…</p> : !a ? <Start content={content} busy={busy} command={command} /> : !definition ? <p>Loading campaign definition…</p> : <>
      <ArcFlow arc={a} definition={definition} />
      {a.phase === 'hub' && <Hub arc={a} definition={definition} lookup={lookup} busy={busy} command={command} />}
      {a.phase === 'briefed' && selected && <Briefing key={selected.label} arc={a} mission={selected.mission} content={content} lookup={lookup} busy={busy} command={command} />}
      {a.phase === 'deployed' && selected && <Debrief key={selected.label} arc={a} mission={selected.mission} content={content} lookup={lookup} busy={busy} command={command} />}
      {a.phase === 'reported' && <AfterAction arc={a} definition={definition} content={content} lookup={lookup} busy={busy} command={command} />}
      {a.phase === 'ended' && <End arc={a} lookup={lookup} />}
    </>}
  </section>
}

function Start({ content, busy, command }: { content: Content; busy: boolean; command: Command }) {
  const [definitions, setDefinitions] = useState<CampaignDefinition[]>([])
  const [definition, setDefinition] = useState<CampaignDefinition>()
  const [id, setId] = useState('')
  const [selection, setSelection] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    const abort = new AbortController()
    campaignRequest<CampaignDefinition[]>('/campaign-definitions', undefined, abort.signal).then(rows => {
      if (abort.signal.aborted) return
      const eligible = rows.filter(d => d.source === 'bespoke' && d.format === 'short_arc')
      setDefinitions(eligible); setId(eligible[0]?.id ?? '')
    }).catch(e => { if (!abort.signal.aborted) setError(String(e)) })
    return () => abort.abort()
  }, [])
  useEffect(() => {
    if (!id) return
    const abort = new AbortController()
    campaignRequest<CampaignDefinition>(`/campaign-definitions/${id}`, undefined, abort.signal).then(d => { if (!abort.signal.aborted) { setDefinition(d); setSelection(d.force_selection) } }).catch(e => { if (!abort.signal.aborted) setError(String(e)) })
    return () => abort.abort()
  }, [id])
  const settings = content.campaign?.force_selection ?? []
  return <section><h3>Start a short arc</h3>{error && <p role="alert">{error}</p>}
    <div className="filters"><label>Campaign definition<select value={id} onChange={e => setId(e.target.value)}>{definitions.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
      <label>Force selection<select aria-label="Force selection" value={selection} onChange={e => setSelection(e.target.value)}>{settings.map(s => <option value={s.id} key={s.id}>{s.name}</option>)}</select></label></div>
    <p>{definition?.summary}</p><p className="meta">{settings.find(s => s.id === selection)?.deploy}</p>
    <button disabled={busy || !definition || definition.id !== id || !selection} onClick={() => void command('start', { definitionId: id, forceSelection: selection })}>Start arc</button>
  </section>
}

function ArcFlow({ arc, definition }: { arc: Arc; definition: CampaignDefinition }) {
  return <section aria-label="Arc flow" className="arc-flow">
    {definition.missions.map(m => {
      const done = arc.history.find(r => r.label === m.label)
      const active = m.label === arc.next && arc.phase !== 'ended' || m.label === arc.brief?.label && arc.phase === 'deployed'
      return <div key={m.label} className={done ? 'arc-done' : active ? 'arc-active' : ''}><b>Mission {m.label}</b><span>{m.mission.title.split(': ').at(-1)}</span><small>{done ? done.grade : active ? 'Next / current' : 'Not played'}</small></div>
    })}
  </section>
}
function Roster({ arc, lookup }: { arc: Arc; lookup: Lookup }) {
  const teams = [...new Set(arc.roster.map(s => s.fireteam))]
  return <section><h3>Roster</h3>{teams.length ? teams.map(team => <div key={team ?? 'alone'}>
    <Table title={arc.teams?.find(t => t.id === team)?.name ?? (team ? `Fireteam ${team}` : 'Unattached')} headers={['Soldier', 'Profile / rank', 'XP', 'Injuries / advances', 'Missions out', 'Status']} rows={arc.roster.filter(s => s.fireteam === team).map(s => [s.name, `${lookup.troops.get(s.troop)?.name ?? s.troop} · ${s.rank}`, s.xp, [...s.injuries.map(i => i.text), ...s.advances.map(v => v.choice)].join(' · ') || '—', s.missionsOut, s.replacedStatus ? `${s.status} (${s.replacedStatus})` : s.status])} />
  </div>) : <p>No soldiers enlisted yet. Name them on their first deployment.</p>}</section>
}
function Hub({ arc, definition, lookup, busy, command }: { arc: Arc; definition: CampaignDefinition; lookup: Lookup; busy: boolean; command: Command }) {
  return <><h3>Campaign hub</h3><p>{definition.summary}</p><Roster arc={arc} lookup={lookup} />
    <section className="campaign-panel"><h3>Next tasking</h3><p>{definition.missions.find(m => m.label === arc.next)?.mission.title}</p>
      {arc.history.length > 0 && <p>{arc.history.at(-1)?.report}</p>}
      <button disabled={busy || arc.pending.length > 0} onClick={() => void command('brief')}>Brief mission {arc.next}</button>
    </section></>
}
function EffectList({ effects }: { effects: Effects }) {
  const rows = [['Initiative', effects.initiative], ['Alert start adjustment', effects.alertStart], ['Force TV adjustment', effects.forceTv], ['Remove contacts', effects.removeContacts]].filter(([, v]) => v != null)
  return rows.length ? <dl className="campaign-effects">{rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl> : <p className="meta">No carried effects.</p>
}
function Briefing({ arc, mission, content, lookup, busy, command }: { arc: Arc; mission: CampaignDefinition['missions'][number]['mission']; content: Content; lookup: Lookup; busy: boolean; command: Command }) {
  const b = arc.brief!
  return <><h3>Briefing · Mission {b.label}</h3><h2>{b.title}</h2><p>{mission.situation}</p>
    <section className="campaign-panel"><h3>Carried effects</h3><EffectList effects={b.effects} /><b>{b.tv} TV · {b.models} models</b></section>
    <details className="campaign-mission"><summary>Mission sheet and cards to print</summary><button type="button" className="campaign-print-button" onClick={() => printCampaign('mission')}>Print mission sheet</button><MissionSheet mission={mission} content={content} lookup={lookup} /></details>
    <CampaignDeployment arc={arc} content={content} lookup={lookup} command={command} busy={busy} />
  </>
}
function CampaignDeployment({ arc, content, lookup, command, busy }: { arc: Arc; content: Content; lookup: Lookup; command: Command; busy: boolean }) {
  const [selected, setSelected] = useState<Selection[]>([])
  const [teams, setTeams] = useState<Team[]>(arc.teams ?? [])
  const troops = content.troops.troops.filter(t => t.faction === arc.faction)
  const [troop, setTroop] = useState(troops[0]?.id ?? '')
  const [name, setName] = useState('')
  const [group, setGroup] = useState(arc.forceSelection === 'fireteam' ? '' : '1')
  const standards = content.rosters.teams.filter(t => t.faction === arc.faction)
  const types = content.rosters.fireteam_types ?? []
  const [standard, setStandard] = useState(standards[0]?.id ?? '')
  const [type, setType] = useState(types[0]?.id ?? '')
  const byTeam = arc.forceSelection === 'fireteam'
  const b = arc.brief!
  const plan = useMemo<Plan>(() => {
    const ordinary = selected.filter(s => lookup.troops.get(s.troop)?.class !== 'character')
    return { name: b.title, faction: arc.faction, setting: arc.forceSelection, source: 'mission', sourceId: b.missionId, tvLimit: b.tv, modelLimit: b.models,
      fireteams: byTeam ? teams.filter(t => ordinary.some(s => s.fireteam === t.id)).map(t => ({ ...t, slots: [...new Set(ordinary.filter(s => s.fireteam === t.id).map(s => s.troop))].map(troop => ({ troop, count: ordinary.filter(s => s.fireteam === t.id && s.troop === troop).length })) })) : [],
      soldiers: byTeam ? [] : ordinary.map(s => ({ troop: s.troop, group: Number(s.fireteam) })),
      characters: selected.filter(s => lookup.troops.get(s.troop)?.class === 'character').map(s => ({ troop: s.troop, joins: s.fireteam ?? undefined })) }
  }, [selected, teams, byTeam, arc.faction, arc.forceSelection, b, lookup])
  const { result, error } = useForceCheck(plan)
  const newId = () => `team-${crypto.randomUUID()}`
  function addTeam() {
    const t = standards.find(s => s.id === standard)
    if (!t) return
    const id = newId()
    setTeams(prev => [...prev, { id, name: t.name, type: t.type ?? '', standard: t.id, slots: [] }]); setGroup(id)
    setSelected(prev => [...prev, ...t.slots.flatMap(s => Array.from({ length: s.count }, () => ({ name: '', troop: s.troop, fireteam: id })))])
  }
  function addSoldier() {
    const character = lookup.troops.get(troop)?.class === 'character'
    setSelected(prev => [...prev, { name: name.trim(), troop, fireteam: group || (character ? null : '') }]); setName('')
  }
  const valid = selected.length > 0 && selected.every(s => s.name.trim().length > 0 && (lookup.troops.get(s.troop)?.class === 'character' || !!s.fireteam)) && new Set(selected.map(s => s.name.trim())).size === selected.length
  return <section className="campaign-panel campaign-deployment"><h3>Force planner · deployment</h3><p className="meta">{content.campaign?.force_selection?.find(s => s.id === arc.forceSelection)?.deploy}</p>
    <div className="planner-summary" aria-live="polite">{result ? <><b>{result.tv} / {b.tv} TV</b> · {result.models} / {b.models} models</> : 'Checking force…'}</div>
    {error && <p role="alert">{error}</p>}{result?.findings.map((f, i) => <p className="error" key={i}>{f.message}</p>)}
    {arc.roster.length > 0 && <><h4>Available roster</h4>{arc.roster.map(s => <label className="campaign-check" key={s.name}><input type="checkbox" disabled={s.status !== 'fit'} checked={selected.some(x => x.name === s.name)} onChange={e => setSelected(prev => e.target.checked ? [...prev, { name: s.name, troop: s.troop, fireteam: s.fireteam }] : prev.filter(x => x.name !== s.name))} />{s.name} · {lookup.troops.get(s.troop)?.name} · {s.status}</label>)}</>}
    {byTeam && <div className="filters"><label>Standard fireteam<select value={standard} onChange={e => setStandard(e.target.value)}>{standards.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label><button onClick={addTeam}>Add standard fireteam</button>
      <label>Fireteam type<select value={type} onChange={e => setType(e.target.value)}>{types.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label><button onClick={() => { const id = newId(); setTeams(prev => [...prev, { id, name: `${types.find(t => t.id === type)?.name} ${prev.length + 1}`, type, slots: [] }]); setGroup(id) }}>Build fireteam</button></div>}
    <div className="filters"><label>New soldier name<input value={name} onChange={e => setName(e.target.value)} /></label><label>Troop<select aria-label="Troop" value={troop} onChange={e => setTroop(e.target.value)}>{troops.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
      {byTeam ? <label>Fireteam<select value={group} onChange={e => setGroup(e.target.value)}><option value="">Unattached character</option>{teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label> : <label>Fireteam number (blank if lone character)<input type="number" min="1" value={group} onChange={e => setGroup(e.target.value)} /></label>}
      <button disabled={!name.trim() || (byTeam && group !== '' && !teams.some(t => t.id === group))} onClick={addSoldier}>Add soldier</button></div>
    {selected.length > 0 && <Table title="Selected soldiers" headers={['Name', 'Troop', 'Fireteam', 'Selection']} rows={selected.map((s, i) => [
      <input key={i} aria-label={`Soldier name ${i+1}`} value={s.name} readOnly={arc.roster.some(r => r.name === s.name)} onChange={e => setSelected(prev => prev.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} />,
      lookup.troops.get(s.troop)?.name ?? s.troop, byTeam ? teams.find(t => t.id === s.fireteam)?.name ?? 'Alone' : <input aria-label={`Group ${i+1}`} key={i} type="number" min="1" value={s.fireteam ?? ''} onChange={e => setSelected(prev => prev.map((x,j) => j === i ? { ...x, fireteam: e.target.value || null } : x))} />,
      <button key={i} onClick={() => setSelected(prev => prev.filter((_,j) => j !== i))}>Remove</button>
    ])} />}
    <button disabled={busy || !valid || !result || result.findings.length > 0} onClick={() => void command('deploy', { soldiers: selected.map(s => ({ ...s, name: s.name.trim() })), fireteams: plan.fireteams })}>Deploy force</button>
  </section>
}

function SoldierCards({ arc, content, lookup }: { arc: Arc; content: Content; lookup: Lookup }) {
  const deployed = arc.roster.filter(s => arc.deployment?.soldiers.includes(s.name))
  return <details className="campaign-cards"><summary>Deployed soldier cards</summary><button type="button" className="campaign-print-button" onClick={() => printCampaign('cards')}>Print soldier cards</button>
    <div className="cards">{deployed.map(s => {
      const profile = lookup.troops.get(s.troop)
      if (!profile) return null
      const stats = { ...profile.stats, ...Object.fromEntries(Object.entries(s.attributes).map(([key, value]) => [key.toLowerCase(), value])) }
      const troop = { ...profile, name: `${s.name} · ${profile.name}`, rank: s.rank, stats, skills: s.skills } as Troop
      return <UnitCard key={s.name} troop={troop} content={content} lookup={lookup} />
    })}</div></details>
}

const fateFields: { id: Exclude<keyof Fate, 'soldier'>; label: string }[] = [
  { id: 'down', label: 'Down at any point' }, { id: 'dead', label: 'Dead' }, { id: 'captured', label: 'Captured' },
  { id: 'bleedingOrCritical', label: 'Bleeding / Critical' }, { id: 'medic', label: 'Medic treated' }, { id: 'objective', label: 'Objective done' }, { id: 'enemyDown', label: 'Enemy Down' },
]
function Debrief({ arc, mission, content, lookup, busy, command }: { arc: Arc; mission: CampaignDefinition['missions'][number]['mission']; content: Content; lookup: Lookup; busy: boolean; command: Command }) {
  const dep = arc.deployment!
  const [fates, setFates] = useState(() => dep.soldiers.map(blankFate))
  const [grade, setGrade] = useState(mission.next[0]?.grade ?? '')
  const [citation, setCitation] = useState(dep.soldiers[0] ?? '')
  const [deed, setDeed] = useState('')
  const [seed] = useState(() => crypto.getRandomValues(new Int32Array(1))[0])
  return <><h3>Debrief · Mission {arc.brief?.label}</h3><p>Play the mission on the tabletop, then enter its outcome.</p><p className="meta">{dep.tv} TV · {dep.models} models deployed</p>
    <details className="campaign-mission"><summary>Mission sheet</summary><button className="campaign-print-button" onClick={() => printCampaign('mission')}>Print mission sheet</button><MissionSheet mission={mission} content={content} lookup={lookup} /></details>
    <SoldierCards arc={arc} content={content} lookup={lookup} />
    <form className="campaign-panel" onSubmit={e => { e.preventDefault(); void command('report', { grade, fates, citation, citationDeed: deed, seed }) }}>
      <label>Mission grade<select aria-label="Mission grade" value={grade} onChange={e => setGrade(e.target.value)}>{mission.next.map(n => <option key={n.grade} value={n.grade}>{n.grade}</option>)}</select></label>
      <p>{mission.grades?.find(g => g.grade === grade)?.text}</p>
      <Table title="Soldier fates" headers={['Soldier', ...fateFields.map(x => x.label)]} rows={fates.map((f, i) => [f.soldier, ...fateFields.map(field => <input type="checkbox" key={field.id} aria-label={`${f.soldier}: ${field.label}`} checked={f[field.id]} onChange={e => setFates(prev => prev.map((v, j) => j === i ? { ...v, [field.id]: e.target.checked } : v))} />)])} />
      <div className="filters"><label>Citation<select value={citation} onChange={e => setCitation(e.target.value)}>{dep.soldiers.map(s => <option key={s}>{s}</option>)}</select></label><label>Deed<input required value={deed} onChange={e => setDeed(e.target.value)} /></label></div>
      <button disabled={busy || !deed.trim()}>Report mission</button>
    </form>
  </>
}
function AfterAction({ arc, definition, content, lookup, busy, command }: { arc: Arc; definition: CampaignDefinition; content: Content; lookup: Lookup; busy: boolean; command: Command }) {
  const report = arc.history.at(-1)!
  const [replacement, setReplacement] = useState('')
  const [choice, setChoice] = useState('')
  const [newName, setNewName] = useState('')
  const eligible = arc.roster.filter(s => ['dead', 'captured', 'injured'].includes(s.status) && lookup.troops.get(s.troop)?.class !== 'character' && !arc.pending.some(p => p.soldier === s.name))
  const p = arc.pending[0]
  return <><h3>After-action · Mission {report.label}</h3><section className="campaign-panel"><b>{report.grade}</b><p>{report.report}</p><p>Citation: {report.citation} — {report.citationDeed}</p><span className="meta">Roll seed {report.seed}</span></section>
    <Table title="Injuries, experience and advances" headers={['Soldier', 'Injury rolls', 'XP awarded', 'Advances']} rows={arc.experience.map(x => {
      const f = report.fates.find(f => f.soldier === x.soldier)
      const s = arc.roster.find(s => s.name === x.soldier)!
      const injury = f?.down && !f.dead && !f.captured ? s.injuries.at(-1) : undefined
      return [s.name, injury ? `${injury.a} + ${injury.b}${injury.modifiers.map(m => ` (${m.value > 0 ? '+' : ''}${m.value}: ${m.text})`).join('')} = ${injury.total}. ${injury.text}${injury.attribute ? ` · ${injury.attributeRoll}: ${injury.attribute}` : ''}` : s.status,
        <span key="xp">+{x.amount} XP · {x.reasons.join('; ')}</span>, s.advances.map(a => `Roll ${a.roll}: ${a.choice}`).join('; ') || '—']
    })} />
    {p && <section className="campaign-panel"><h3>Choose advance · {p.soldier}</h3><p>Roll {p.roll}</p><label>Advance<select aria-label="Advance" value={choice} onChange={e => setChoice(e.target.value)}><option value="">Choose…</option>{p.options.map(o => <option key={o.id} value={o.id}>{o.id} · {o.text}</option>)}</select></label><button disabled={busy || !p.options.some(o => o.id === choice)} onClick={() => { void command('advance', { soldier: p.soldier, choice }); setChoice('') }}>Confirm advance</button></section>}
    {eligible.length > 0 && <section className="campaign-panel"><h3>Replacements</h3><p>{content.campaign?.short_arc?.text.find(t => t.startsWith('Replacements:'))}</p><div className="filters"><label>Unavailable soldier<select value={replacement} onChange={e => setReplacement(e.target.value)}><option value="">Choose…</option>{eligible.map(s => <option key={s.name}>{s.name}</option>)}</select></label><label>Replacement name<input value={newName} onChange={e => setNewName(e.target.value)} /></label>
      <button disabled={busy || !newName.trim() || !eligible.some(s => s.name === replacement)} onClick={() => { void command('replace', { soldier: replacement, name: newName, troop: eligible.find(s => s.name === replacement)?.troop }); setReplacement(''); setNewName('') }}>Replace soldier</button></div></section>}
    <section className="campaign-panel"><h3>Carried effects</h3><EffectList effects={arc.effects} /></section><Hub arc={arc} definition={definition} lookup={lookup} busy={busy} command={command} />
  </>
}
function End({ arc, lookup }: { arc: Arc; lookup: Lookup }) {
  const honour = arc.roster.filter(s => s.status === 'dead' || s.replacedStatus === 'dead')
  return <><h3>Arc complete</h3><section className="campaign-panel campaign-result"><span className="meta">Final result</span><h2>{arc.result?.grade}</h2><p>{arc.result?.text}</p></section>
    <Table title="Mission history" headers={['Mission', 'Grade', 'Report']} rows={arc.history.map(r => [r.label, r.grade, r.report])} />
    <section className="campaign-panel"><h3>Roll of honour</h3>{honour.length ? <ul>{honour.map(s => <li key={s.name}>{s.name} · {lookup.troops.get(s.troop)?.name}</li>)}</ul> : <p>No soldiers lost.</p>}</section><Roster arc={arc} lookup={lookup} /></>
}
