# P1-05 — Edit / delete with hold-to-confirm

## Algorithm
1. Clicking a register row opens the same form in edit mode (it loads the entry + appointments + files).
2. Delete = press and hold 1.2 s (the fill grows; letting go cancels). Keyboard: hold Enter/Space.
3. Delete is soft (`deleted_at`) and audited, so links and history stay intact.

## Files changed
| File | Change |
|---|---|
| `src/renderer/ui.tsx` | HoldButton |
| `src/main/entries.ts` | deleteEntry |
| `src/renderer/views/Register.tsx` | list |

## Key function
```ts
export function HoldButton({ ms = 1200, onConfirm, children }: { ms?: number; onConfirm: () => void; children: ReactNode }) {
  const [holding, setHolding] = useState(false)
  const t = useRef<number>(0)
  const start = () => { setHolding(true); t.current = window.setTimeout(() => { setHolding(false); onConfirm() }, ms) }
  const stop = () => { setHolding(false); clearTimeout(t.current) }
  return (
    <button type="button" className={`btn hold ${holding ? 'on' : ''}`} style={{ ['--ms' as string]: `${ms}ms` }}
      onPointerDown={start} onPointerUp={stop} onPointerLeave={stop}
      onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) start() }} onKeyUp={stop}>
      <span className="hold-fill" aria-hidden="true" />
      <span style={{ position: 'relative' }}>{holding ? 'Keep holding…' : children}</span>
    </button>
  )
}
```
`src/renderer/ui.tsx:18`

## How to debug
- Check: `tests/foundation.test.ts` (a deleted entry disappears from the list).
