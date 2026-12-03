import { useEffect, useMemo, useState } from 'react'
import type { Content } from '../content'
import { packContent, packLookup, type Pack, type PackResult } from '../pack'
import { UnitCard } from '../components/UnitCard'

export function PackPrint({ pack, content, result }: { pack: Pack; content: Content; result?: PackResult }) {
  const [forceId, setForceId] = useState('')
  const [kind, setKind] = useState<'cards' | 'roster'>('cards')
  const detail = result?.force_details?.[forceId]
  const merged = useMemo(() => packContent(content, pack), [content, pack])
  const lookup = useMemo(() => packLookup(content, pack), [content, pack])
  const troops = (pack.troops ?? []).filter(t => !forceId || detail?.roster.some(row => row.troop === t.id))
  const pages = Array.from({ length: Math.ceil(troops.length / 4) }, (_, i) => troops.slice(i * 4, i * 4 + 4))
  const title = `ImperatorBlack_${pack.id || 'pack'}-${kind}`
  useEffect(() => {
    const original = document.title
    document.title = title
    return () => { document.title = original }
  }, [title])
  const force = pack.forces?.find(f => f.id === forceId)
  return <section className="pack-print">
    <div className="print-controls">
      <h2>Print</h2>
      <div className="builder-toolbar">
        <label>Print selection<select value={forceId} onChange={e => setForceId(e.target.value)}><option value="">Whole pack</option>
          {(pack.forces ?? []).map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
        <button type="button" aria-pressed={kind === 'cards'} onClick={() => setKind('cards')}>Cards</button>
        <button type="button" aria-pressed={kind === 'roster'} onClick={() => setKind('roster')}>Roster</button>
        <button type="button" disabled={!result || (!!forceId && !detail) || troops.length === 0} onClick={() => window.print()}>Print / Save PDF</button>
      </div>
      <p>Letter paper · 100% scale · no browser headers or footers. Cards are 3.5″ × 5″ with cut marks.</p>
      {forceId && !detail && <p role="alert">This force has unresolved kit or troop references. Correct them before printing.</p>}
    </div>
    <div className="print-document">
      {kind === 'cards' ? pages.map((page, i) => <section className="print-page" key={i} aria-label={`Card page ${i + 1}`}>
        {[0, 1, 2].map(n => <span key={'v' + n} className="cut-v" style={{ left: `${.75 + 3.5 * n}in` }} aria-hidden="true" />)}
        {[0, 1, 2].map(n => <span key={'h' + n} className="cut-h" style={{ top: `${.5 + 5 * n}in` }} aria-hidden="true" />)}
        {page.map(t => <UnitCard key={t.id} troop={{ ...t, faction: pack.id }} content={merged} lookup={lookup} value={result?.troops[t.id]} open={pack.mode === 'open'} />)}
      </section>) : <section className="print-roster" aria-label="Roster sheet">
        <h2>{force?.name ?? pack.name} — roster</h2>
        <p>{pack.faction.name} · content v{content.core.version} {pack.mode === 'open' && <b>· Open</b>}</p>
        {detail && <p><b>{detail.tv} TV / {detail.limit} TV</b> · {detail.models} models</p>}
        <table><thead><tr><th>Troop</th><th>Class</th><th>Count</th><th>TV each</th><th>TV total</th><th>Requisition each</th>{pack.mode === 'open' && <th>Mode</th>}</tr></thead>
          <tbody>{troops.map(t => {
            const row = detail?.roster.find(r => r.troop === t.id)
            const price = result?.troops[t.id]
            return <tr key={t.id}><th scope="row">{t.name}</th><td>{t.class}</td><td>{row?.count ?? '—'}</td><td>{price?.tv ?? '—'}</td><td>{row?.total_tv ?? '—'}</td><td>{price?.requisition ?? '—'}</td>{pack.mode === 'open' && <td>Open</td>}</tr>
          })}</tbody></table>
        {!forceId && <p>Whole pack: individual profile values, not a selected force.</p>}
      </section>}
    </div>
  </section>
}
