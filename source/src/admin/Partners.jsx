import { useCallback, useEffect, useMemo, useState } from 'react'
import { Download, MessageCircle, Search } from 'lucide-react'
import Button from '../components/Button.jsx'
import { ConfirmDialog, PageHeader } from './ui.jsx'
import { useAdmin } from './AdminContext.jsx'
import { crm } from './crm/api.js'
import { instruments, offers, partnerStatuses } from '../data/partner.js'
import { instrumentText, offerText, showPhone } from '../utils/partner.js'
import { whatsappTo } from '../utils/links.js'
import './crm/crm.css'

const when = (t) => new Date(t).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })
const whatsappText = (r) => (r.whatsapp_at ? `Continued, ${when(r.whatsapp_at)}` : 'Not continued')
const hello = (r) => `Hello ${r.name.split(' ')[0]}! This is Tarana Talks. Thank you for your interest in becoming a partner (${r.code}).`

function exportCsv(rows) {
  // A cell that starts like a formula would run in Excel or Sheets, so it gets a quote mark in front.
  const cell = (v) => { const t = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(t) && !/^\+\d{1,4} \d+$/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"` }
  const columns = [['Partner Lead ID', (r) => r.code], ['Submitted', (r) => when(r.submitted_at)], ['Status', (r) => r.status], ['Name', (r) => r.name], ['Email', (r) => r.email], ['WhatsApp', (r) => showPhone(r.phone)], ['Wants to offer', offerText],
    ['Plays an instrument', (r) => (r.plays ? 'Yes' : 'No')], ['Instruments', instrumentText], ['Experience', (r) => r.experience], ['WhatsApp button', whatsappText], ['Notes', (r) => r.notes], ['Customer ID', (r) => r.customer]]
  const text = [columns.map(([h]) => cell(h)), ...rows.map((r) => columns.map(([, get]) => cell(get(r))))].map((l) => l.join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['\ufeff', text], { type: 'text/csv;charset=utf-8' }))
  Object.assign(document.createElement('a'), { href: url, download: `partner-enquiries-${new Date().toISOString().slice(0, 10)}.csv` }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Everyone who filled in the "Become a Partner" form. */
export default function Partners() {
  const { notify } = useAdmin()
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  const [find, setFind] = useState({ text: '', status: '', offer: '', instrument: '' })
  const [shown, setShown] = useState(30)
  const [deleting, setDeleting] = useState(null)
  const load = useCallback(() => crm.partners().then((l) => { setList(l); setError('') }, (e) => setError(e.message)), [])
  useEffect(() => { load() }, [load])
  const rows = useMemo(() => {
    const words = find.text.toLowerCase().split(/\s+/).filter(Boolean)
    return (list || []).filter((r) => {
      const text = [r.code, r.name, r.email, r.phone, offerText(r), instrumentText(r), r.experience, r.notes].join(' ').toLowerCase()
      return words.every((w) => text.includes(w)) && (!find.status || r.status === find.status) && (!find.offer || r.offer === find.offer) && (!find.instrument || (find.instrument === 'none' ? !r.plays : r.instruments.includes(find.instrument)))
    })
  }, [list, find])
  const put = (key) => (e) => { setFind({ ...find, [key]: e.target.value }); setShown(30) }
  const save = async (r, status, notes, text) => {
    try { await crm.savePartner(r.id, status, notes); setList((l) => l.map((x) => (x.id === r.id ? { ...x, status, notes: notes.trim() || null } : x))); notify(text); return true } catch (e) { notify(e.message, 'error'); return false }
  }

  return (
    <>
      <PageHeader title="Partner Enquiries" text="Everyone who filled in the Become a Partner form.">
        {rows.length > 0 && <Button size="sm" variant="outline" icon={Download} onClick={() => exportCsv(rows)}>Download as CSV</Button>}
      </PageHeader>
      {error ? <div className="panel" role="alert"><h2>The enquiries could not be loaded</h2><p className="panel__text">{error}</p><Button onClick={load}>Try again</Button></div>
        : !list ? <p className="loading" role="status">Loading</p> : (
          <section className="panel">
            <div className="chips__row crm-filter">
              <button type="button" className="chip" aria-pressed={!find.status} onClick={() => setFind({ ...find, status: '' })}>All <span>{list.length}</span></button>
              {partnerStatuses.map((s) => <button type="button" key={s} className="chip" aria-pressed={find.status === s} onClick={() => setFind({ ...find, status: s })}>{s} <span>{list.filter((r) => r.status === s).length}</span></button>)}
            </div>
            <div className="partners-find">
              <label className="txn-search"><Search size={17} aria-hidden="true" /><span className="visually-hidden">Search enquiries</span><input type="search" placeholder="Name, email, number or ID" value={find.text} onChange={put('text')} /></label>
              <label><span className="visually-hidden">What they offer</span><select value={find.offer} onChange={put('offer')}><option value="">Any offering</option>{offers.map((o) => <option key={o}>{o}</option>)}</select></label>
              <label><span className="visually-hidden">Instrument</span><select value={find.instrument} onChange={put('instrument')}><option value="">Any instrument</option><option value="none">Does not play</option>{instruments.map((o) => <option key={o}>{o}</option>)}</select></label>
            </div>
            {rows.length ? <ul className="partners">{rows.slice(0, shown).map((r) => <Enquiry key={r.id} r={r} save={save} onDelete={() => setDeleting(r)} />)}</ul> : <p>{list.length ? 'Nothing matches.' : 'No enquiries yet. They appear here as soon as someone sends the form.'}</p>}
            {rows.length > shown && <Button size="sm" variant="outline" onClick={() => setShown(shown + 30)}>Show more</Button>}
          </section>
        )}
      {deleting && <ConfirmDialog title={`Delete ${deleting.code}?`} confirm="Delete enquiry" onClose={() => setDeleting(null)} onConfirm={async () => { await crm.deletePartner(deleting.id); setDeleting(null); notify('Enquiry deleted'); load() }}><p>The details of {deleting.name} are erased for good. Use this when someone asks you to delete their data. Otherwise choose Rejected.</p></ConfirmDialog>}
    </>
  )
}

function Enquiry({ r, save, onDelete }) {
  const [notes, setNotes] = useState(r.notes || '')
  const [busy, setBusy] = useState(false)
  const run = async (...args) => { setBusy(true); await save(r, ...args); setBusy(false) }
  return (
    <li>
      <details>
        <summary>
          <span><strong>{r.name}</strong><small>{r.code}, {when(r.submitted_at)}</small></span>
          <span>{offerText(r)}<small>{r.plays ? `${instrumentText(r)}. ${r.experience}` : 'Does not play an instrument'}</small></span>
          <span className={`badge ${r.status === 'New' ? 'badge--published' : r.status === 'Rejected' ? 'badge--bad' : ''}`}>{r.status}</span>
        </summary>
        <div className="partners__more">
          <dl className="status-list">
            <div><dt>Email</dt><dd><a href={`mailto:${r.email}`}>{r.email}</a></dd></div>
            <div><dt>WhatsApp</dt><dd>{showPhone(r.phone)}</dd></div>
            <div><dt>Wants to offer</dt><dd>{offerText(r)}</dd></div>
            <div><dt>Plays an instrument</dt><dd>{r.plays ? 'Yes' : 'No'}</dd></div>
            {r.plays && <div><dt>Instruments</dt><dd>{instrumentText(r)}</dd></div>}
            {r.plays && <div><dt>Experience</dt><dd>{r.experience}</dd></div>}
            <div><dt>Continue to WhatsApp</dt><dd>{whatsappText(r)}</dd></div>
            {r.customer && <div><dt>Also a customer</dt><dd>{r.customer}</dd></div>}
            {r.submissions > 1 && <div><dt>Sent the form</dt><dd>{r.submissions} times. The latest answers are shown.{r.history.map((h) => <small key={h.at}>{when(h.at)}: {offerText(h)}{h.plays && `, ${instrumentText(h)}, ${h.experience}`}</small>)}</dd></div>}
          </dl>
          <div className="partners__do">
            <label><span>Status</span><select value={r.status} disabled={busy} onChange={(e) => run(e.target.value, notes, `${r.code} is now ${e.target.value}`)}>{partnerStatuses.map((s) => <option key={s}>{s}</option>)}</select></label>
            <label><span>Internal notes</span><textarea rows={4} maxLength={5000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Only administrators see these." /></label>
            <div className="btn-row">
              {notes.trim() !== (r.notes || '') && <Button size="sm" disabled={busy} onClick={() => run(r.status, notes, 'Notes saved')}>Save notes</Button>}
              <Button size="sm" variant="outline" icon={MessageCircle} href={whatsappTo(r.phone, hello(r))}>Open WhatsApp</Button>
              <button type="button" className="link-btn link-btn--danger" onClick={onDelete}>Delete</button>
            </div>
          </div>
        </div>
      </details>
    </li>
  )
}
