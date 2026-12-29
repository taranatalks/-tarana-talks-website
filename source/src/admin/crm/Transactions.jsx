import { useCallback, useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import Button from '../../components/Button.jsx'
import { useAdmin } from '../AdminContext.jsx'
import { ConfirmDialog } from '../ui.jsx'
import { crm } from './api.js'
import { languageName } from '../../data/languages.js'
import DeliveryDialog, { MailBadge } from './DeliveryDialog.jsx'
import { chargeOn, methodNames, money, statusNames } from './metrics.js'

const when = (t) => new Date(t).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })
const many = (n) => `${n} ${n === 1 ? 'transaction' : 'transactions'}`
const reasons = ['Test purchase', 'Duplicate', 'Incorrect details', 'Other']
const PAGE = 50

/** Which reason, plus an optional note. "Other" needs the note. */
function Reason({ value, onChange }) {
  return (
    <div className="archive-reason">
      <label><span>Why are you removing {value.many ? 'them' : 'it'}?</span>
        <select value={value.kind} onChange={(e) => onChange({ ...value, kind: e.target.value })}><option value="" disabled>Choose a reason</option>{reasons.map((r) => <option key={r}>{r}</option>)}</select></label>
      <label><span>{value.kind === 'Other' ? 'Reason (required)' : 'Note (optional)'}</span><input value={value.note} maxLength={250} onChange={(e) => onChange({ ...value, note: e.target.value })} /></label>
    </div>
  )
}
const reasonText = ({ kind, note }) => {
  if (!kind || (kind === 'Other' && !note.trim())) throw new Error('Say why you are removing this.')
  return [kind !== 'Other' && kind, note.trim()].filter(Boolean).join(': ')
}
function Effect({ orders }) {
  const paid = orders.reduce((n, o) => n + Number(o.amount_paid), 0)
  return <p>{paid > 0 && <><strong>{money(paid)}</strong> of confirmed revenue will stop counting. </>}The {orders.length === 1 ? 'record stays' : 'records stay'} in the archive and in your Google Sheet. Nothing changes in Razorpay and no refund is made.</p>
}

export function ArchiveDialog({ orders, onClose, onDone }) {
  const { notify } = useAdmin()
  const [reason, setReason] = useState({ kind: '', note: '' })
  const [o] = orders
  return (
    <ConfirmDialog title="Remove from active CRM?" confirm="Remove from active CRM" onClose={onClose} onConfirm={async () => { await crm.archive([o.id], reasonText(reason)); notify(`${o.code} is archived`); onDone() }}>
      <p>{o.code}: {o.product_title}, {money(o.amount)}, {o.customer_name}.</p>
      <Effect orders={orders} />
      <Reason value={reason} onChange={setReason} />
    </ConfirmDialog>
  )
}

