import { useEffect, useMemo, useState } from 'react'
import type { Content } from '../content'
import {
  baseline, checkPack, downloadPack, newPack, packContent, packLookup, parsePack, readDrafts, saveDrafts, sharePack, unpackShare,
  type Draft, type Pack, type PackResult, type PackTroop, type PackRanged, type PackCopy,
} from '../pack'
import { useHashParams } from '../routes'
import { PackPrint } from './PackPrint'
import { UnitCard } from '../components/UnitCard'

type Props = { pack: Pack; content: Content; result?: PackResult; onChange: (p: Pack) => void }
type Item = { id: string; name: string }
type Choice = { id: string; name: string }
const choices = (values: string[]) => values.map(id => ({ id, name: id }))
const numbers = (values: number[]) => choices(values.map(String))
const range = ([min, max]: number[]) => Array.from({ length: max - min + 1 }, (_, i) => min + i)
const replace = <T,>(items: T[], i: number, item: T) => items.map((x, j) => j === i ? item : x)
const remove = <T,>(items: T[], i: number) => items.filter((_, j) => j !== i)

function Text({ label, value, onChange }: { label: string; value?: string; onChange: (v: string) => void }) {
  return <label>{label}<input value={value ?? ''} onChange={e => onChange(e.target.value)} /></label>
}
function NumberField({ label, value, onChange, min, max }: { label: string; value: number | null; onChange: (v: number | null) => void; min?: number; max?: number }) {
  return <label>{label}<input type="number" value={value ?? ''} min={min} max={max} onChange={e => onChange(e.target.value === '' ? null : Number(e.target.value))} /></label>
}
function Select({ label, value, options, onChange, empty }: { label: string; value?: string | null; options: Choice[]; onChange: (v: string) => void; empty?: string }) {
  const v = value ?? ''
  return <label>{label}<select aria-label={label} value={v} onChange={e => onChange(e.target.value)}>
    {empty !== undefined && <option value="">{empty}</option>}
    {v && !options.some(x => x.id === v) && <option value={v} disabled>{v} (current)</option>}
    {!v && empty === undefined && <option value="" disabled>Choose…</option>}
    {options.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
  </select></label>
}
function Multi({ label, value, options, onChange }: { label: string; value: string[]; options: Choice[]; onChange: (v: string[]) => void }) {
  return <label>{label}<select aria-label={label} multiple size={Math.min(5, Math.max(2, options.length))} value={value} onChange={e => { const selected = [...e.target.selectedOptions].map(o => o.value); onChange([...value.filter(v => selected.includes(v)), ...selected.filter(v => !value.includes(v))]) }}>
    {options.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
    {value.filter(id => !options.some(x => x.id === id)).map(id => <option key={id} value={id}>{id} (current)</option>)}
  </select></label>
}
function Identity<T extends Item>({ item, onChange }: { item: T; onChange: (v: T) => void }) {
  return <><Text label="ID" value={item.id} onChange={id => onChange({ ...item, id })} /><Text label="Name" value={item.name} onChange={name => onChange({ ...item, name })} /></>
}
function Messages({ result, subject }: { result?: PackResult; subject: string }) {
  const errors = result?.errors.filter(e => e.split(':', 1)[0] === subject || e.split(':', 1)[0] === subject.replace(/ (.*)$/, " '$1'")) ?? []
  return errors.length ? <ul className="builder-errors" aria-label={subject + ' errors'}>{errors.map((e, i) => <li key={i}>{e}</li>)}</ul> : null
}
function KitPrice({ result, id }: { result?: PackResult; id: string }) {
  const price = result?.kit?.[id]
  return <p className="builder-price">{price ? price.per === 'survival' ? `Survival × ${price.cost} (baseline Wounds)` :
    `Base cost: ${price.cost}${price.per ? ' × ' + price.per + ' multiplier' : ''}` : 'Awaiting price…'}</p>
}
function Collection<T extends Item>({ title, items, onChange, create, render }: { title: string; items: T[]; onChange: (v: T[]) => void; create: () => T; render: (item: T, edit: (v: T) => void) => React.ReactNode }) {
  const [selected, setSelected] = useState(0)
  const index = Math.min(selected, items.length - 1)
  const item = items[index]
  return <section className="builder-section" aria-label={title}>
    <h3>{title}</h3>
    <div className="builder-toolbar"><button type="button" onClick={() => { onChange([...items, create()]); setSelected(items.length) }}>Add {title.toLowerCase()}</button>
      {items.length > 0 && <label>Editing<select value={index} onChange={e => setSelected(Number(e.target.value))}>
        {items.map((x, i) => <option key={i} value={i}>{x.name || x.id || `Untitled ${i + 1}`}</option>)}
      </select></label>}
      {item && <button type="button" onClick={() => { onChange(remove(items, index)); setSelected(Math.max(0, index - 1)) }}>Remove</button>}
    </div>
    {item && <div key={index} className="builder-form">{render(item, v => onChange(replace(items, index, v)))}</div>}
  </section>
}
function RangedEditor({ item, edit, content, result }: { item: PackRanged; edit: (v: PackRanged) => void; content: Content; result?: PackResult }) {
  const limits = result?.ranged_choices?.[item.id]
  const classes = content.building.weapon_classes
  const numberPicker = (label: string, field: 'short_range' | 'ap' | 'auto' | 'explosion') =>
    <Select label={label} value={String(item[field] ?? 0)} options={numbers(limits?.[field] ?? [])} onChange={v => {
      const next = { ...item, [field]: Number(v) }
      if ((field === 'auto' || field === 'explosion') && Number(v) === 0) delete next[field]
      edit(next)
    }} />
  return <>
    <Identity item={item} onChange={edit} />
    <Select label="Weapon class" value={item.class} options={classes} onChange={v => edit({ ...item, class: v })} />
    <p>{classes.find(c => c.id === item.class)?.text}</p>
    <Select label="Damage" value={item.damage} options={choices(limits?.damage ?? [])} onChange={damage => edit({ ...item, damage })} />
    {numberPicker('Short range', 'short_range')}{numberPicker('AP', 'ap')}{numberPicker('Auto', 'auto')}{numberPicker('Explosion', 'explosion')}
    <Multi label="Keywords" value={item.keywords ?? []} options={content.keywords.weapon.filter(k => limits?.keywords.includes(k.id))} onChange={keywords => edit({ ...item, keywords })} />
    <KitPrice result={result} id={item.id} /><Messages result={result} subject={'weapon ' + item.id} />
  </>
}
function Kit({ pack, content, result, onChange }: Props) {
  const b = content.building
  const firstClass = b.weapon_classes[0]
  const copyEditor = (kind: 'gear' | 'grenades') => (item: PackCopy, edit: (v: PackCopy) => void) => <>
    <Identity item={item} onChange={edit} />
    <Select label="Copy of" value={item.copy_of} options={kind === 'gear' ? content.gear.gear : content.weapons.thrown} onChange={copy_of => edit({ ...item, copy_of })} />
    <Text label="Description" value={item.text} onChange={text => { const v: PackCopy = { ...item, text }; if (!text) delete v.text; edit(v) }} />
    <KitPrice result={result} id={item.id} /><Messages result={result} subject={(kind === 'gear' ? 'gear ' : 'grenade ') + item.id} />
  </>
  return <><h2>Kit</h2><div className="builder-grid">
    <Collection title="Ranged weapon" items={pack.weapons?.ranged ?? []} onChange={ranged => onChange({ ...pack, weapons: { ...pack.weapons, ranged } })}
      create={() => ({ id: '', name: '', class: firstClass.id, damage: b.damage_steps[0], short_range: firstClass.short_range[0], ap: 0, keywords: [] })}
      render={(item, edit) => <RangedEditor item={item} edit={edit} content={content} result={result} />} />
    <Collection title="Melee weapon" items={pack.weapons?.melee ?? []} onChange={melee => onChange({ ...pack, weapons: { ...pack.weapons, melee } })}
      create={() => ({ id: '', name: '', damage: b.damage_steps[0], ap: 0 })} render={(item, edit) => <>
        <Identity item={item} onChange={edit} /><p>{b.melee_class.text}</p>
        <Select label="Damage" value={item.damage} options={choices(b.damage_steps.slice(0, pack.mode === 'open' ? undefined : b.damage_steps.indexOf(b.melee_class.legendary.damage_max) + 1))} onChange={damage => edit({ ...item, damage })} />
        <Select label="AP" value={String(item.ap)} options={numbers(range(pack.mode === 'open' ? b.open_bounds.ap : [0, b.melee_class.legendary.ap_max]))} onChange={ap => edit({ ...item, ap: Number(ap) })} />
        <KitPrice result={result} id={item.id} /><Messages result={result} subject={'melee weapon ' + item.id} /></>} />
    <Collection title="Armour" items={pack.armour ?? []} onChange={armour => onChange({ ...pack, armour })}
      create={() => ({ id: '', name: '', value: b.armour.value[0], keywords: [] })} render={(item, edit) => <>
        <Identity item={item} onChange={edit} /><p>{b.armour.text}</p>
        <Select label="Value" value={String(item.value)} options={numbers(range(pack.mode === 'open' ? b.open_bounds.armour : b.armour.value))} onChange={value => edit({ ...item, value: Number(value) })} />
        <Multi label="Keywords" value={item.keywords} options={content.keywords.armour.filter(k => pack.mode === 'open' || b.armour.keywords.includes(k.id))} onChange={keywords => edit({ ...item, keywords })} />
        <KitPrice result={result} id={item.id} /><Messages result={result} subject={'armour ' + item.id} /></>} />
    <Collection title="Gear" items={pack.gear ?? []} onChange={gear => onChange({ ...pack, gear })} create={() => ({ id: '', name: '', copy_of: content.gear.gear[0].id })} render={copyEditor('gear')} />
    <Collection title="Grenade" items={pack.grenades ?? []} onChange={grenades => onChange({ ...pack, grenades })} create={() => ({ id: '', name: '', copy_of: content.weapons.thrown[0].id })} render={copyEditor('grenades')} />
  </div></>
}
function TroopEditor({ item, edit, pack, content, result }: { item: PackTroop; edit: (t: PackTroop) => void } & Omit<Props, 'onChange'>) {
  const merged = useMemo(() => packContent(content, pack), [content, pack])
  const lookup = useMemo(() => packLookup(content, pack), [content, pack])
  const value = result?.troops[item.id]
  const fields = result?.troop_fields?.[item.id] ?? {}
  const findings = (field: string) => fields[field]?.length ? <ul className="builder-errors">{fields[field].map((message, i) => <li key={i}>{message}</li>)}</ul> : null
  const stat = (id: string) => (v: number | null) => edit({ ...item, stats: { ...item.stats, [id]: v } })
  const optional = (key: 'weapon_options' | 'armour_options' | 'gear_options', v: string[]) => {
    const next = { ...item, [key]: v }; if (!v.length) delete next[key]; edit(next)
  }
  return <div className="builder-troop">
    <div className="builder-form">
      <Identity item={item} onChange={edit} />
      <Text label="Role" value={item.role} onChange={role => edit({ ...item, role })} />
      <Select label="Rank" value={item.rank} options={content.core.ranks} onChange={rank => edit({ ...item, rank })} />
      <Select label="Troop class" value={item.class} options={content.rosters.classes ?? []} onChange={v => edit({ ...item, class: v })} />{findings("class")}
      <fieldset className="builder-stats"><legend>Attributes</legend>
      {content.core.attributes.map(a => <NumberField key={a.id} label={a.name} value={item.stats[a.id]} onChange={stat(a.id)} />)}
      </fieldset>{findings("stats")}
      <Select label="Armour" value={item.armour} options={merged.armour.armour} onChange={armour => edit({ ...item, armour })} />{findings("armour")}
      <Multi label="Armour options" value={item.armour_options ?? []} options={merged.armour.armour} onChange={v => optional('armour_options', v)} />
      <Select label="Weapon" value={item.weapon} options={merged.weapons.ranged} onChange={weapon => edit({ ...item, weapon: weapon || null })} empty="None" />
      <Multi label="Weapon options" value={item.weapon_options ?? []} options={merged.weapons.ranged} onChange={v => optional('weapon_options', v)} />{findings('ranged')}
      <Select label="Melee" value={item.melee} options={merged.weapons.melee} onChange={melee => edit({ ...item, melee: melee || null })} empty="None" />{findings("melee")}
      <Multi label="Gear" value={item.gear} options={merged.gear.gear} onChange={gear => edit({ ...item, gear })} />{findings("gear")}
      <Multi label="Gear options" value={item.gear_options ?? []} options={merged.gear.gear} onChange={v => optional('gear_options', v)} />
      <Multi label="Grenades" value={item.grenades} options={merged.weapons.thrown} onChange={grenades => edit({ ...item, grenades })} />{findings("thrown")}
      <fieldset><legend>Skills</legend>
        <Select label="Add skill" value="" empty="Choose a skill" options={content.skills.skills.filter(s => !(s.id in item.skills))} onChange={id => id && edit({ ...item, skills: { ...item.skills, [id]: 1 } })} />
        {Object.entries(item.skills).map(([id, level]) => <Select key={id} label={lookup.skills.get(id)?.name ?? id} value={String(level)} options={numbers(Array.from({ length: lookup.skills.get(id)?.levels.length ?? level }, (_, i) => i + 1))} empty="Remove" onChange={v => {
          const skills = { ...item.skills }; if (v) skills[id] = Number(v); else delete skills[id]; edit({ ...item, skills })
        }} />)}
      </fieldset>{findings("skills")}
      <Text label="Miniatures" value={item.miniatures} onChange={miniatures => { const next: PackTroop = { ...item, miniatures }; if (!miniatures) delete next.miniatures; edit(next) }} />
      <Messages result={result && { ...result, errors: result.errors.filter(e => !Object.values(fields).flat().includes(e)) }} subject={'troop ' + item.id} />
    </div>
    <aside className="builder-preview">
      <h3>Live price and card</h3>
      {value && <><p className="builder-price">{value.tv} TV · {value.requisition} Requisition</p>
        <table aria-label="Price breakdown"><tbody>{Object.entries(value.breakdown).map(([name, price]) => <tr key={name}><th scope="row">{name}</th><td>{price}</td></tr>)}</tbody></table></>}
      <UnitCard troop={{ ...item, faction: pack.id }} content={merged} lookup={lookup} value={value} open={pack.mode === 'open'} />
    </aside>
  </div>
}
function Troops({ pack, content, result, onChange }: Props) {
  const [source, setSource] = useState('')
  return <><h2>Troop</h2>
    <Select label="Start from" value={source} options={content.troops.troops.map(t => ({ id: t.id, name: t.name + ' · ' + t.faction }))} onChange={setSource} empty="Baseline" />
    <Collection title="Troop" items={pack.troops ?? []} onChange={troops => onChange({ ...pack, troops })} create={() => {
      const core = content.troops.troops.find(t => t.id === source)
      if (!core) return baseline(content)
      const { faction: _faction, ...copy } = core
      return { ...copy, id: '' }
    }} render={(item, edit) => <TroopEditor item={item} edit={edit} pack={pack} content={content} result={result} />} />
  </>
}
function Fireteams({ pack, content, result, onChange }: Props) {
  const types = content.rosters.fireteam_types ?? []
  const troops = pack.troops ?? []
  return <><h2>Fireteams</h2><Collection title="Fireteam" items={pack.fireteams ?? []} onChange={fireteams => onChange({ ...pack, fireteams })}
    create={() => ({ id: '', name: '', type: types[0]?.id, summary: '', slots: [] })} render={(team, edit) => {
      const type = types.find(t => t.id === team.type)
      const slots = team.slots ?? []
      return <>
        <Identity item={team} onChange={edit} />
        <Select label="Fireteam type" value={team.type} options={types} onChange={v => edit({ ...team, type: v })} />
        <Text label="Summary" value={team.summary} onChange={summary => edit({ ...team, summary })} />
        {type && <p>{type.summary} · Leader {type.leader.join('–')} · Troopers {type.troopers.join('–')} · Specialists {type.specialists.join('–')} · Maximum {type.max_models} models</p>}
        <fieldset><legend>Slots</legend>
          {slots.map((slot, i) => <div className="builder-toolbar" key={i}>
            <Select label={`Slot ${i + 1} troop`} value={slot.troop} options={troops.map(t => ({ id: t.id, name: t.name + ' · ' + t.class }))} onChange={troop => edit({ ...team, slots: replace(slots, i, { ...slot, troop }) })} />
            <NumberField label={`Slot ${i + 1} count`} value={slot.count} min={1} max={type?.max_models} onChange={v => edit({ ...team, slots: replace(slots, i, { ...slot, count: v ?? 1 }) })} />
            <button type="button" onClick={() => edit({ ...team, slots: remove(slots, i) })}>Remove slot {i + 1}</button>
          </div>)}
          <button type="button" disabled={!troops.length} onClick={() => edit({ ...team, slots: [...slots, { troop: troops[0].id, count: 1 }] })}>Add slot</button>
          <Messages result={result} subject={'fireteam ' + team.id} />
        </fieldset>
      </>
    }} /></>
}
function Forces({ pack, content, result, onChange }: Props) {
  const sizes = content.versus?.sizes ?? []
  const teams = pack.fireteams ?? []
  const characters = (pack.troops ?? []).filter(t => t.class === 'character')
  return <><h2>Forces</h2><Collection title="Force" items={pack.forces ?? []} onChange={forces => onChange({ ...pack, forces })}
    create={() => ({ id: '', name: '', size: sizes[0]?.id, fireteams: [], characters: [] })} render={(force, edit) => {
      const detail = result?.force_details?.[force.id], size = sizes.find(s => s.id === force.size)
      const members = (key: 'fireteams' | 'characters', options: Choice[], title: string) => <fieldset><legend>{title}</legend>
        {(force[key] ?? []).map((id, i) => <div className="builder-toolbar" key={i}>
          <Select label={title + ' ' + (i + 1)} value={id} options={options} onChange={v => edit({ ...force, [key]: replace(force[key] ?? [], i, v) })} />
          <button type="button" onClick={() => edit({ ...force, [key]: remove(force[key] ?? [], i) })}>Remove {title.toLowerCase()} {i + 1}</button>
        </div>)}
        <button type="button" disabled={!options.length} onClick={() => edit({ ...force, [key]: [...(force[key] ?? []), options[0].id] })}>Add {title.toLowerCase()}</button>
      </fieldset>
      return <>
        <Identity item={force} onChange={edit} />
        <Select label="Game size" value={force.size} options={sizes} onChange={v => edit({ ...force, size: v })} />
        {members('fireteams', teams, 'Fireteam')}{members('characters', characters, 'Character')}
        <p className="builder-price">{detail ? `${detail.tv} TV / ${detail.limit} TV · ${detail.models} models` : size ? `Limit: ${size.tv} TV · awaiting price` : 'Choose a game size'}</p>
        <Messages result={result} subject={'force ' + force.id} />
        {detail && detail.findings.length > 0 && <ul className="builder-errors">{detail.findings.map((f, i) => <li key={i}>{f.message}</li>)}</ul>}
      </>
    }} /></>
}
function VersionWarning({ pack, content, result, previous, onChange }: Props & { previous?: PackResult }) {
  if (pack.content_version === content.core.version) return null
  const changes = result && previous ? Object.entries(result.troops).filter(([id, p]) => p.tv !== previous.troops[id]?.tv || p.requisition !== previous.troops[id]?.requisition) : []
  return <section className="error" aria-label="Content version warning">
    <h3>Content version changed</h3><p>Priced against {pack.content_version}; current content is {content.core.version}.</p>
    {previous && result ? changes.length ? <ul>{changes.map(([id, p]) => <li key={id}>{id}: {previous.troops[id]?.tv ?? '—'} → {p.tv} TV; {previous.troops[id]?.requisition ?? '—'} → {p.requisition} Requisition</li>)}</ul> : <p>No troop prices changed.</p> : <p>Previous prices are not in this file or browser draft. Current prices are shown below; an exact historical comparison is unavailable.</p>}
    {result && previous && <ul>{Object.entries(result.kit ?? {}).filter(([id, p]) => p.cost !== previous.kit?.[id]?.cost || p.per !== previous.kit?.[id]?.per).map(([id, p]) => <li key={id}>{id}: {previous.kit?.[id]?.cost ?? '—'} → {p.cost} kit cost</li>)}</ul>}
    {result && <ul>{Object.entries(result.troops).map(([id, p]) => <li key={id}>{id}: {p.tv} TV, {p.requisition} Requisition</li>)}</ul>}
    <button type="button" disabled={!result} onClick={() => onChange({ ...pack, content_version: content.core.version })}>Accept current content version</button>
  </section>
}

export function Builder({ content, active = true, onPack }: { content: Content; active?: boolean; onPack?: (pack: Pack | undefined, result?: PackResult) => void }) {
  const [drafts, setDrafts] = useState<Draft[]>(readDrafts)
  const [selected, setSelected] = useState(0)
  const [tab, setTab] = useState<'Packs' | 'Kit' | 'Troop' | 'Fireteams' | 'Forces' | 'Print'>('Packs')
  const [checked, setChecked] = useState<{ pack: Pack; result: PackResult }>()
  const [error, setError] = useState('')
  const [shared, setShared] = useState('')
  const draft = drafts[selected]
  const pack = draft?.pack
  const result = checked?.pack === pack ? checked?.result : undefined
  const importDraft = (p: Pack) => { setDrafts(ds => [...ds, { pack: p }]); setSelected(drafts.length); setTab('Packs'); setError(''); setShared('') }
  useEffect(() => { saveDrafts(drafts) }, [drafts])
  const encoded = useHashParams().get('pack')
  useEffect(() => {
    let cancelled = false
    if (active && encoded) unpackShare(encoded).then(p => {
      if (cancelled) return
      setSelected(drafts.length)
      setDrafts(ds => [...ds, { pack: p }])
      history.replaceState(null, '', '#builder')
    }).catch(e => { if (!cancelled) setError(String(e)) })
    return () => { cancelled = true }
    // A single import per share fragment; changing the selected draft does not import again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [encoded, active])
  useEffect(() => {
    if (!pack) return
    const abort = new AbortController()
    checkPack(pack, abort.signal).then(r => {
      if (!abort.signal.aborted) {
        setChecked({ pack, result: r })
        if (pack.content_version === content.core.version) setDrafts(ds => ds.map(d => d.pack === pack ? { ...d, previous: r } : d))
      }
    }).catch(e => { if (!abort.signal.aborted) setError(String(e)) })
    return () => abort.abort()
  }, [pack, content.core.version])
  useEffect(() => { onPack?.(pack, result) }, [pack, result, onPack])
  function onChange(p: Pack) { setDrafts(ds => replace(ds, selected, { ...draft, pack: p })); setShared(''); setError('') }
  const props = pack ? { pack, content, result, onChange } : undefined
  if (!active) return null
  return <section className="builder">
    <h2>Unit builder</h2><p>Build a faction from core kit and your own profiles. Export a pack file for a durable copy. New to this? Read <a href="guide/">Build your faction</a>.</p>
    <div className="builder-toolbar"><button type="button" onClick={() => importDraft(newPack(content))}>New pack</button>
      <label>Import pack<input type="file" accept=".json,application/json" onChange={async e => {
        const file = e.target.files?.[0]; if (!file) return
        try { importDraft(parsePack(await file.text())) } catch (err) { setError(String(err)) }
        e.target.value = ''
      }} /></label>
      {drafts.length > 0 && <label>Saved pack<select value={selected} onChange={e => { setSelected(Number(e.target.value)); setShared(''); setError('') }}>
        {drafts.map((d, i) => <option key={i} value={i}>{d.pack.name || d.pack.id || 'Untitled pack'}</option>)}
      </select></label>}
    </div>
    {error && <p role="alert" className="error">{error}</p>}
    {props && pack && <>
      <div className="builder-toolbar" role="group" aria-label="Builder screens">{(['Packs', 'Kit', 'Troop', 'Fireteams', 'Forces', 'Print'] as const).map(t => <button key={t} type="button" aria-pressed={t === tab} onClick={() => setTab(t)}>{t}</button>)}</div>
      <VersionWarning {...props} previous={draft.previous} />
      {tab === 'Packs' && <><h2>Packs</h2><div className="builder-form builder-section">
        <Identity item={pack} onChange={onChange} />
        <Text label="Author" value={pack.author} onChange={author => onChange({ ...pack, author })} />
        <NumberField label="Pack version" value={pack.pack_version} onChange={v => onChange({ ...pack, pack_version: v ?? 1 })} />
        <Select label="Mode" value={pack.mode} options={content.building.modes} onChange={mode => onChange({ ...pack, mode })} />
        <p>{content.building.modes.find(m => m.id === pack.mode)?.text}</p>
        <h3>Faction</h3>
        <Text label="Faction name" value={pack.faction.name} onChange={name => onChange({ ...pack, faction: { ...pack.faction, name } })} />
        <Select label="Faction side" value={pack.faction.side} options={choices(content.building.faction.sides)} onChange={side => onChange({ ...pack, faction: { ...pack.faction, side } })} />
        <Text label="Summary" value={pack.faction.summary} onChange={summary => onChange({ ...pack, faction: { ...pack.faction, summary } })} />
        <div className="builder-toolbar"><button type="button" onClick={() => downloadPack(pack)}>Export {pack.id || 'pack'}.ibpack.json</button>
          <button type="button" onClick={() => sharePack(pack).then(setShared).catch(e => setError(String(e)))}>Share link</button></div>
        {shared && <label>Pack share link<input readOnly value={shared} onFocus={e => e.target.select()} /></label>}
        <p>{result ? `${result.errors.length} rule messages · ${Object.keys(result.troops).length} priced troops` : 'Checking pack…'}</p>
        {result && <ul className="builder-errors" aria-label="Pack rule messages">{result.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}
      </div></>}
      {tab === 'Kit' && <Kit {...props} />}
      {tab === 'Troop' && <Troops {...props} />}
      {tab === 'Fireteams' && <Fireteams {...props} />}
      {tab === 'Forces' && <Forces {...props} />}
      {tab === 'Print' && <PackPrint {...props} />}
    </>}
  </section>
}
