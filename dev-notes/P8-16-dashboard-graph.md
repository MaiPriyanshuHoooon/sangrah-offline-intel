# P8-16 — Links on the right, entries per day

**What:** Links to review sits on the right as in the army edition; the daily graph has numbered axes.

## Algorithm
1. The top of the axis is the highest day rounded up to a full step.
2. Each day is a full-height strip, so days without entries can be pointed at too.

## Files changed
| File | Change |
|---|---|
| `src/police/views/Dashboard.tsx` | `PerDay`, layout |
| `src/renderer/theme.css` | `.p-dash`, `.pday` |

## Key function
```ts
function PerDay({ days }: { days: { date: string; n: number }[] }) {
  const max = Math.max(1, ...days.map((x) => x.n)), step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((k) => max / k <= 4) ?? Math.ceil(max / 4), top = Math.ceil(max / step) * step
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step), say = (n: number) => `${n} ${n === 1 ? 'entry' : 'entries'}`
  return (
    <figure className="pday" aria-label={`Entries per day for the last ${days.length} days, highest ${max}`}>
      <span className="pday-yl">Entries</span>
      <div className="pday-y num" aria-hidden="true">{ticks.map((t) => <span key={t} style={{ bottom: `${(t / top) * 100}%` }}>{t}</span>)}</div>
      <div className="pday-plot">{ticks.map((t) => <hr key={t} style={{ bottom: `${(t / top) * 100}%` }} />)}
        {days.map((x) => <div key={x.date} className="pday-d" role="img" aria-label={`${fmtDate(x.date)}: ${say(x.n)}`} data-tip={`${fmtDate(x.date)}: ${say(x.n)}`}><i style={{ height: `${(x.n / top) * 100}%` }} /></div>)}</div>
      <div className="pday-x num" aria-hidden="true">{days.map((x, i) => <span key={x.date}>{(days.length - 1 - i) % 5 === 0 && fmtDate(x.date).slice(0, 6)}</span>)}</div>
      <span className="pday-xl">Date received</span>
    </figure>
  )
}
```
`src/police/views/Dashboard.tsx:18`

## How to debug
- Links below instead of beside: the page is narrower than 740 px.
- the check that covers it: by hand
