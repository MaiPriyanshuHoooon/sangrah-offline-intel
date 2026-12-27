import { useEffect, useRef, useState } from 'react'

// The A4 page is drawn at full size and scaled to the pane width; its height follows the content.
export default function A4Preview({ html }: { html?: string }) {
  const pane = useRef<HTMLDivElement>(null), frame = useRef<HTMLIFrameElement>(null)
  const [k, setK] = useState(1), [ph, setPh] = useState(1123)
  useEffect(() => {
    const p = pane.current; if (!p) return
    const ro = new ResizeObserver(() => setK(Math.min(1, (p.clientWidth - 48) / 794))); ro.observe(p)
    return () => ro.disconnect()
  }, [])
  // Page height = bottom of the last block (appendices sit after the letter); scrollHeight can't shrink below the frame.
  const measure = () => { const d = frame.current?.contentDocument; if (d) setPh(Math.max(1123, Math.ceil(Math.max(0, ...[...d.body.children].map((c) => c.getBoundingClientRect().bottom)) + 24))) }
  return (
    <div className="rep-page" ref={pane}>
      {/* Report HTML comes from main; no scripts may run in it */}
      {html ? <div style={{ width: 794 * k, height: ph * k }}>
        <iframe ref={frame} className="a4-frame" title="A4 report preview" sandbox="allow-same-origin" srcDoc={html} onLoad={() => { measure(); const d = frame.current?.contentDocument; if (d) new ResizeObserver(() => requestAnimationFrame(measure)).observe(d.body) /* images decode after load */ }}
          style={{ width: 794, height: ph, transform: `scale(${k})`, transformOrigin: '0 0' }} />
      </div> : <div className="sk" style={{ width: 794 * k, aspectRatio: '1/1.414' }} />}
    </div>
  )
}
