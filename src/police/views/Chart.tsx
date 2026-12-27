import { useEffect, useMemo, useState } from 'react'
import type { LinkPair } from '../../preload'
import { Ic } from '../../renderer/ui'
import { api } from '../api'
import type { Kind } from '../insight'
import { ENTITY, entitiesOf, type PEntry } from '../shared'

type Node = { key: string; kind: Kind; id: number; name: string; alias: string | null; n: number }
const LABEL: Record<string, string> = { ...ENTITY, location: 'Place' }
const MAX = 10, CX = 360, CY = 210

const nodesOf = (e: PEntry): Omit<Node, 'n'>[] => [...entitiesOf(e).map((x) => ({ key: `${x.kind}:${x.id}`, kind: x.kind as Kind, id: x.id, name: x.name, alias: x.alias })),
  ...(e.location_id ? [{ key: `location:${e.location_id}`, kind: 'location' as Kind, id: e.location_id, name: e.location, alias: null }] : [])]
const tally = (es: PEntry[]) => { const m = new Map<string, Node>(); for (const e of es) for (const x of nodesOf(e)) m.set(x.key, { ...x, n: (m.get(x.key)?.n ?? 0) + 1 }); return m }

// Link chart of the results: one person, phone or place in the middle, everything recorded with it around.
// Solid = in the same entry, or in an entry joined by a confirmed link; dashed = only through a link nobody has confirmed yet.
export default function Chart({ rows, q, onProfile, onSelect, version }: { rows: PEntry[]; q: string; onProfile: (kind: Kind, id: number, name: string) => void; onSelect: (id: number) => void; version: unknown }) {
  const [all, setAll] = useState<PEntry[]>([]), [links, setLinks] = useState<LinkPair[]>([]), [mid, setMid] = useState<string>()
  useEffect(() => {
    api.search({}).then(setAll)
    Promise.all([api.links({ limit: 1000 }), api.links({ decided: true, limit: 1000 })]).then(([a, b]) => setLinks([...a, ...b.filter((l) => l.status === 'confirmed')]))
  }, [version])
  useEffect(() => setMid(undefined), [q])
  const g = useMemo(() => {
    const t = tally(rows), s = q.trim().toLowerCase(), all_ = [...t.values()].sort((a, b) => b.n - a.n || (a.kind === 'location' ? 1 : 0) - (b.kind === 'location' ? 1 : 0))
    const hit = s && (all_.find((x) => x.name.toLowerCase() === s) ?? all_.find((x) => `${x.name} ${x.alias ?? ''}`.toLowerCase().includes(s)))
    const c = (mid && tally(all).get(mid)) || hit || all_.find((x) => x.kind !== 'location') || all_[0]
    if (!c) return null
    const own = [...new Map([...rows, ...all].map((e) => [e.id, e])).values()].filter((e) => nodesOf(e).some((x) => x.key === c.key)), ids = new Set(own.map((e) => e.id)), byId = new Map(all.map((e) => [e.id, e]))
    const ring = new Map<string, Node & { solid: boolean }>()
    for (const x of tally(own).values()) if (x.key !== c.key) ring.set(x.key, { ...x, solid: true })
    let confirmed = 0, possible = 0
    for (const l of links) {
      if (!ids.has(l.a.id) && !ids.has(l.b.id)) continue
      const ok = l.status === 'confirmed'; ok ? confirmed++ : possible++
      const o = byId.get(ids.has(l.a.id) ? l.b.id : l.a.id); if (!o || ids.has(o.id)) continue
      for (const x of nodesOf(o)) if (x.key !== c.key && !ring.get(x.key)?.solid) ring.set(x.key, { ...x, n: 1, solid: ok })
    }
    const xs = [...ring.values()].sort((a, b) => Number(b.solid) - Number(a.solid) || b.n - a.n)
    return { c, own, xs: xs.slice(0, MAX), more: Math.max(0, xs.length - MAX), confirmed, possible }
  }, [rows, all, links, q, mid])
  if (!g) return null
  const clip = (s: string) => (s.length > 18 ? `${s.slice(0, 17)}…` : s)
  return (
    <section className="card">
      <header className="card-h"><h2>Link chart: {g.c.name}</h2><span className="card-meta">{g.own.length} {g.own.length === 1 ? 'entry' : 'entries'} · {g.confirmed} confirmed · {g.possible} possible</span>
        <button className="btn sm" onClick={() => onProfile(g.c.kind, g.c.id, g.c.name)}><Ic n="profile" />Open profile</button></header>
      <svg className="lchart" viewBox="0 0 720 420" role="group" aria-label={`Link chart for ${g.c.name}`}>
        {g.xs.map((x, i) => { const a = (i / g.xs.length) * 2 * Math.PI - Math.PI / 2, X = CX + Math.cos(a) * 250, Y = CY + Math.sin(a) * 150
          return <g key={x.key}><line className={x.solid ? '' : 'poss'} x1={CX} y1={CY} x2={X} y2={Y} />
            <g className="lnode" transform={`translate(${X} ${Y})`} role="button" tabIndex={0} aria-label={`${LABEL[x.kind]} ${x.name}, ${x.solid ? 'connected' : 'possible link'}. Put in the middle`} onClick={() => setMid(x.key)} onKeyDown={(k) => k.key === 'Enter' && setMid(x.key)}>
              <title>{`${LABEL[x.kind]}: ${x.name}`}</title><rect x={-68} y={-20} width={136} height={40} rx={8} /><text className="k" y={-5}>{LABEL[x.kind]}</text><text y={11}>{clip(x.name)}</text></g></g> })}
        <g className="lnode mid" transform={`translate(${CX} ${CY})`}><rect x={-80} y={-25} width={160} height={50} rx={10} /><text className="k" y={-7}>{LABEL[g.c.kind]}</text><text y={12}>{clip(g.c.name)}</text></g>
      </svg>
      <div className="lc-foot"><span className="lc-key">Same entry or confirmed link</span><span className="lc-key poss">Possible link, not confirmed</span>{g.more > 0 && <span>{g.more} more not drawn; open the profile to see them.</span>}
        <span className="chips">{g.own.slice(0, 6).map((e) => <button key={e.id} className="btn sm num" title={e.input} onClick={() => onSelect(e.id)}>{e.sno}</button>)}</span></div>
    </section>
  )
}
