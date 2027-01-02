import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft, CircleAlert, CircleCheck, Download, Eye, Mail, Pencil, PenLine, Plus, Search, X } from 'lucide-react'
import Button from '../../components/Button.jsx'
import { ConfirmDialog, PageHeader } from '../ui.jsx'
import { useAdmin } from '../AdminContext.jsx'
import { newId } from '../../content/model.js'
import { api, savePdf, showPdf } from './api.js'
import '../crm/crm.css'
import './certificates.css'

const categories = ['eBook', 'Online Course', 'Group Live Class', 'One-on-One Class', 'Other']
const date = (d) => new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`))
const when = (t) => new Date(t).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
const mailWord = { Sent: 'Sent successfully' }
const state = (c) => (c.status === 'Issued' ? mailWord[c.email_status] || c.email_status : c.status)
const tone = (c) => (c.status === 'Withdrawn' || ['Failed', 'Retry required'].includes(c.email_status) ? 'bad' : c.status === 'Draft' ? 'draft' : c.email_status === 'Sent' ? 'good' : 'plain')
const Status = ({ c }) => <span className={`badge cert-state cert-state--${tone(c)}`}>{state(c)}</span>
const needsRetry = (c) => c.status === 'Issued' && ['Failed', 'Retry required'].includes(c.email_status)

/** Certificate Management: the list, the form, one certificate, and who signs. */
export default function Certificates() {
  const { id } = useParams()
  return !id ? <List /> : id === 'new' ? <Form key="new" /> : id === 'signature' ? <Signature /> : <One key={id} id={id} />
}
const Back = ({ to = '/admin/certificates', children = 'All certificates' }) => <Link to={to} className="back"><ChevronLeft size={18} aria-hidden="true" />{children}</Link>
const Trouble = ({ error, retry }) => <div className="panel" role="alert"><h2>This could not be loaded</h2><p className="panel__text">{error}</p><Button onClick={retry}>Try again</Button></div>

const views = [
  ['All', () => true], ['Sent', (c) => c.status === 'Issued' && c.email_status === 'Sent'], ['Not sent', (c) => c.status === 'Issued' && ['Not sent', 'Sending'].includes(c.email_status)],
  ['Needs a retry', needsRetry], ['Drafts', (c) => c.status === 'Draft'], ['Withdrawn', (c) => c.status === 'Withdrawn'],
]
function List() {
  const { notify } = useAdmin()
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  const [find, setFind] = useState({ text: '', view: 'All', category: '', course: '' })
  const [shown, setShown] = useState(40)
  const [sending, setSending] = useState(null)
  const [busy, setBusy] = useState('')
  const load = useCallback(() => api.list().then((l) => { setList(l); setError('') }, (e) => setError(e.message)), [])
  useEffect(() => { load() }, [load])
  const courses = useMemo(() => [...new Set((list || []).map((c) => c.course))].sort(), [list])
  const rows = useMemo(() => {
    const words = find.text.toLowerCase().split(/\s+/).filter(Boolean)
    const view = views.find(([v]) => v === find.view)[1]
    return (list || []).filter((c) => { const text = `${c.code} ${c.name} ${c.email}`.toLowerCase(); return view(c) && words.every((w) => text.includes(w)) && (!find.category || c.category === find.category) && (!find.course || c.course === find.course) })
  }, [list, find])
  const set = (patch) => { setFind({ ...find, ...patch }); setShown(40) }
  const download = async (c) => {
    setBusy(c.id)
    try { savePdf(await api.pdf(c), c) } catch (e) { notify(e.message, 'error') }
    setBusy('')
  }
  return (
    <>
      <PageHeader title="Certificate Management" text="Check a student yourself, then make their certificate and email it.">
        <Button variant="outline" size="sm" icon={PenLine} to="/admin/certificates/signature">Signature</Button>
        <Button size="sm" icon={Plus} to="/admin/certificates/new">Issue New Certificate</Button>
      </PageHeader>
      {error ? <Trouble error={error} retry={load} /> : !list ? <p className="loading" role="status">Loading</p> : !list.length ? (
        <section className="panel panel--empty"><h2>No certificates yet</h2><p>When a student has finished a course or class and you have checked it, issue their first certificate here.</p><Button icon={Plus} to="/admin/certificates/new">Issue New Certificate</Button></section>
      ) : (
        <section className="panel">
          <div className="chips__row crm-filter">{views.filter(([v, f]) => v === 'All' || list.some(f)).map(([v, f]) => <button type="button" key={v} className="chip" aria-pressed={find.view === v} onClick={() => set({ view: v })}>{v} <span>{list.filter(f).length}</span></button>)}</div>
          <div className="partners-find">
            <label className="txn-search"><Search size={17} aria-hidden="true" /><span className="visually-hidden">Search certificates</span><input type="search" placeholder="Name, email or certificate ID" value={find.text} onChange={(e) => set({ text: e.target.value })} /></label>
            <label><span className="visually-hidden">Category</span><select value={find.category} onChange={(e) => set({ category: e.target.value })}><option value="">Any category</option>{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
            <label><span className="visually-hidden">Course or class</span><select value={find.course} onChange={(e) => set({ course: e.target.value })}><option value="">Any course or class</option>{courses.map((c) => <option key={c}>{c}</option>)}</select></label>
          </div>
          {rows.length ? (
            <div className="table-wrap">
              <table className="cert-table">
                <thead><tr>{['Certificate ID', 'Student', 'Course or class', 'Completed', 'Issued', 'Email status', 'Actions'].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
                <tbody>{rows.slice(0, shown).map((c) => (
                  <tr key={c.id}>
                    <td data-label="Certificate ID"><Link to={`/admin/certificates/${c.id}`} className="cert-code">{c.code}</Link></td>
                    <td data-label="Student"><strong>{c.name}</strong><small>{c.email}</small></td>
                    <td data-label="Course or class">{c.course}<small>{c.category}</small></td>
                    <td data-label="Completed">{date(c.completed_on)}</td>
                    <td data-label="Issued">{date(c.issued_on)}</td>
                    <td data-label="Email status"><Status c={c} /></td>
                    <td className="cert-actions">
                      {c.status === 'Draft' ? <Link className="link-btn" to={`/admin/certificates/${c.id}`}><Pencil size={16} aria-hidden="true" />Continue</Link> : <>
                        <Link className="link-btn" to={`/admin/certificates/${c.id}`} aria-label={`View certificate and details of ${c.code}`}><Eye size={16} aria-hidden="true" />View</Link>
                        <button type="button" className="link-btn" disabled={busy === c.id} onClick={() => download(c)} aria-label={`Download ${c.code}`}><Download size={16} aria-hidden="true" />Download</button>
                        {c.status === 'Issued' && <button type="button" className="link-btn" onClick={() => setSending(c)} aria-label={`${c.sends ? 'Resend' : 'Send'} ${c.code} by email`}><Mail size={16} aria-hidden="true" />{needsRetry(c) ? 'Retry' : c.sends ? 'Resend' : 'Send'}</button>}
                      </>}
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : <p>Nothing matches.</p>}
          {rows.length > shown && <Button size="sm" variant="outline" onClick={() => setShown(shown + 40)}>Show more</Button>}
        </section>
      )}
      {sending && <SendDialog c={sending} onClose={() => { setSending(null); load() }} />}
    </>
  )
}

/** Sends again, to the same address or a corrected one. It is always the same certificate with the same ID. */
function SendDialog({ c, onClose }) {
  const ref = useRef(null)
  const [email, setEmail] = useState(c.email)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const once = useRef(false)
  const [error, setError] = useState('')
  useEffect(() => { ref.current.showModal() }, [])
  const go = async (e) => {
    e.preventDefault()
    if (once.current) return
    once.current = true
    setBusy(true); setError(''); setResult(null)
    try { setResult(await api.send(c, email.trim())) } catch (err) { setError(err.message) }
    once.current = false
    setBusy(false)
  }
  const sent = result?.email_status === 'Sent'
  return (
    <dialog ref={ref} className="dialog" aria-labelledby="send-title" onClose={onClose} onCancel={(e) => busy && e.preventDefault()}>
      <form className="dialog__inner" onSubmit={go}>
        <h2 id="send-title">{c.sends ? 'Send this certificate again' : 'Send this certificate'}</h2>
        <div className="dialog__text"><p>{c.name}, {c.course}. Certificate {c.code}.</p></div>
        {!sent && <label className="field"><span className="field__label">Email address</span><input type="email" required maxLength={200} value={email} disabled={busy} onChange={(e) => setEmail(e.target.value)} /></label>}
        <div className="cert-after"><Progress busy={busy} c={result} error={error} /></div>
        <div className="btn-row">
          {!sent && <Button type="submit" disabled={busy}>{busy ? 'Sending' : result || error ? 'Try again' : 'Send Certificate'}</Button>}
          <Button variant="outline" onClick={() => ref.current.close()} disabled={busy}>{sent ? 'Done' : 'Cancel'}</Button>
        </div>
      </form>
    </dialog>
  )
}
/** What is happening to the email, in the mail server's own terms. */
function Progress({ busy, c, error }) {
  const [look, Icon, title, text] = busy ? ['busy', Mail, 'Sending', 'Waiting for the mail server to answer. This can take a few seconds.']
    : error ? ['bad', CircleAlert, 'Not sent', error]
      : c?.email_status === 'Sent' ? ['good', CircleCheck, 'Sent successfully', `The mail server accepted it for ${c.email}${c.sent_at ? `, ${when(c.sent_at)}` : ''}. If the mailbox does not exist, a notice comes back to contact@taranatalks.com.`]
        : c && ['Failed', 'Retry required'].includes(c.email_status) ? ['bad', CircleAlert, c.email_status, c.email_error] : []
  return <div role="status">{title && <div className={`cert-progress cert-progress--${look}`}><Icon size={22} aria-hidden="true" /><div><strong>{title}</strong><p>{text}</p></div></div>}</div>
}

const blank = () => ({ id: newId(), name: '', email: '', student_id: '', product_id: null, course: '', category: '', instructor: '', completed_on: '', issued_on: today(), completed: null, assessed: null, called: null, remarks: '' })
const questions = [['completed', 'Has the student completed the course or class?'], ['assessed', 'Has the student successfully completed the assessment?'], ['called', 'Has the verification call been completed?']]

function Form({ draft, onSaved, onCancel }) {
  const { content } = useAdmin()
  const go = useNavigate()
  const [v, setV] = useState(() => draft || blank())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [twin, setTwin] = useState('')
  const products = useMemo(() => [
    ...content.courses.map((p) => [p, 'Online Course']), ...content.liveClasses.map((p) => [p, /one|individual|private|personal/i.test(p.classType || '') ? 'One-on-One Class' : 'Group Live Class']), ...content.ebooks.map((p) => [p, 'eBook']),
  ].map(([p, category]) => ({ id: p.id, title: p.title, category, instructor: content.instructors.find((i) => i.id === (p.instructorId || p.authorId))?.name || '' })), [content])
  const set = (patch) => { setV((x) => ({ ...x, ...patch })); setError('') }
  const put = (key) => ({ value: v[key] ?? '', onChange: (e) => set({ [key]: e.target.value }) })
  const choose = (title) => {
    const p = products.find((x) => x.title === title)
    set({ course: title, product_id: p?.id || null, ...(p && { category: p.category, instructor: v.instructor || p.instructor }) })
  }
  const save = async (again = false) => {
    setBusy(true); setError('')
    try {
      const c = await api.save({ ...v, again })
      setTwin('')
      if (onSaved) onSaved(c); else go(`/admin/certificates/${c.id}`, { replace: true })
    } catch (e) { if (e.duplicate) setTwin(e.duplicate); else { setTwin(''); setError(e.message) } setBusy(false) }
  }
  const submit = (e) => {
    e.preventDefault()
    const open = questions.find(([k]) => v[k] === null)
    if (open) return setError(`Answer this first: ${open[1]}`)
    if (!v.completed) return setError('A certificate says that the student completed the course. Generate it once the answer is Yes.')
    save()
  }
  const no = questions.slice(1).filter(([k]) => v[k] === false)
  return (
    <>
      {!draft && <div className="editor__head"><Back /><h1>Issue New Certificate</h1></div>}
      <form onSubmit={submit}>
        <fieldset disabled={busy}>
          <section className="panel">
            <h2>Student details</h2>
            <div className="fields">
              <label className="field field--half"><span className="field__label">Student full name</span><input required minLength={2} maxLength={80} autoComplete="off" {...put('name')} /><span className="field__help">Exactly as it should be printed.</span></label>
              <label className="field field--half"><span className="field__label">Registered email address</span><input type="email" required maxLength={200} autoComplete="off" {...put('email')} /><span className="field__help">The certificate is sent here.</span></label>
              <label className="field field--half"><span className="field__label">Course or live class name</span><input required maxLength={140} list="cert-products" autoComplete="off" placeholder="Choose one or type a name" value={v.course} onChange={(e) => choose(e.target.value)} /><datalist id="cert-products">{products.map((p) => <option key={p.id} value={p.title}>{p.category}</option>)}</datalist></label>
              <label className="field field--half"><span className="field__label">Category</span><select required {...put('category')}><option value="" disabled>Choose a category</option>{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
              <label className="field field--half"><span className="field__label">Instructor name <span className="field__required">(optional)</span></span><input maxLength={80} autoComplete="off" {...put('instructor')} /></label>
              <label className="field field--half"><span className="field__label">Student ID <span className="field__required">(optional)</span></span><input maxLength={40} autoComplete="off" {...put('student_id')} /><span className="field__help">For your records. It is not printed.</span></label>
              <label className="field field--half"><span className="field__label">Completion date</span><input type="date" required max={today()} {...put('completed_on')} /></label>
              <label className="field field--half"><span className="field__label">Certificate issue date</span><input type="date" required min={v.completed_on || undefined} {...put('issued_on')} /></label>
              <p className="field__help">Certificate ID: {draft ? <strong>{draft.code}</strong> : 'made for you when you press Generate Certificate.'}</p>
            </div>
          </section>
          <section className="panel">
            <h2>Verification details</h2>
            <p className="panel__text">For your own records. The student and visitors never see these.</p>
            {questions.map(([k, q]) => (
              <div key={k} className="cert-ask" role="radiogroup" aria-label={q}>
                <span>{q}</span>
                <span className="cert-ask__answers">{[[true, 'Yes'], [false, 'No']].map(([on, label]) => <label key={label}><input type="radio" name={k} checked={v[k] === on} onChange={() => set({ [k]: on })} />{label}</label>)}</span>
              </div>
            ))}
            {no.length > 0 && <p className="offer-state cert-note">You answered No to {no.length === 2 ? 'the assessment and the verification call' : no[0][0] === 'assessed' ? 'the assessment' : 'the verification call'}. You can still continue if your certificate does not need {no.length === 2 ? 'them' : 'it'}.</p>}
            <label className="field cert-remarks"><span className="field__label">Admin remarks <span className="field__required">(optional)</span></span><textarea rows={3} maxLength={1000} {...put('remarks')} /></label>
          </section>
          {error && <p className="field__error" role="alert">{error}</p>}
          <div className="btn-row cert-buttons">
            <Button type="submit">{busy ? 'Generating' : 'Generate Certificate'}</Button>
            <Button variant="outline" onClick={() => (onCancel ? onCancel() : go('/admin/certificates'))}>Cancel</Button>
          </div>
        </fieldset>
      </form>
      {twin && <ConfirmDialog title="This student already has this certificate" confirm="Make another one" onClose={() => { setTwin(''); setBusy(false) }} onConfirm={() => save(true)}><p>{v.name} has certificate {twin} for {v.course}. To send that one again, press Cancel and use Resend in the list.</p><p>Make another only if they completed the same course a second time.</p></ConfirmDialog>}
    </>
  )
}

function Sheet({ blob, label, width = 1600 }) {
  const canvas = useRef(null)
  const [error, setError] = useState('')
  useEffect(() => { if (blob) showPdf(blob, canvas.current, width).then(() => setError(''), () => setError('The preview could not be drawn here. Download the PDF to see it.')) }, [blob, width])
  return <>{error && <p className="field__error">{error}</p>}<canvas ref={canvas} role="img" aria-label={label} hidden={Boolean(error)} /></>
}
function Large({ blob, label, onClose }) {
  const ref = useRef(null)
  useEffect(() => { ref.current.showModal() }, [])
  return <dialog ref={ref} className="cert-large" aria-label={label} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}><button type="button" className="icon-btn" onClick={() => ref.current.close()} aria-label="Close preview"><X size={22} /></button><div><Sheet blob={blob} label={label} width={2200} /></div></dialog>
}

/** One certificate: a draft to check and send, or an issued one with its history. */
function One({ id }) {
  const { notify } = useAdmin()
  const go = useNavigate()
  const [c, setC] = useState(null)
  const [blob, setBlob] = useState(null)
  const [error, setError] = useState('')
  const [edit, setEdit] = useState(false)
  const [large, setLarge] = useState(false)
  const [busy, setBusy] = useState('')
  const [trouble, setTrouble] = useState('')
  const [dialog, setDialog] = useState('')
  const [why, setWhy] = useState('')
  const once = useRef(false) // a second press before the button greys out does nothing
  const load = useCallback(async () => {
    try {
      const row = await api.get(id)
      if (!row) throw new Error('This certificate does not exist. It may be a draft that was discarded.')
      setC(row); setError('')
      return row
    } catch (e) { setError(e.message); return null }
  }, [id])
  useEffect(() => { load() }, [load])
  // A draft is drawn again after each change. An issued one never changes.
  const version = c && (c.status === 'Draft' ? c.updated_at : 'stored')
  const [design, setDesign] = useState('')
  useEffect(() => {
    if (!version) return undefined
    let live = true
    setBlob(null); setDesign('')
    api.pdf(c).then((b) => live && setBlob(b), (e) => live && setDesign(e.message))
    return () => { live = false }
  }, [version]) // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <><Back /><Trouble error={error} retry={load} /></>
  if (!c) return <p className="loading" role="status">Loading</p>
  const draft = c.status === 'Draft'
  const label = `Certificate ${c.code} for ${c.name}`
  const download = async () => {
    if (once.current) return
    once.current = true
    setBusy('download'); setTrouble('')
    try { await api.issue(c, blob); savePdf(blob, c); await load() } catch (e) { setTrouble(e.message) }
    once.current = false
    setBusy('')
  }
  const send = async () => {
    if (once.current) return
    once.current = true
    setBusy('send'); setTrouble('')
    try { await api.send(await api.issue(c, blob)) } catch (e) { setTrouble(e.message) }
    await load()
    once.current = false
    setBusy('')
  }
  if (edit) return <><div className="editor__head"><Back to={`/admin/certificates/${id}`}>Back</Back><h1>Edit {c.code}</h1></div><Form draft={c} onCancel={() => setEdit(false)} onSaved={async () => { await load(); setEdit(false) }} /></>
  const facts = [['Student', c.name], ['Email', c.email], ['Course or class', c.course], ['Category', c.category], ['Instructor', c.instructor], ['Student ID', c.student_id], ['Completed on', date(c.completed_on)], ['Issued on', date(c.issued_on)]]
  const checks = [['Course or class completed', c.completed], ['Assessment completed', c.assessed], ['Verification call completed', c.called]]
  return (
    <>
      <div className="editor__head"><Back /><h1>{c.code} <Status c={c} /></h1></div>
      <div className="cert-one">
        <section className="panel cert-sheet">
          {design ? <p className="field__error" role="alert">{design}</p> : blob ? <button type="button" onClick={() => setLarge(true)} aria-label="Open the preview at full size"><Sheet blob={blob} label={label} /></button> : <p className="loading" role="status">Drawing the certificate</p>}
        </section>
        <section className="panel cert-do">
          <h2>{draft ? 'Check before you send' : 'Certificate details'}</h2>
          <dl className="status-list">{facts.filter(([, x]) => x).map(([k, x]) => <div key={k}><dt>{k}</dt><dd className={['Student', 'Email'].includes(k) ? 'is-key' : ''}>{x}</dd></div>)}</dl>
          <Progress busy={busy === 'send'} c={c.status === 'Issued' ? c : null} error={trouble} />
          {c.status === 'Withdrawn' && <p className="offer-state">Withdrawn {when(c.withdrawn_at)}{c.withdrawn_why && `: ${c.withdrawn_why}`}. The public check says it is no longer valid.</p>}
          <div className="cert-stack">
            {c.status === 'Issued' ? <Button icon={Mail} disabled={Boolean(busy)} onClick={() => setDialog('send')}>{needsRetry(c) ? 'Retry email' : c.sends ? 'Resend email' : 'Send Certificate'}</Button>
              : draft && <Button icon={Mail} disabled={Boolean(busy) || !blob} onClick={send}>{busy === 'send' ? 'Sending' : 'Send Certificate'}</Button>}
            <Button variant="outline" icon={Eye} disabled={!blob} onClick={() => setLarge(true)}>Preview Certificate</Button>
            <Button variant="outline" icon={Download} disabled={Boolean(busy) || !blob} onClick={download}>Download PDF</Button>
            {draft && <Button variant="outline" icon={Pencil} disabled={Boolean(busy)} onClick={() => setEdit(true)}>Edit details</Button>}
            {draft && <Button variant="outline" icon={X} disabled={Boolean(busy)} onClick={() => setDialog('discard')}>Cancel</Button>}
          </div>
          {draft ? <p className="field__help">Sending or downloading issues the certificate. After that its details are locked.</p> : c.status === 'Issued' && <button type="button" className="link-btn link-btn--danger" onClick={() => setDialog('withdraw')}>Withdraw this certificate</button>}
        </section>
      </div>
      <section className="panel">
        <h2>Verification records</h2>
        <dl className="status-list">{checks.map(([k, x]) => <div key={k}><dt>{k}</dt><dd>{x ? 'Yes' : 'No'}</dd></div>)}{c.remarks && <div><dt>Admin remarks</dt><dd className="cert-remark">{c.remarks}</dd></div>}</dl>
        <h2>History</h2>
        <ol className="cert-log">{c.log.map((l, i) => <li key={i}><strong>{l.action}</strong>{l.detail && <span>{l.detail}</span>}<small>{when(l.at)}, {l.actor}</small></li>)}</ol>
      </section>
      {large && blob && <Large blob={blob} label={label} onClose={() => setLarge(false)} />}
      {dialog === 'send' && <SendDialog c={c} onClose={() => { setDialog(''); load() }} />}
      {dialog === 'discard' && <ConfirmDialog title="Discard this draft?" confirm="Discard draft" onClose={() => setDialog('')} onConfirm={async () => { await api.discard(c.id); notify('Draft discarded'); go('/admin/certificates', { replace: true }) }}><p>Nothing was sent. The ID {c.code} will not be used again.</p></ConfirmDialog>}
      {dialog === 'withdraw' && <ConfirmDialog title={`Withdraw ${c.code}?`} confirm="Withdraw certificate" onClose={() => setDialog('')} onConfirm={async () => { await api.withdraw(c.id, why); setDialog(''); notify('Certificate withdrawn'); load() }}><p>Use this when a certificate was given by mistake or has a wrong detail. The public check will say that it is no longer valid, and it cannot be sent again. You can then issue a correct one.</p><label className="field"><span className="field__label">Reason <span className="field__required">(optional, for your records)</span></span><input value={why} maxLength={300} onChange={(e) => setWhy(e.target.value)} /></label></ConfirmDialog>}
    </>
  )
}

/** Trims the empty edges of a photo or scan of a signature, and makes white paper see-through. */
async function readSignature(file) {
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('This picture could not be opened. Use a PNG or JPG.') })
  const s = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height))
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(bitmap.width * s), height: Math.round(bitmap.height * s) })
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height), d = img.data
  let x0 = canvas.width, x1 = 0, y0 = canvas.height, y1 = 0
  for (let i = 0; i < d.length; i += 4) {
    const light = (d[i] + d[i + 1] + d[i + 2]) / 3
    d[i + 3] = Math.round(d[i + 3] * Math.min(1, Math.max(0, (215 - light) / 70)))
    if (d[i + 3] > 40) { const x = (i / 4) % canvas.width, y = Math.floor(i / 4 / canvas.width); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  }
  if (x1 <= x0 || y1 <= y0) throw new Error('No signature was found. Use a dark signature on white paper.')
  ctx.putImageData(img, 0, 0)
  const w = x1 - x0 + 1, h = y1 - y0 + 1, k = Math.min(1, 640 / w, 260 / h)
  const out = Object.assign(document.createElement('canvas'), { width: Math.round(w * k), height: Math.round(h * k) })
  out.getContext('2d').drawImage(canvas, x0, y0, w, h, 0, 0, out.width, out.height)
  return out.toDataURL('image/png')
}
function Signature() {
  const { notify } = useAdmin()
  const [v, setV] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => api.settings().then((s) => { setV(s); setError('') }, (e) => setError(e.message)), [])
  useEffect(() => { load() }, [load])
  if (!v) return <><Back />{error ? <Trouble error={error} retry={load} /> : <p className="loading" role="status">Loading</p>}</>
  const pick = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try { const signature = await readSignature(file); setV((x) => ({ ...x, signature })); setError('') } catch (err) { setError(err.message) }
  }
  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    try { setV(await api.settings(v)); setError(''); notify('Signature saved. New certificates will use it.') } catch (err) { setError(err.message) }
    setBusy(false)
  }
  return (
    <>
      <div className="editor__head"><Back /><h1>Authorised signature</h1></div>
      <form className="panel" onSubmit={save}>
        <p className="panel__text">This appears at the foot of each new certificate. Certificates already issued stay as they are.</p>
        <div className="fields">
          <label className="field field--half"><span className="field__label">Name of the person who signs</span><input required maxLength={60} value={v.signatory} onChange={(e) => setV({ ...v, signatory: e.target.value })} /></label>
          <label className="field field--half"><span className="field__label">Their role</span><input required maxLength={60} value={v.role} onChange={(e) => setV({ ...v, role: e.target.value })} /></label>
          <div className="field">
            <span className="field__label">Picture of the signature <span className="field__required">(optional)</span></span>
            {v.signature ? <div className="cert-signature"><img src={v.signature} alt="The signature" /></div> : <p className="field__help">Sign on white paper with a dark pen, take a clear photo and choose it here. The paper is removed for you. Without a picture, the line stays empty so you can sign a printed copy by hand.</p>}
            <div className="image-field__actions">
              <label className="link-btn cert-pick">{v.signature ? 'Replace' : 'Choose a picture'}<input type="file" accept="image/png,image/jpeg,image/webp" className="visually-hidden" onChange={pick} /></label>
              {v.signature && <button type="button" className="link-btn link-btn--danger" onClick={() => setV({ ...v, signature: null })}>Remove</button>}
            </div>
          </div>
        </div>
        {error && <p className="field__error" role="alert">{error}</p>}
        <div className="btn-row cert-buttons"><Button type="submit" disabled={busy}>{busy ? 'Saving' : 'Save'}</Button></div>
      </form>
    </>
  )
}
