import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Mail, X } from 'lucide-react'
import Button from '../components/Button.jsx'
import Field from './Fields.jsx'
import { crm } from './crm/api.js'
import { kinds } from './fulfilment.js'
import './crm/crm.css'

/** What the customer receives after paying. Saved together with the product, batch or instructor. */
export default function Fulfilment({ collection, record, value, onChange }) {
  const kind = kinds[collection]
  const [preview, setPreview] = useState(false)
  const set = (key) => (v) => onChange({ ...value, data: { ...value.data, [key]: v } })
  const checks = Object.values(value.checks || {})
  const bad = checks.some((c) => c === 'private' || c === 'missing')
  return (
    <section className="panel" id="delivery">
      <h2>{kind.title}</h2>
      <p className="panel__text">{kind.text}</p>
      {kind.toggle && <button type="button" className="switch" role="switch" aria-checked={value.enabled} onClick={() => onChange({ ...value, enabled: !value.enabled })}><i aria-hidden="true" /><span>{kind.toggle}</span></button>}
      <div className="fields fulfil">
        {kind.fields.map((f) => <Field key={f.key} field={f} record={value.data} value={value.data[f.key]} onChange={set(f.key)} />)}
      </div>
      {bad && <p className="field__error" role="alert">A customer could not open one of these links. In Google Drive, choose Share, then set General access to "Anyone with the link".</p>}
      {!bad && checks.length > 0 && checks.every((c) => c === 'open') && <p className="field__help">Checked: customers can open {checks.length === 1 ? 'this link' : 'these links'}.</p>}
      {kind.preview && (
        <div className="btn-row">
          <Button size="sm" variant="outline" icon={Mail} disabled={!record} onClick={() => setPreview(true)}>Preview email</Button>
          {collection === 'batches' && record && <Link className="link-btn" to={`/admin/crm/students?batch=${record.id}`}>See enrolled students</Link>}
          {!record && <span className="field__help">Save once to preview the email.</span>}
        </div>
      )}
      {preview && <EmailPreview collection={collection} id={record.id} value={value} onClose={() => setPreview(false)} />}
    </section>
  )
}

export function EmailPreview({ collection, id, value, onClose }) {
  const ref = useRef(null)
  const [mail, setMail] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { ref.current.showModal(); crm.previewEmail(collection, id, value.data).then(setMail).catch((e) => setError(e.message)) }, []) // eslint-disable-line
  return (
    <dialog ref={ref} className="dialog dialog--mail" aria-labelledby="mail-title" onClose={onClose}>
      <div className="dialog__inner">
        <button type="button" className="dialog__close" onClick={() => ref.current.close()} aria-label="Close"><X size={20} /></button>
        <h2 id="mail-title">Email preview</h2>
        {error && <p className="field__error" role="alert">{error}</p>}
        {mail ? <><p>Subject: <strong>{mail.subject}</strong><br />Sample customer and order. {collection === 'combos' && 'The products and price are the ones you last saved.'}{collection === 'batches' && 'The schedule and price are the ones you last saved.'}</p><iframe title="Email" sandbox="" srcDoc={mail.html} /></> : !error && <p role="status">Loading</p>}
      </div>
    </dialog>
  )
}
