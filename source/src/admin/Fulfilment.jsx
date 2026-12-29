import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Mail, X } from 'lucide-react'
import Button from '../components/Button.jsx'
import Field from './Fields.jsx'
import { crm } from './crm/api.js'
import { kinds, languageFields, languagesOf } from './fulfilment.js'
import { languages } from '../data/languages.js'
import { previewOf, previewTypeOf } from '../content/preview.js'
import { plural } from '../utils/format.js'
import './crm/crm.css'

/** What the customer receives after paying. Saved together with the product, batch or instructor. */
/**
 * The free preview of one language. It is saved with the page, not with the private delivery settings, because everyone may see it.
 * English is the preview every product has. Hindi is kept apart, in `previewHi`.
 */
function LanguagePreview({ code, page, setPage, busy }) {
  const name = languages[code].name
  const hi = page.previewHi || {}
  const v = code === 'hi' ? hi : { on: page.previewOn, pdf: previewTypeOf(page, 'ebooks') === 'pdf' ? page.previewPdf : null, thumbId: page.previewThumbId }
  const on = v.on !== false
  const set = (key, x) => {
    if (code === 'hi') return setPage('previewHi', { ...hi, [key]: x })
    setPage({ on: 'previewOn', pdf: 'previewPdf', thumbId: 'previewThumbId' }[key], x)
    if (key === 'pdf') setPage('previewType', x ? 'pdf' : null) // without the PDF, the pages added by hand are shown again
  }
  const other = code === 'en' && on && !v.pdf && previewOf(page, 'ebooks', Boolean)
  return (
    <div className="tongue__preview">
      <button type="button" className="switch" role="switch" aria-checked={on} aria-label={`${name} preview`} onClick={() => set('on', !on)}><i aria-hidden="true" /><span>{name} free preview: {on ? 'On' : 'Off'}</span></button>
      {on ? (
        <div className="fields">
          {other && <p className="field__help">Shown now: {other.type === 'pages' ? plural(other.pages.length, 'page') : `the ${other.type}`} added under Free preview (English), further down. A PDF chosen here takes its place.</p>}
          <Field field={{ key: `preview-${code}`, type: 'samplePdf', label: `${name} preview PDF`, help: 'Best is a separate sample file. The PDF stays on this computer. Only pictures of the free pages are uploaded.' }} record={page} value={v.pdf} onChange={(x) => set('pdf', x)} />
          <Field field={{ key: `thumb-${code}`, type: 'image', label: `${name} preview thumbnail (optional)`, fit: 'contain', ratio: '4 / 3', best: '600 x 800 px. Shown small beside the preview, for example the cover of this version' }} record={page} value={v.thumbId} onChange={(x) => set('thumbId', x)} />
        </div>
      ) : <p className="field__help">Visitors who choose {name} see no preview. They never see the other language's.</p>}
      <button type="submit" className="btn btn--outline btn--sm" disabled={busy}>{busy ? 'Saving' : `Save ${name} preview`}</button>
    </div>
  )
}

function Languages({ data, checks, onChange, ...preview }) {
  const all = languagesOf(data)
  const set = (code, key, v) => onChange({ ...data, languages: { ...all, [code]: { ...all[code], [key]: v } } })
  return (
    <div className="tongues">
      {Object.entries(languages).map(([code, l]) => {
        const v = all[code]
        const seen = checks[v.drive_link]
        return (
          <section key={code} className={`tongue ${v.on ? 'is-on' : ''}`} aria-label={l.name}>
            <div className="tongue__head"><h3>{l.name}{l.label !== l.name && <span lang={code}> {l.label}</span>}</h3>
              <button type="button" className="switch" role="switch" aria-checked={Boolean(v.on)} aria-label={`${l.name} version`} onClick={() => set(code, 'on', !v.on)}><i aria-hidden="true" /><span>{v.on ? 'On' : 'Off'}</span></button></div>
            {v.on ? (
              <div className="fields">
                {languageFields.map((f) => <Field key={f.key} field={{ ...f, label: `${l.name}: ${f.label}` }} record={v} value={v[f.key]} onChange={(x) => set(code, f.key, x)} />)}
                {seen === 'open' && <p className="field__help">Checked: customers can open this link.</p>}
                {(seen === 'private' || seen === 'missing') && <p className="field__error" role="alert">Customers cannot open this link. In Google Drive, choose Share, then "Anyone with the link".</p>}
                <LanguagePreview code={code} {...preview} />
              </div>
            ) : <p className="field__help">Not offered to customers.{v.drive_link ? ' Its link is kept for when you switch it on again.' : ' No link or preview is needed.'}</p>}
          </section>
        )
      })}
    </div>
  )
}

export default function Fulfilment({ collection, record, page, setPage, busy, value, onChange }) {
  const kind = kinds[collection]
  const [preview, setPreview] = useState(null)
  const offered = kind.languages ? Object.entries(languagesOf(value.data)).filter(([, l]) => l.on).map(([code]) => code) : []
  const set = (key) => (v) => onChange({ ...value, data: { ...value.data, [key]: v } })
  const checks = Object.values(value.checks || {})
  const bad = checks.some((c) => c === 'private' || c === 'missing')
  return (
    <section className="panel" id="delivery">
      <h2>{kind.title}</h2>
      <p className="panel__text">{kind.text}</p>
      {kind.toggle && <button type="button" className="switch" role="switch" aria-checked={value.enabled} onClick={() => onChange({ ...value, enabled: !value.enabled })}><i aria-hidden="true" /><span>{kind.toggle}</span></button>}
      {kind.languages && <Languages page={page} setPage={setPage} busy={busy} data={value.data} checks={value.checks || {}} onChange={(data) => onChange({ ...value, data })} />}
      <div className="fields fulfil">
        {kind.fields.map((f) => <Field key={f.key} field={f} record={value.data} value={value.data[f.key]} onChange={set(f.key)} />)}
      </div>
      {!kind.languages && bad && <p className="field__error" role="alert">A customer could not open one of these links. In Google Drive, choose Share, then set General access to "Anyone with the link".</p>}
      {!kind.languages && !bad && checks.length > 0 && checks.every((c) => c === 'open') && <p className="field__help">Checked: customers can open {checks.length === 1 ? 'this link' : 'these links'}.</p>}
      {kind.preview && (
        <div className="btn-row">
          {(offered.length ? offered : [null]).map((code) => <Button key={code || 'mail'} size="sm" variant="outline" icon={Mail} disabled={!record} onClick={() => setPreview({ code })}>{offered.length > 1 ? `Preview ${languages[code].name} email` : 'Preview email'}</Button>)}
          {collection === 'batches' && record && <Link className="link-btn" to={`/admin/crm/students?batch=${record.id}`}>See enrolled students</Link>}
          {!record && <span className="field__help">Save once to preview the email.</span>}
        </div>
      )}
      {preview && <EmailPreview collection={collection} id={record.id} value={kind.languages ? { ...value, data: { ...value.data, languages: languagesOf(value.data), preview_language: preview.code } } : value} onClose={() => setPreview(null)} />}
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
