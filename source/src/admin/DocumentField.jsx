import { useId, useRef, useState } from 'react'
import { ExternalLink, FileUp } from 'lucide-react'
import { useAdmin } from './AdminContext.jsx'
import { asset } from '../utils/links.js'

/** Choose, preview, replace or remove a PDF. It is uploaded when the form is saved. */
export default function DocumentField({ field, value, onChange, error }) {
  const { content, mode } = useAdmin()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const input = useRef(null)
  const id = useId()
  const pages = value?.pending ? value.pages.map((p) => p.previewUrl) : (value?.pageIds || []).map((p) => asset(content.media.find((m) => m.id === p)?.url)).filter(Boolean)
  const choose = async (file) => {
    if (!file) return
    setProblem('')
    setBusy(true)
    try {
      if (mode !== 'backend') throw new Error('Documents need the live backend. They are not part of the demo.')
      onChange(await (await import('./pdf.js')).preparePdf(file))
    } catch (e) { setProblem(e.message) }
    setBusy(false)
    if (input.current) input.current.value = ''
  }
  return (
    <div className="field document-field" data-field={field.key} tabIndex={-1}>
      <span className="field__label" id={`${id}-l`}>{field.label}</span>
      <input ref={input} type="file" accept="application/pdf,.pdf" aria-labelledby={`${id}-l`} className="visually-hidden" tabIndex={-1} onChange={(e) => choose(e.target.files[0])} />
      {value ? (
        <>
          <p className="document-field__name"><strong>{value.name}</strong><span>{(value.size / 1024).toFixed(0)} KB, {pages.length} {pages.length === 1 ? 'page' : 'pages'}{value.pending ? '. It is uploaded when you save.' : ''}</span></p>
          <div className="document-field__pages" tabIndex={0} role="group" aria-label="Certificate preview">{pages.map((src, i) => <img key={src} src={src} alt={`Page ${i + 1}`} />)}</div>
          <div className="image-field__actions">
            <a className="link-btn" href={value.pending ? value.fileUrl : value.url} target="_blank" rel="noopener"><ExternalLink size={16} aria-hidden="true" />Open the PDF</a>
            <button type="button" className="link-btn" disabled={busy} onClick={() => input.current.click()}>{busy ? 'Reading the PDF' : 'Replace'}</button>
            <button type="button" className="link-btn link-btn--danger" onClick={() => onChange(null)}>Remove</button>
          </div>
        </>
      ) : <button type="button" className="document-field__drop" disabled={busy} onClick={() => input.current.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); choose(e.dataTransfer.files[0]) }}><FileUp size={26} aria-hidden="true" /><span>{busy ? 'Reading the PDF' : 'Choose or drop the PDF'}</span></button>}
      {(problem || error) && <p className="field__error" role="alert">{problem || error}</p>}
      {field.help && <p className="field__help">{field.help}</p>}
    </div>
  )
}
