import { useId, useRef, useState } from 'react'
import { FileUp } from 'lucide-react'
import { useAdmin } from './AdminContext.jsx'
import { asset } from '../utils/links.js'
import { plural } from '../utils/format.js'

const MOST = 20
/**
 * A PDF to preview, and how many of its pages are free. The PDF is read on this computer and is
 * never uploaded. Only pictures of the free pages are, so the rest cannot reach the website.
 */
export default function SamplePdfField({ field, value, onChange, error }) {
  const { content } = useAdmin()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [typed, setTyped] = useState(null)
  const input = useRef(null)
  const id = useId()
  const pages = value?.pending ? value.pages.map((p) => p.previewUrl) : (value?.pageIds || []).map((p) => asset(content.media.find((m) => m.id === p)?.url)).filter(Boolean)
  const read = async (file, count) => {
    if (!file) return
    setProblem('')
    setBusy(true)
    try { onChange(await (await import('./pdf.js')).prepareSample(file, count)) } catch (e) { setProblem(e.message) }
    setBusy(false)
    if (input.current) input.current.value = ''
  }
  const apply = async () => {
    const n = Number(typed)
    setTyped(null)
    if (typed === null || n === pages.length) return
    if (!Number.isInteger(n) || n < 1 || n > MOST) return setProblem(`Type a whole number from 1 to ${MOST}.`)
    setProblem('')
    if (value.pending) return read(value.file, n)
    if (n > value.pageIds.length) return setProblem('To show more pages, choose the PDF again with Replace. The website keeps only the free ones.')
    onChange({ ...value, pageIds: value.pageIds.slice(0, n) })
  }
  return (
    <div className="field document-field" data-field={field.key} tabIndex={-1}>
      <span className="field__label" id={`${id}-l`}>{field.label}</span>
      <input ref={input} type="file" accept="application/pdf,.pdf" aria-labelledby={`${id}-l`} className="visually-hidden" tabIndex={-1} onChange={(e) => read(e.target.files[0], pages.length || 3)} />
      {value ? (
        <>
          <p className="document-field__name"><strong>{value.name}</strong><span>{plural(pages.length, 'free page')} of {value.total}{value.pending ? '. Uploaded when you save.' : ''}</span></p>
          <label className="sample-count"><span className="field__label">Free pages, counted from the first</span><input type="number" inputMode="numeric" min={1} max={Math.min(MOST, value.total)} disabled={busy} value={typed ?? pages.length} onChange={(e) => setTyped(e.target.value)} onBlur={apply} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} /></label>
          {pages.length >= value.total && <p className="field__error">Every page of this file will be public. That is right for a separate sample file. If this is the full eBook you sell, lower the number.</p>}
          <div className="document-field__pages" tabIndex={0} role="group" aria-label="Free pages">{pages.map((src, i) => <img key={src} src={src} alt={`Page ${i + 1}`} />)}</div>
          <div className="image-field__actions">
            <button type="button" className="link-btn" disabled={busy} onClick={() => input.current.click()}>{busy ? 'Reading the PDF' : 'Replace'}</button>
            <button type="button" className="link-btn link-btn--danger" onClick={() => onChange(null)}>Remove</button>
          </div>
        </>
      ) : <button type="button" className="document-field__drop" disabled={busy} onClick={() => input.current.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); read(e.dataTransfer.files[0], 3) }}><FileUp size={26} aria-hidden="true" /><span>{busy ? 'Reading the PDF' : 'Choose or drop the PDF'}</span></button>}
      {(problem || error) && <p className="field__error" role="alert">{problem || error}</p>}
      <p className="field__help">{field.help}</p>
    </div>
  )
}
