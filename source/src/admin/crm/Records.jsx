import { useCallback, useEffect, useState } from 'react'
import { MessageCircle } from 'lucide-react'
import Button from '../../components/Button.jsx'
import { useAdmin } from '../AdminContext.jsx'
import { ConfirmDialog } from '../ui.jsx'
import { crm } from './api.js'
import { languages } from '../../data/languages.js'
import { ArchiveDialog } from './Transactions.jsx'
import { dayText, midnight, money, statusNames } from './metrics.js'

export const when = (t) => new Date(t).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })

function useList(kind, test) {
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  const load = useCallback(() => crm.list(kind, test).then((l) => { setList(l); setError('') }).catch((e) => setError(e.message)), [kind, test])
  useEffect(() => { load() }, [load])
  return [list, load, error]
}
const Loading = ({ error, load }) => error ? <div className="panel" role="alert"><h2>This list could not be loaded</h2><p className="panel__text">{error}</p><Button onClick={load}>Try again</Button></div> : <p className="loading" role="status">Loading</p>

function ProductSelect({ batches, ask }) {
  const { content } = useAdmin()
  const [id, setId] = useState('')
  const two = (p) => content.ebooks.find((e) => e.id === p)?.languages?.length > 1
  const choose = ask && (two(id) || content.combos.find((c) => c.id === id)?.productIds?.some(two))
  return (
    <><select name="product" required value={id} onChange={(e) => setId(e.target.value)}><option value="" disabled>Choose a product</option>
      {[['ebooks', 'eBooks'], ['courses', 'Courses'], ['liveClasses', 'Live classes'], ['combos', 'Combo offers']].map(([t, label]) => content[t].length > 0 && <optgroup key={t} label={label}>{content[t].flatMap((p) => { const own = t === 'liveClasses' && batches ? content.batches.filter((b) => b.classId === p.id) : []; return own.length ? own.map((b) => <option key={b.id} value={b.id}>{p.title}: {b.title}</option>) : <option key={p.id} value={p.id}>{p.title}</option> })}</optgroup>)}
    </select>
    {choose && <select name="language" required defaultValue="" aria-label="Language the customer bought"><option value="" disabled>Which language?</option>{Object.entries(languages).map(([code, l]) => <option key={code} value={code}>{l.name}</option>)}</select>}</>
  )
}
/** Name, contact and product fields shared by both forms. */
const People = ({ batches, ask }) => (
  <>
    <label><span>Customer name (required)</span><input name="name" required maxLength={100} /></label>
    <label><span>Phone</span><input name="phone" type="tel" maxLength={20} /></label>
    <label><span>Email</span><input name="email" type="email" maxLength={200} /></label>
    <label><span>Product (required)</span><ProductSelect batches={batches} ask={ask} /></label>
  </>
)

function EntryForm({ children, save, label, onClose }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try { await save(Object.fromEntries(new FormData(e.currentTarget))) } catch (err) { setError(err.message); setBusy(false) }
  }
  return (
    <form className="crm-form" onSubmit={submit}>
      {children}
      {error && <p className="field__error" role="alert">{error}</p>}
      <div className="btn-row"><button type="submit" className="btn btn--primary btn--sm" disabled={busy}>{busy ? 'Saving' : label}</button><Button variant="outline" size="sm" onClick={onClose}>Cancel</Button></div>
    </form>
  )
}