/** Asks how many, shows exactly which ones, then archives those by their ID. */
function LatestDialog({ test, onClose, onDone }) {
  const { notify } = useAdmin()
  const [n, setN] = useState('')
  const [found, setFound] = useState(null)
  const [reason, setReason] = useState({ kind: '', note: '', many: true })
  if (!found) {
    return (
      <ConfirmDialog key="ask" title="Remove latest transactions" confirm="Continue" onClose={onClose} onConfirm={async () => {
        if (!/^[1-9]\d{0,5}$/.test(n.trim())) throw new Error('Enter a whole number, 1 or more.')
        const list = await crm.latest(Number(n), test)
        if (!list.rows.length) throw new Error(list.in_progress ? 'The only transactions left are still in progress.' : 'There are no active transactions to remove.')
        setFound(list)
      }}>
        <label className="crm-form__one"><span>How many recent transactions do you want to remove from active CRM?</span><input type="number" inputMode="numeric" min="1" step="1" value={n} onChange={(e) => setN(e.target.value)} autoFocus /></label>
      </ConfirmDialog>
    )
  }
  const { rows } = found
  return (
    <ConfirmDialog key="confirm" title={`Archive ${many(rows.length)}?`} confirm={`Archive ${many(rows.length)}`} onClose={onClose} onConfirm={async () => { const done = await crm.archive(rows.map((o) => o.id), reasonText(reason)); notify(`${many(done)} archived`); onDone() }}>
      {rows.length < Number(n) && <p className="archive-short"><strong>You asked for {n}, but only {rows.length} can be archived.</strong>{found.in_progress > 0 && ` ${found.in_progress} more ${found.in_progress === 1 ? 'is' : 'are'} still in progress.`}</p>}
      <p>You are about to archive the latest {many(rows.length)}. {rows.length === 1 ? 'It' : 'They'} will be excluded from active CRM reporting but will remain available in the archive.</p>
      <ul className="archive-list" tabIndex={0} aria-label="Transactions to archive">{rows.map((o) => <li key={o.id}><span><strong>{o.code}</strong> {o.customer_name}, {o.product_title}</span><span>{statusNames[o.status]}, {money(o.amount)}<small>{when(o.recorded_at)}</small></span></li>)}</ul>
      <Effect orders={rows} />
      <Reason value={reason} onChange={setReason} />
    </ConfirmDialog>
  )
}

