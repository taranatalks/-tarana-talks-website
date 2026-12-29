import { useCallback, useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import Button from '../../components/Button.jsx'
import { useAdmin } from '../AdminContext.jsx'
import { crm } from './api.js'
import { languageName } from '../../data/languages.js'

const when = (t) => new Date(t).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })
const words = { Pending: 'Email waiting', Processing: 'Email being sent', Delivered: 'Email sent', Failed: 'Email failed', 'Retry Required': 'Email will be retried', 'Not Eligible': 'No email', Cancelled: 'Cancelled' }
export const MailBadge = ({ status }) => <span className={`badge ${status === 'Delivered' ? 'badge--published' : status === 'Failed' ? 'badge--bad' : ''}`}>{words[status] || 'No email sent'}</span>

/** One order's delivery or enrolment: what was sent, what went wrong, and a way to send it again. */
export default function DeliveryDialog({ order, onClose }) {
  const ref = useRef(null)
  const { content } = useAdmin()
  const [d, setD] = useState(null)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState('')
  const [batch, setBatch] = useState('')
  const [copied, setCopied] = useState('')
  const load = useCallback(() => crm.fulfilment(order).then((v) => { setD(v); setEmail((e) => e || v.emails[0]?.to_email || v.order.email || '') }).catch((e) => setError(e.message)), [order])
  useEffect(() => { ref.current.showModal(); load() }, [load])
  const send = async (e) => {
    e.preventDefault()
    setBusy(true); setError(''); setDone('')
    try { const to = await crm.sendEmail(order, email, batch); setDone(`The email goes to ${to} within 5 minutes.`); await load() } catch (err) { setError(err.message) }
    setBusy(false)
  }
  const copy = async (url) => { try { await navigator.clipboard.writeText(url); setCopied(url); setTimeout(() => setCopied(''), 2000) } catch { setError('Copying is blocked in this browser.') } }
  const e = d?.enrolment
  const record = e || d?.delivery
  const classBatches = d?.order.class ? content.batches.filter((b) => b.classId === d.order.class) : []
  const needsBatch = d?.order.class && !e?.batch_id
  const waiting = d?.emails.some((m) => ['Pending', 'Processing', 'Retry Required'].includes(m.status))
  return (
    <dialog ref={ref} className="dialog dialog--wide" aria-labelledby="delivery-title" onClose={onClose}>
      <div className="dialog__inner">
        <button type="button" className="dialog__close" onClick={() => ref.current.close()} aria-label="Close"><X size={20} /></button>
        <h2 id="delivery-title">{d ? `${d.order.name}, ${d.order.code}` : 'Delivery'}</h2>
        {!d ? !error && <p role="status">Loading</p> : (
          <>
            <table className="gst sums"><tbody>
              <tr><th scope="row">Product</th><td>{d.order.title}</td></tr>
              {d.order.language && <tr><th scope="row">Purchased language</th><td>{languageName(d.order.language)}</td></tr>}
              {e && <><tr><th scope="row">Student ID</th><td>{e.student_id}</td></tr><tr><th scope="row">Enrolment reference</th><td>{e.reference}</td></tr><tr><th scope="row">Batch</th><td>{e.batch_title || 'Not chosen'}</td></tr><tr><th scope="row">Instructor</th><td>{e.instructor_name || 'Not chosen'}</td></tr><tr><th scope="row">Enrolment</th><td>{e.status}, {when(e.created_at)}</td></tr></>}
              <tr><th scope="row">Email</th><td><MailBadge status={record?.mail_status} /></td></tr>
              {record?.last_attempt && <tr><th scope="row">Last attempt</th><td>{when(record.last_attempt)}</td></tr>}
              {record?.error && <tr><th scope="row">Reason</th><td>{record.error}</td></tr>}
            </tbody></table>
            {d.items?.length > 0 && <><h3>Products in this combo</h3><ul className="records">{d.items.map((i) => <li key={i.id}><div><strong>{i.title}</strong><span>{!i.links.length ? 'No working link. Add it on this product.' : i.sent ? `Sent ${when(i.sent)}` : 'Link ready, not sent yet'}</span>{i.links.map((l) => <span key={l.url}>{l.url}</span>)}</div>{i.links.length > 0 ? <Button size="sm" variant="outline" onClick={() => copy(i.links.map((l) => l.url).join('\n'))}>{copied === i.links.map((l) => l.url).join('\n') ? 'Copied' : 'Copy link'}</Button> : <span className="badge badge--bad">Missing</span>}</li>)}</ul></>}
            {d.links.length > 0 && <ul className="records">{d.links.map((l) => <li key={l.url}><div><strong>{l.label}</strong><span>{l.url}</span></div><Button size="sm" variant="outline" onClick={() => copy(l.url)}>{copied === l.url ? 'Copied' : 'Copy link'}</Button></li>)}</ul>}
            {d.order.paid && (
              <form className="crm-form" onSubmit={send}>
                <label className="is-wide"><span>{waiting ? 'Send now to' : d.emails.length ? 'Send again to' : 'Send to'}</span><input type="email" required value={email} onChange={(x) => setEmail(x.target.value)} /></label>
                {needsBatch && <label className="is-wide"><span>Batch</span><select required value={batch} onChange={(x) => setBatch(x.target.value)}><option value="" disabled>Choose the batch</option>{classBatches.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}</select></label>}
                <div className="btn-row"><button type="submit" className="btn btn--primary btn--sm" disabled={busy}>{busy ? 'Working' : 'Send email'}</button></div>
              </form>
            )}
            {done && <p role="status"><strong>{done}</strong></p>}
            {d.emails.length > 0 && <><h3>Email history</h3><ul className="records">{d.emails.map((m) => <li key={m.id}><div><strong>{m.to_email}</strong><span>{m.requested_by === 'Automatic' ? 'Automatic' : `Asked for by ${m.requested_by}`}, {when(m.created_at)}</span>{m.log.map((l) => <span key={l.at}>{when(l.at)}: {l.result}</span>)}</div><MailBadge status={m.status} /></li>)}</ul></>}
          </>
        )}
        {error && <p className="field__error" role="alert">{error}</p>}
      </div>
    </dialog>
  )
}