export function FollowUpView({ test }) {
  const { notify } = useAdmin()
  const [list, load, error] = useList('followups', test)
  const [show, setShow] = useState('Required')
  const [adding, setAdding] = useState(false)
  if (!list) return <Loading error={error} load={load} />
  const save = async (f, patch, text) => { try { await crm.saveFollowup(f.id, patch); notify(text); await load() } catch (e) { notify(e.message, 'error') } }
  const shown = list.filter((f) => (show === 'Done' ? ['Converted', 'Not interested'].includes(f.status) : f.status === show))
  const total = (s) => list.filter((f) => (s === 'Done' ? ['Converted', 'Not interested'].includes(f.status) : f.status === s)).length
  return (
    <section className="panel">
      <div className="panel__head"><h2>Needs follow-up</h2>{!adding && <Button size="sm" onClick={() => setAdding(true)}>Add an enquiry</Button>}</div>
      <p className="panel__text">Nothing is sent automatically. When someone pays, their follow-up closes by itself. Marking a customer as converted here does not add revenue.</p>
      {adding && (
        <EntryForm label="Save enquiry" onClose={() => setAdding(false)} save={async (p) => { await crm.addEnquiry(p); setAdding(false); notify('Enquiry saved'); load() }}>
          <People /><label className="is-wide"><span>What did they ask?</span><textarea name="notes" rows={2} maxLength={1000} /></label>
        </EntryForm>
      )}
      <div className="chips__row crm-filter">{['Required', 'Contacted', 'Done'].map((s) => <button type="button" key={s} className="chip" aria-pressed={show === s} onClick={() => setShow(s)}>{s === 'Required' ? 'To contact' : s} <span>{total(s)}</span></button>)}</div>
      {shown.length ? <ul className="followups">{shown.map((f) => <FollowUp key={f.id + f.updated_at} f={f} save={save} />)}</ul> : <p>{show === 'Required' ? 'No one is waiting for a follow-up.' : 'Nothing here yet.'}</p>}
    </section>
  )
}

function FollowUp({ f, save }) {
  const [notes, setNotes] = useState(f.notes || '')
  const [date, setDate] = useState(f.next_date || '')
  const phone = (f.phone || '').replace(/\D/g, '')
  const changed = notes !== (f.notes || '') || date !== (f.next_date || '')
  const open = ['Required', 'Contacted'].includes(f.status)
  return (
    <li>
      <div className="followups__who">
        <strong>{f.name}</strong>
        <span>{f.phone}</span><span>{f.email}</span>
      </div>
      <div className="followups__what">
        <p><strong>{f.product_title || 'General question'}</strong>{f.amount && <>, {money(f.amount)}</>}</p>
        <p><span className={`badge ${f.priority === 'High' ? 'badge--published' : ''}`}>{f.reason}</span> {!open && <span className="badge">{f.status}</span>}</p>
        <p>Last activity {when(f.activity)}{f.last_contacted && <>. Contacted {when(f.last_contacted)}</>}</p>
        <div className="followups__edit">
          <label><span>Notes</span><textarea rows={1} value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} /></label>
          <label><span>Next follow-up</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
          {changed && <Button size="sm" variant="outline" onClick={() => save(f, { notes: notes.trim() || null, next_date: date || null }, 'Notes saved')}>Save notes</Button>}
        </div>
      </div>
      <div className="followups__do">
        {phone.length >= 10 && <Button size="sm" variant="primary" icon={MessageCircle} href={`https://wa.me/${phone}?text=${encodeURIComponent(`Hello ${f.name.split(' ')[0]}, this is Tarana Talks.`)}`}>Open WhatsApp</Button>}
        {f.status === 'Required' && <Button size="sm" variant="outline" onClick={() => save(f, { status: 'Contacted', last_contacted: new Date().toISOString() }, `${f.name} marked as contacted`)}>Mark as contacted</Button>}
        {open ? <><button type="button" className="link-btn" onClick={() => save(f, { status: 'Converted' }, `${f.name} marked as converted`)}>Mark as converted</button><button type="button" className="link-btn" onClick={() => save(f, { status: 'Not interested' }, `${f.name} marked as not interested`)}>Mark as not interested</button></>
          : f.status === 'Not interested' && <button type="button" className="link-btn" onClick={() => save(f, { status: 'Required' }, `${f.name} is back on the list`)}>Put back on the list</button>}
      </div>
    </li>
  )
}