export function TransactionsView({ test }) {
  const { notify } = useAdmin()
  const [archived, setArchived] = useState(false)
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [ask, setAsk] = useState(null)
  const [picked, setPicked] = useState([])
  const load = useCallback(() => crm.transactions(archived, test, search, limit).then((d) => { setData({ ...d, for: archived }); setError('') }).catch((e) => setError(e.message)), [archived, test, search, limit])
  useEffect(() => { const t = setTimeout(load, search ? 300 : 0); return () => clearTimeout(t) }, [load, search])
  const show = (v) => { setArchived(v); setSearch(''); setLimit(PAGE); setPicked([]) }
  const done = () => { setAsk(null); setPicked([]); load() }
  const restore = async (ids) => { try { const n = await crm.restore(ids); notify(`${many(n)} restored. ${n === 1 ? 'It counts' : 'They count'} again.`); done() } catch (e) { notify(e.message, 'error') } }
  const free = async (o) => { try { await crm.chargeFree(o.id, !o.charge_free); await load(); notify(o.charge_free ? `Razorpay charge added back to ${o.code}` : `${o.code} has no Razorpay charge`) } catch (e) { notify(e.message, 'error') } }
  if (error && !data) return <div className="panel" role="alert"><h2>Transactions could not be loaded</h2><p className="panel__text">{error}</p><Button onClick={load}>Try again</Button></div>
  const rows = data?.for === archived ? data.rows : null
  const all = rows?.length > 0 && rows.every((o) => picked.includes(o.id))
  return (
    <section className="panel">
      <div className="panel__head"><h2>{archived ? 'Archived Transactions' : 'Transactions'}</h2>{!archived && <Button size="sm" variant="outline" onClick={() => setAsk('latest')}>Remove Latest Transactions</Button>}</div>
      <p className="panel__text">{archived ? 'These count in no figure. Restore one and it counts again straight away.' : 'Every payment attempt and purchase, newest first. Remove test, duplicate or incorrect ones to keep your figures right. Nothing is deleted.'}</p>
      <div className="txn-bar">
        <div className="chips__row"><button type="button" className="chip" aria-pressed={!archived} onClick={() => show(false)}>Active</button><button type="button" className="chip" aria-pressed={archived} onClick={() => show(true)}>Archived{data && <span> {data.archived}</span>}</button></div>
        <label className="txn-search"><Search size={17} aria-hidden="true" /><span className="visually-hidden">Search transactions</span><input type="search" value={search} placeholder={archived ? 'Name, product, order or reason' : 'Name, product or order'} onChange={(e) => { setSearch(e.target.value); setLimit(PAGE) }} /></label>
      </div>
      {archived && rows?.length > 0 && (
        <div className="txn-pick"><label className="check"><input type="checkbox" checked={all} onChange={() => setPicked(all ? [] : rows.map((o) => o.id))} /><span>Select all shown</span></label>{picked.length > 0 && <Button size="sm" onClick={() => restore(picked)}>Restore {many(picked.length)}</Button>}</div>
      )}
      {!rows ? <p className="loading" role="status">Loading</p> : rows.length ? (
        <ul className="records">{rows.map((o) => (
          <li key={o.id}>
            {archived && <input type="checkbox" aria-label={`Select ${o.code}`} checked={picked.includes(o.id)} onChange={() => setPicked((p) => (p.includes(o.id) ? p.filter((x) => x !== o.id) : [...p, o.id]))} />}
            <div><strong>{o.customer_name}</strong><span>{[o.customer_phone, o.customer_email].filter(Boolean).join(', ')}</span></div>
            <div><span>{o.product_title}{o.language && !o.items && <> <span className="badge badge--language">{languageName(o.language)}</span></>}{o.items && <small className="txn-items">Combo: {o.items.join(', ')}</small>}</span><span>{[o.code, when(o.created_at), o.method && methodNames[o.method]].filter(Boolean).join(', ')}</span>
              {!archived && o.channel === 'razorpay' && o.paid_at && <span className="txn-charge">{o.charge_free ? 'No Razorpay charge (offer)' : `Razorpay charge ${money(chargeOn(o.amount_paid))}`} <button type="button" className="link-btn" onClick={() => free(o)}>{o.charge_free ? 'Add charge' : 'Mark as free'}</button></span>}
              {!archived && o.paid_at && <span className="txn-mail"><MailBadge status={o.mail} />{o.student_id && <span>{o.student_id}</span>}<button type="button" className="link-btn" onClick={() => setAsk({ mail: o.id })}>{o.product_type === 'liveClasses' ? 'Enrolment and email' : 'Delivery and email'}</button></span>}
              {archived && <span className="txn-why"><strong>{o.archive_reason}</strong>. Archived {when(o.archived_at)} by {o.archived_by}</span>}
              {!archived && o.restored_at && <span>Restored {when(o.restored_at)}. {o.restored_by?.startsWith('Automatic') ? 'A payment arrived after it was archived.' : ''}</span>}</div>
            <strong className="records__amount">{money(o.amount)}{o.amount_refunded > 0 && <small> {money(o.amount_refunded)} refunded</small>}</strong>
            <span className={`badge ${o.paid_at ? 'badge--published' : ''}`}>{o.channel === 'direct' && o.status === 'pending' ? 'To verify' : statusNames[o.status]}</span>
            <span className="records__do">{archived ? <Button size="sm" variant="outline" onClick={() => restore([o.id])}>Restore</Button>
              : o.channel === 'razorpay' && ['initiated', 'pending'].includes(o.status) ? <span className="txn-busy">In progress</span>
                : <button type="button" className="link-btn" onClick={() => setAsk(o)}>Remove from active CRM</button>}</span>
          </li>))}
        </ul>
      ) : <p>{search ? 'Nothing matches your search.' : archived ? 'Nothing has been archived.' : 'No transactions yet.'}</p>}
      {rows && data.total > rows.length && <div className="btn-row"><Button variant="outline" size="sm" onClick={() => setLimit((l) => l + PAGE)}>Show more ({data.total - rows.length} left)</Button></div>}
      {ask === 'latest' && <LatestDialog test={test} onClose={() => setAsk(null)} onDone={done} />}
      {ask?.mail && <DeliveryDialog order={ask.mail} onClose={() => { setAsk(null); load() }} />}
      {ask?.id && <ArchiveDialog orders={[ask]} onClose={() => setAsk(null)} onDone={done} />}
    </section>
  )
}
