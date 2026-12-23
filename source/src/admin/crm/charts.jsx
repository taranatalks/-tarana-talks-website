import { useId, useState } from 'react'

/** Columns over time, one series. Hover, tap or use the arrow keys to read a value. */
export function Columns({ title, data, format, tone = 'primary' }) {
  const [at, setAt] = useState(null)
  const id = useId()
  const max = Math.max(...data.map((d) => d.value), 0)
  const step = max ? 10 ** Math.floor(Math.log10(max)) : 1
  const top = max ? [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map((k) => k * step).find((v) => v >= max && (v >= 20 || v % 2 === 0)) || 20 : 1
  const every = Math.ceil(data.length / 7)
  const shown = at != null ? data[at] : null
  return (
    <figure className="chart">
      <figcaption id={id}><h3>{title}</h3><p aria-live="polite">{shown ? <>{shown.label}: <strong>{format(shown.value)}</strong></> : <>Total: <strong>{format(data.reduce((n, d) => n + d.value, 0))}</strong></>}</p></figcaption>
      {max ? (
        <div className={`columns columns--${tone}`} role="img" aria-labelledby={id} tabIndex={0} onMouseLeave={() => setAt(null)} onBlur={() => setAt(null)}
          onKeyDown={(e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); setAt((i) => Math.min(data.length - 1, Math.max(0, (i ?? (d > 0 ? -1 : data.length)) + d))) } }}>
          <div className="columns__grid" aria-hidden="true">{[1, 0.5, 0].map((k) => <span key={k}>{format(top * k)}</span>)}</div>
          <div className="columns__plot">
            {data.map((d, i) => (
              <div key={d.label} className={at === i ? 'is-on' : ''} onMouseEnter={() => setAt(i)} onClick={() => setAt(i)}>
                <i style={{ height: `${(d.value / top) * 100}%` }} />
                {i % every === 0 && <span>{d.label}</span>}
              </div>
            ))}
          </div>
        </div>
      ) : <p className="chart__empty">Nothing in this period yet.</p>}
      {max > 0 && (
        <details><summary>View as table</summary>
          <div className="table-wrap"><table><tbody>{data.map((d) => <tr key={d.label}><th scope="row">{d.label}</th><td>{format(d.value)}</td></tr>)}</tbody></table></div>
        </details>
      )}
    </figure>
  )
}

/** Labelled bars for comparing categories. */
export function Bars({ title, note, data, format }) {
  const max = Math.max(...data.map((d) => d.value), 0)
  return (
    <figure className="chart">
      <figcaption><h3>{title}</h3>{note && <p>{note}</p>}</figcaption>
      {max ? (
        <ul className="bars">
          {data.map((d) => (
            <li key={d.label}><span>{d.label}</span><strong>{format(d.value)}{d.extra && <small> {d.extra}</small>}</strong><i style={{ width: `${Math.max((d.value / max) * 100, d.value ? 1 : 0)}%` }} /></li>
          ))}
        </ul>
      ) : <p className="chart__empty">Nothing in this period yet.</p>}
    </figure>
  )
}

export function Tile({ label, value, note, strong }) {
  return <div className={`tile ${strong ? 'tile--strong' : ''}`}><dt>{label}</dt><dd>{value}{note && <small>{note}</small>}</dd></div>
}