export function DirectView() {
  const { notify } = useAdmin()
  const [list, load, error] = useList('direct')
  const [adding, setAdding] = useState(false)
  const [ask, setAsk] = useState(null)
  if (!list) return <Loading error={error} load={load} />
  const decide = async (o, verified, sure) => {
    const result = await crm.decideDirect(o.id, verified, sure)
    if (result !== 'ok') return setAsk({ kind: 'twin', o, code: result })
    setAsk(null)
    notify(verified ? `${money(o.amount)} from ${o.customer_name} is counted as revenue. Their email goes out within 5 minutes.` : 'Payment rejected')
    load()
  }
  const attempt = (o, v) => decide(o, v).catch((e) => notify(e.message, 'error'))
  return (
    <section className="panel">
      <div className="panel__head"><h2>Record direct payment</h2>{!adding && <Button size="sm" onClick={() => setAdding(true)}>Add a payment</Button>}</div>
      <p className="panel__text">For Google Pay QR and other UPI payments that did not go through Razorpay. A payment counts as revenue only after you have seen the money in your account and verified it here.</p>
      {adding && (
        <EntryForm label="Save payment" onClose={() => setAdding(false)} save={async (p) => { await crm.recordDirect(p); setAdding(false); notify('Saved. Verify it once you see the money.'); load() }}>
          <People batches ask />
          <label><span>Amount received (₹, required)</span><input name="amount" type="number" min="1" step="0.01" required /></label>
          <label><span>UPI transaction ID</span><input name="reference" maxLength={80} /></label>
          <label><span>Date (required)</span><input name="date" type="date" required defaultValue={dayText(midnight())} max={dayText(midnight())} /></label>
          <label className="is-wide"><span>Notes</span><textarea name="notes" rows={2} maxLength={1000} /></label>
        </EntryForm>
      )}
      {list.length ? <ul className="records">{list.map((o) => (
        <li key={o.id}>
          <div><strong>{o.customer_name}</strong><span>{[o.customer_phone, o.customer_email].filter(Boolean).join(', ')}</span></div>
          <div><span>{o.product_title}{o.language && ` (${languages[o.language].name})`}</span><span>{[o.reference && `UPI ${o.reference}`, new Date(o.created_at).toLocaleDateString('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }), o.notes].filter(Boolean).join(', ')}</span></div>
          <strong className="records__amount">{money(o.amount)}{o.amount_refunded > 0 && <small> {money(o.amount_refunded)} refunded</small>}</strong>
          <span className={`badge ${o.paid_at ? 'badge--published' : ''}`}>{o.status === 'pending' ? 'Pending verification' : o.status === 'successful' ? 'Verified' : statusNames[o.status]}</span>
          <span className="records__do">
            {!o.paid_at && <Button size="sm" onClick={() => attempt(o, true)}>Verify</Button>}
            {o.status === 'pending' && <button type="button" className="link-btn" onClick={() => attempt(o, false)}>Reject</button>}
            {o.paid_at && o.status === 'successful' && <button type="button" className="link-btn" onClick={() => setAsk({ kind: 'undo', o })}>Undo</button>}
            {o.paid_at && o.status !== 'refunded' && <button type="button" className="link-btn" onClick={() => setAsk({ kind: 'refund', o })}>Record refund</button>}
            <button type="button" className="link-btn" onClick={() => setAsk({ kind: 'archive', o })}>Remove from active CRM</button>
          </span>
        </li>))}
      </ul> : <p>No direct payments recorded yet.</p>}
      {ask?.kind === 'twin' && <ConfirmDialog key="twin" title="This may already be counted" confirm="Count both payments" onClose={() => setAsk(null)} onConfirm={() => decide(ask.o, true, true)}><p>{ask.o.customer_name} already has a paid order for this product: {ask.code}. Verify this one only if it was a separate payment.</p></ConfirmDialog>}
      {ask?.kind === 'undo' && <ConfirmDialog key="undo" title="Remove this payment from revenue?" confirm="Mark as rejected" onClose={() => setAsk(null)} onConfirm={() => decide(ask.o, false)}><p>{money(ask.o.amount)} from {ask.o.customer_name} will be marked as rejected. You can verify it again later.</p></ConfirmDialog>}
      {ask?.kind === 'archive' && <ArchiveDialog orders={[ask.o]} onClose={() => setAsk(null)} onDone={() => { setAsk(null); load() }} />}
      {ask?.kind === 'refund' && <RefundDialog o={ask.o} onClose={() => setAsk(null)} onDone={() => { setAsk(null); notify('Refund recorded'); load() }} />}
    </section>
  )
}

function RefundDialog({ o, onClose, onDone }) {
  const left = o.amount_paid - o.amount_refunded
  const [amount, setAmount] = useState(String(left))
  return (
    <ConfirmDialog title="Record a refund" confirm="Record refund" onClose={onClose} onConfirm={async () => { await crm.refundDirect(o.id, Number(amount) || 0); onDone() }}>
      <p>This records money you have already sent back. It does not send any money.</p>
      <label className="crm-form__one"><span>Amount returned (₹)</span><input type="number" min="1" max={left} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
    </ConfirmDialog>
  )
}
