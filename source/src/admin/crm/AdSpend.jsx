import { useRef, useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import Button from '../../components/Button.jsx'
import { useAdmin } from '../AdminContext.jsx'
import { ConfirmDialog } from '../ui.jsx'
import { newId } from '../../content/model.js'
import { crm } from './api.js'
import { GST, beforeGst, dayText, gstOf, midnight, money } from './metrics.js'

const more = [
  ['ad_set', 'Ad set'], ['ad_name', 'Advertisement name'], ['impressions', 'Impressions', 1], ['reach', 'Reach', 1], ['link_clicks', 'Link clicks', 1], ['landing_views', 'Landing page views', 1],
  ['checkouts', 'Initiate checkout', 1], ['purchases', 'Purchases', 1], ['purchase_value', 'Reported purchase value (₹)', 0.01],
]
const SHOWN = 8
const date = (d) => new Date(d).toLocaleDateString('en-IN', { dateStyle: 'medium', timeZone: 'UTC' })
const when = (t) => new Date(t).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })

/** Base, GST and total, the same everywhere. */
export function GstTable({ base, gst, caption, total = Number(base) + Number(gst) }) {
  return (
    <table className="gst"><caption>{caption}</caption><tbody>
      <tr><th scope="row">Meta ad spend, excluding GST</th><td>{money(base)}</td></tr>
      <tr><th scope="row">GST ({GST}%)</th><td>{money(gst)}</td></tr>
      <tr><th scope="row">Total ad spend, including GST</th><td>{money(total)}</td></tr>
    </tbody></table>
  )
}

/** Not a <form>, because it also sits inside the product editor's own form. */
export function AdSpendForm({ entry, product, onSaved, onClose }) {
  const { content, notify } = useAdmin()
  const box = useRef(null)
  const [full, setFull] = useState(entry ? entry.total_entered != null : true)
  const [typed, setTyped] = useState((entry && (entry.total_entered ?? entry.amount)) ?? '')
  const value = Number(typed) || 0
  const base = full ? beforeGst(value) : value
  const gst = full ? value - base : gstOf(value)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const lists = [['ebooks', 'eBooks'], ['courses', 'Courses'], ['liveClasses', 'Live classes'], ['combos', 'Combo offers']]
  const save = async () => {
    const fields = [...box.current.querySelectorAll('[name]')]
    const wrong = fields.find((el) => !el.checkValidity())
    if (wrong) { setError(wrong.name === 'money' ? 'Enter the amount spent.' : wrong.name === 'spend_date' ? 'Choose a date, today or earlier.' : 'Use whole numbers, 0 or more.'); wrong.focus(); return }
    const row = { id: entry?.id || newId() }
    for (const el of fields) row[el.name] = el.value.trim() ? (el.type === 'number' ? Number(el.value) : el.value.trim()) : null
    delete row.money
    Object.assign(row, { amount: base, total_entered: full ? value : null })
    if (product) Object.assign(row, { product_id: product.id, product_title: product.title })
    else {
      const chosen = lists.flatMap(([t]) => content[t]).find((p) => p.id === row.product_id)
      row.product_title = chosen ? chosen.title : row.product_id ? entry.product_title : null
    }
    setBusy(true)
    setError('')
    try { await crm.saveAd(row); notify('Ad spend saved'); onSaved() } catch (e) { setError(e.message); setBusy(false) }
  }
  const known = lists.some(([t]) => content[t].some((p) => p.id === entry?.product_id))
  return (
    <div className="crm-form" role="group" aria-label={entry ? 'Edit ad spend' : 'Add ad spend'} ref={box} onKeyDown={(e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); save() } }}>
      <div className="is-wide gst-mode" role="radiogroup" aria-label="The amount I enter">
        {[[true, 'Total paid, GST included'], [false, 'Ad spend only, without GST']].map(([v, label]) => <button key={label} type="button" role="radio" aria-checked={full === v} className="chip" aria-pressed={full === v} onClick={() => setFull(v)}>{label}</button>)}
      </div>
      <label><span>{full ? 'Total Meta ad spend, including GST (₹)' : 'Meta advertising spend, excluding GST (₹)'}</span><input name="money" type="number" inputMode="decimal" min="0" step="0.01" required value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
      <label><span>Date</span><input name="spend_date" type="date" required max={dayText(midnight())} defaultValue={entry?.spend_date || dayText(midnight())} /></label>
      {!product && <label><span>Product</span><select name="product_id" defaultValue={entry?.product_id || ''}><option value="">No single product</option>{entry?.product_id && !known && <option value={entry.product_id}>{entry.product_title}</option>}{lists.map(([t, l]) => content[t].length > 0 && <optgroup key={t} label={l}>{content[t].map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</optgroup>)}</select></label>}
      <label><span>Campaign name (optional)</span><input name="campaign" maxLength={200} defaultValue={entry?.campaign || ''} /></label>
      <label className="is-wide"><span>Notes (optional)</span><input name="notes" maxLength={1000} defaultValue={entry?.notes || ''} /></label>
      <div className="is-wide"><GstTable base={base} gst={gst} total={full ? value : undefined} caption="This entry" /></div>
      <details className="is-wide"><summary>Results from Meta Ads Manager (optional)</summary>
        <div className="crm-form__more">{more.map(([k, l, step]) => <label key={k}><span>{l}</span><input name={k} type={step ? 'number' : 'text'} min={step ? 0 : undefined} step={step} defaultValue={entry?.[k] ?? ''} /></label>)}</div>
      </details>
      {error && <p className="field__error" role="alert">{error}</p>}
      <div className="btn-row"><Button size="sm" onClick={save} disabled={busy}>{busy ? 'Saving' : 'Save ad spend'}</Button><Button variant="outline" size="sm" onClick={onClose}>Cancel</Button></div>
    </div>
  )
}

