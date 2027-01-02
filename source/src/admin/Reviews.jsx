import { useCallback, useEffect, useState } from 'react'
import { BadgeCheck, Image, Video } from 'lucide-react'
import Button from '../components/Button.jsx'
import Stars from '../components/Stars.jsx'
import { ConfirmDialog, PageHeader } from './ui.jsx'
import { useAdmin } from './AdminContext.jsx'
import { crm } from './crm/api.js'
import { monthName, monthWords } from '../utils/reviews.js'
import './crm/crm.css'

const views = [['Pending', 'To check'], ['Approved', 'On the website'], ['Hidden', 'Hidden']]
const when = (t) => new Date(t).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })

/** A file that could not be moved, in plain words. The commonest cause is the Google Drive permission. */
const problem = (error) => (/permission to call|authori[sz]ation/i.test(error) ? 'waiting: your Google Sheet is not allowed to use Google Drive yet. In the Sheet, open Extensions > Apps Script, run allowGoogle and tick every box. The file is safe and moves by itself after that.' : `problem: ${error}`)

/** Every customer review. Nothing appears on the website until it is approved here or in the Google Sheet. */
export default function Reviews() {
  const { notify } = useAdmin()
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  const [view, setView] = useState('Pending')
  const [deleting, setDeleting] = useState(null)
  const [asks, setAsks] = useState(true)
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => Promise.all([crm.reviews(), crm.reviewOrders(), crm.reviewMonth()]).then(([l, paid, on]) => { setAsks(on); setList(l.map((r) => ({ ...r, match: paid[r.id] }))); setError('') }).catch((e) => setError(e.message)), [])
  useEffect(() => { load() }, [load])
  const save = async (r, status, reply, text) => {
    try { await crm.setReview(r.id, status, reply); notify(text); await load() } catch (e) { notify(e.message, 'error') }
  }
  const verify = async (r, on) => {
    try { await crm.verifyReview(r.id, on); notify(on ? 'Marked as a verified buyer' : 'The mark is removed'); await load() } catch (e) { notify(e.message, 'error') }
  }
  const switchMonth = async () => {
    setBusy(true)
    try { const on = await crm.reviewMonth(!asks); setAsks(on); notify(on ? 'The review form asks for the month again' : 'The review form no longer asks for the month') } catch (e) { notify(e.message, 'error') }
    setBusy(false)
  }
  const shown = list?.filter((r) => r.status === view) || []
  return (
    <>
      <PageHeader title="Reviews" text="Approve a review to show it on its product page. Approve critical ones too: buyers trust a page more when it shows them, and hiding honest criticism can mislead people." />
      {error ? <div className="panel" role="alert"><h2>The reviews could not be loaded</h2><p className="panel__text">{error}</p><Button onClick={load}>Try again</Button></div>
        : !list ? <p className="loading" role="status">Loading</p> : (<>
          <section className="panel review-option">
            <div><h2>Month of purchase</h2><p className="panel__text">{asks ? 'The review form asks “When did you buy it?”, or “When did you join?” for live classes. The month is shown with the review.' : 'The review form does not ask for the month. New reviews show the month they were written. Months already given stay on their reviews.'}</p></div>
            <button type="button" className="switch" role="switch" aria-checked={asks} aria-label="Ask for the month of purchase" disabled={busy} onClick={switchMonth}><i aria-hidden="true" /><span>{asks ? 'On' : 'Off'}</span></button>
          </section>
          <section className="panel">
            <div className="chips__row crm-filter">{views.map(([s, label]) => <button type="button" key={s} className="chip" aria-pressed={view === s} onClick={() => setView(s)}>{label} <span>{list.filter((r) => r.status === s).length}</span></button>)}</div>
            {shown.length ? <ul className="admin-reviews">{shown.map((r) => <Row key={r.id + r.updated_at + r.verified} r={r} save={save} onDelete={() => setDeleting(r)} onVerify={(on) => verify(r, on)} />)}</ul> : <p>{view === 'Pending' ? 'No reviews are waiting.' : 'Nothing here yet.'}</p>}
          </section>
        </>)}
      {deleting && <ConfirmDialog title="Delete this review for good?" confirm="Delete review" onClose={() => setDeleting(null)} onConfirm={async () => { await crm.deleteReview(deleting.id); setDeleting(null); notify('Review deleted'); load() }}><p>The words, name and email of {deleting.name} are erased. Photos and videos go to the bin in your Google Drive. Use Hide instead if you only want it off the website.</p></ConfirmDialog>}
    </>
  )
}

function Row({ r, save, onDelete, onVerify }) {
  const m = r.match
  const [reply, setReply] = useState(r.reply || '')
  const changed = reply.trim() !== (r.reply || '')
  return (
    <li>
      <div>
        <p className="admin-reviews__top"><Stars value={r.rating} /><strong>{r.name}</strong>{r.place && <span>{r.place}</span>}{r.verified && <span className="badge"><BadgeCheck size={14} aria-hidden="true" /> Verified buyer</span>}</p>
        <p className="admin-reviews__meta">{r.product_title}, {when(r.created_at)}{r.email && <>, {r.email}</>}</p>
        {r.bought && <p className="admin-reviews__meta">Customer says: {monthWords(r.product_type).show.toLowerCase()} {monthName(r.bought.slice(0, 7))}.</p>}
        <p className="admin-reviews__meta">{m ? <><strong>Paid order found with this {m.by}:</strong> {m.code}, paid {new Date(m.paid).toLocaleDateString('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' })}.{m.by === 'name' && (m.others > 0 ? ` ${m.others} more ${m.others === 1 ? 'customer has' : 'customers have'} this name, so check carefully.` : ' Check that it is the same person.')}</> : 'No paid order with this name or email, so check it yourself.'}</p>
        {m && (m.by === 'name' || r.verified) && <button type="button" className="link-btn" onClick={() => onVerify(!r.verified)}>{r.verified ? 'Remove the Verified buyer mark' : 'Give the Verified buyer mark'}</button>}
        <p className="admin-reviews__body">{r.body}</p>
        {r.review_media.length > 0 && <ul className="admin-reviews__files">{r.review_media.map((m, i) => { const Icon = m.kind === 'video' ? Video : Image; const name = `${m.kind === 'video' ? 'Video' : 'Photo'} ${i + 1}`; return <li key={m.id}><Icon size={17} aria-hidden="true" />{m.drive_id ? <a href={`https://drive.google.com/file/d/${m.drive_id}/view`} target="_blank" rel="noopener noreferrer">{name}</a> : <span>{name}, {m.error ? problem(m.error) : 'moving to Google Drive'}</span>}{m.drive_id && r.status === 'Approved' && !m.shared && <span>{m.error ? `not visible yet, ${problem(m.error)}` : 'visible within 5 minutes'}</span>}</li> })}</ul>}
        <label className="admin-reviews__reply"><span>Public reply (optional)</span><textarea rows={2} maxLength={1000} value={reply} onChange={(e) => setReply(e.target.value)} /></label>
      </div>
      <div className="admin-reviews__do">
        {r.status !== 'Approved' && <Button size="sm" onClick={() => save(r, 'Approved', reply, 'The review is on the website')}>Approve</Button>}
        {changed && r.status === 'Approved' && <Button size="sm" onClick={() => save(r, r.status, reply, 'Reply saved')}>Save reply</Button>}
        {r.status !== 'Hidden' && <Button size="sm" variant="outline" onClick={() => save(r, 'Hidden', reply, 'The review is hidden')}>Hide</Button>}
        <button type="button" className="link-btn" onClick={onDelete}>Delete</button>
      </div>
    </li>
  )
}
