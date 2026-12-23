import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import Button from '../../components/Button.jsx'
import { useAdmin } from '../AdminContext.jsx'
import { crm } from './api.js'
import DeliveryDialog, { MailBadge } from './DeliveryDialog.jsx'
import { money } from './metrics.js'

const PAGE = 50

/** Everyone with a paid place in a class. One row for each batch a student joined. */
export default function Students({ test }) {
  const { content } = useAdmin()
  const [params, setParams] = useSearchParams()
  const batch = params.get('batch') || ''
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(null)
  const load = useCallback(() => crm.students(test, batch, search, limit).then((d) => { setData(d); setError('') }).catch((e) => setError(e.message)), [test, batch, search, limit])
  useEffect(() => { const t = setTimeout(load, search ? 300 : 0); return () => clearTimeout(t) }, [load, search])
  const title = (b) => `${content.liveClasses.find((c) => c.id === b.classId)?.title || 'Class'}: ${b.title}`
  if (error && !data) return <div className="panel" role="alert"><h2>Students could not be loaded</h2><p className="panel__text">{error}</p><Button onClick={load}>Try again</Button></div>
  return (
    <section className="panel">
      <h2>Students</h2>
      <p className="panel__text">Everyone with a paid place in a class. A student who joins two batches has one row for each.</p>
      <div className="txn-bar">
        <label><span className="visually-hidden">Batch</span><select value={batch} onChange={(e) => { setParams(e.target.value ? { batch: e.target.value } : {}); setLimit(PAGE) }}><option value="">All batches</option>{content.batches.map((b) => <option key={b.id} value={b.id}>{title(b)}</option>)}</select></label>
        <label className="txn-search"><Search size={17} aria-hidden="true" /><span className="visually-hidden">Search students</span><input type="search" value={search} placeholder="Name, Student ID or phone" onChange={(e) => { setSearch(e.target.value); setLimit(PAGE) }} /></label>
      </div>
      {!data ? <p className="loading" role="status">Loading</p> : data.rows.length ? (
        <ul className="records">{data.rows.map((s) => (
          <li key={s.id}>
            <div><strong>{s.customer_name}</strong><span>{s.student_id}</span><span>{[s.customer_phone, s.customer_email].filter(Boolean).join(', ')}</span></div>
            <div><span>{s.class_title}</span><span>{[s.batch_title || 'Batch not chosen', s.instructor_name].filter(Boolean).join(', ')}</span><span>{s.reference}, {new Date(s.created_at).toLocaleDateString('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' })}</span></div>
            <strong className="records__amount">{money(s.amount_paid)}</strong>
            <span className={`badge ${s.status === 'Confirmed' ? 'badge--published' : ''}`}>{s.status}</span><MailBadge status={s.mail_status} />
            <span className="records__do"><button type="button" className="link-btn" onClick={() => setOpen(s.order_id)}>Details and email</button></span>
          </li>))}
        </ul>
      ) : <p>{search || batch ? 'No student matches.' : 'No students yet. They appear here as soon as a class payment is confirmed.'}</p>}
      {data?.total > data?.rows.length && <div className="btn-row"><Button variant="outline" size="sm" onClick={() => setLimit((l) => l + PAGE)}>Show more ({data.total - data.rows.length} left)</Button></div>}
      {open && <DeliveryDialog order={open} onClose={() => { setOpen(null); load() }} />}
    </section>
  )
}