const names = { spend_date: 'date', campaign: 'campaign', ad_set: 'ad set', ad_name: 'advertisement', product_title: 'product', amount: 'spend without GST', total: 'total', gst_rate: 'GST rate', notes: 'notes' }
const said = (k, v) => (v == null ? 'empty' : ['amount', 'total'].includes(k) ? money(v) : k === 'spend_date' ? date(v) : v)
function History({ changes }) {
  return (
    <details className="ad-history"><summary>{changes.length > 1 ? `History (${changes.length})` : 'History'}</summary>
      <ul>{changes.map((c, i) => {
        const diff = c.before ? Object.keys(names).filter((k) => String(c.before[k] ?? '') !== String(c.after[k] ?? '')).map((k) => `${names[k]} from ${said(k, c.before[k])} to ${said(k, c.after[k])}`) : [`${money(c.after?.total ?? c.after?.amount)} for ${date(c.after?.spend_date)}`]
        return <li key={i}>{when(c.at)}, {c.actor}: {c.action.replace('ad spend ', '')}{diff.length > 0 && `, ${diff.join('; ')}`}</li>
      })}</ul>
    </details>
  )
}

export default function AdSpend({ entries, product, onChange }) {
  const { notify } = useAdmin()
  const [editing, setEditing] = useState(null)
  const [removing, setRemoving] = useState(null)
  const [removed, setRemoved] = useState(false)
  const [all, setAll] = useState(false)
  const mine = product ? entries.filter((a) => a.product_id === product.id) : entries
  const active = mine.filter((a) => !a.deleted)
  const gone = mine.filter((a) => a.deleted)
  const total = (key) => active.reduce((n, a) => n + Number(a[key]), 0)
  const mark = (a, deleted) => crm.saveAd({ id: a.id, spend_date: a.spend_date, amount: a.amount, deleted })
  const back = async (a) => { try { await mark(a, false); notify('Entry restored'); onChange() } catch (e) { notify(e.message, 'error') } }
  const row = (a) => (
    <li key={a.id}>
      <div><strong>{product ? date(a.spend_date) : a.product_title || 'No single product'}</strong><span>{[!product && date(a.spend_date), a.campaign, a.ad_set, a.ad_name].filter(Boolean).join(', ')}</span>{a.notes && <span>{a.notes}</span>}</div>
      <div><span>{money(a.amount)} + {money(a.gst_amount)} GST</span><History changes={a.changes} /></div>
      <strong className="records__amount">{money(a.total)}</strong>
      <span className="row-actions">{a.deleted ? <button type="button" className="link-btn" onClick={() => back(a)}>Restore</button> : <><button type="button" className="icon-btn" aria-label={`Edit entry of ${date(a.spend_date)}`} onClick={() => setEditing(a)}><Pencil size={17} /></button><button type="button" className="icon-btn" aria-label={`Remove entry of ${date(a.spend_date)}`} onClick={() => setRemoving(a)}><Trash2 size={17} /></button></>}</span>
    </li>
  )
  return (
    <section className="panel">
      <div className="panel__head"><h2>{product ? 'Meta advertising' : 'Ad spend entries'}</h2>{!editing && <Button size="sm" variant={product ? 'outline' : 'primary'} onClick={() => setEditing({})}>Add ad spend</Button>}</div>
      <p className="panel__text">{product ? 'Enter what you spent on ads for this product, with or without GST. Each entry is added to the total, and saved separately from the page above.' : 'All entries, whatever period is chosen above. Enter the total you paid or the amount without GST, and the 18% is separated for you. Add each new amount as its own entry.'}</p>
      {product && active.length > 0 && <GstTable base={total('amount')} gst={total('gst_amount')} caption={`All time, ${active.length} ${active.length === 1 ? 'entry' : 'entries'}`} />}
      {editing && <AdSpendForm key={editing.id || 'new'} entry={editing.id ? editing : null} product={product} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); onChange() }} />}
      {active.length > 0 ? <><ul className="records">{(all ? active : active.slice(0, SHOWN)).map(row)}</ul>{active.length > SHOWN && <button type="button" className="link-btn" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${active.length} entries`}</button>}</> : !editing && <p>No ad spend entered yet.</p>}
      {gone.length > 0 && <><button type="button" className="link-btn" aria-expanded={removed} onClick={() => setRemoved(!removed)}>{removed ? 'Hide' : 'Show'} removed entries ({gone.length})</button>{removed && <ul className="records records--gone">{gone.map(row)}</ul>}</>}
      {removing && <ConfirmDialog title="Remove this ad spend entry?" confirm="Remove entry" onClose={() => setRemoving(null)} onConfirm={async () => { await mark(removing, true); setRemoving(null); notify('Entry removed'); onChange() }}><p>{date(removing.spend_date)}, {money(removing.total)} including GST. It leaves your totals but stays under removed entries, so you can restore it.</p></ConfirmDialog>}
    </section>
  )
}
