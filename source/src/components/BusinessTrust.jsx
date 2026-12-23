import { useEffect, useRef, useState } from 'react'
import { BadgeCheck, FileText, X, ZoomIn, ZoomOut } from 'lucide-react'
import Reveal from './Reveal.jsx'
import Button from './Button.jsx'
import { asset } from '../utils/links.js'
import { useContent } from '../content/ContentProvider.jsx'

const useBusiness = () => {
  const b = useContent().pages?.['business-verification']
  return b && b.on !== false ? b : null
}

/** The uploaded certificate, page by page. The PDF itself is one tap away. */
function Certificate({ business, onClose }) {
  const ref = useRef(null)
  const [large, setLarge] = useState(false)
  const { certificate } = business
  useEffect(() => { ref.current.showModal() }, [])
  return (
    <dialog ref={ref} className="viewer" aria-labelledby="viewer-title" onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}>
      <header className="viewer__bar">
        <h2 id="viewer-title">Udyam Registration Certificate</h2>
        <button type="button" className="viewer__icon" onClick={() => setLarge(!large)} aria-pressed={large} aria-label={large ? 'Fit to the screen' : 'Make it larger'}>{large ? <ZoomOut size={21} /> : <ZoomIn size={21} />}</button>
        <button type="button" className="viewer__icon" onClick={() => ref.current.close()} aria-label="Close the certificate"><X size={22} /></button>
      </header>
      <div className={`viewer__pages ${large ? 'is-large' : ''}`} tabIndex={0} role="group" aria-label="Certificate pages">
        {certificate.pages.map((src, i) => <img key={src} src={asset(src)} alt={`Udyam Registration Certificate, page ${i + 1} of ${certificate.pages.length}`} />)}
      </div>
      <footer className="viewer__foot"><a className="text-link" href={certificate.url} target="_blank" rel="noopener noreferrer">Open the PDF</a></footer>
    </dialog>
  )
}

/** Opens the viewer, or the PDF itself when its pages have no pictures. */
function CertificateButton({ business, children, className, plain }) {
  const [open, setOpen] = useState(false)
  const { certificate } = business
  if (!certificate?.url) return null
  if (!certificate.pages?.length) return plain ? <a className={className} href={certificate.url} target="_blank" rel="noopener noreferrer">{children}</a> : <Button href={certificate.url} variant="outline" icon={FileText}>{children}</Button>
  return (
    <>
      {plain ? <button type="button" className={className} aria-haspopup="dialog" onClick={() => setOpen(true)}>{children}</button> : <Button variant="outline" icon={FileText} aria-haspopup="dialog" onClick={() => setOpen(true)}>{children}</Button>}
      {open && <Certificate business={business} onClose={() => setOpen(false)} />}
    </>
  )
}

/** Says that the business is registered, and nothing more than that. */
export default function BusinessTrust() {
  const b = useBusiness()
  if (!b) return null
  const rows = [b.businessName && ['Registered name', b.businessName], b.registrationNumber && ['Udyam registration number', b.registrationNumber], ...(b.details || []).filter((d) => d.label && d.value).map((d) => [d.label, d.value])].filter(Boolean)
  return (
    <section className="udyam" aria-labelledby="udyam-title">
      <div className="container">
        <Reveal className="udyam__card">
          <span className="udyam__badge" aria-hidden="true"><BadgeCheck size={34} strokeWidth={1.6} /></span>
          <div className="udyam__copy">
            <h2 id="udyam-title">{b.title}</h2>
            {b.text && <p>{b.text}</p>}
            <CertificateButton business={b}>View Udyam Certificate</CertificateButton>
          </div>
          <div className="udyam__facts">
            {rows.length > 0 && <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
            <p>Udyam is a business registration. It is not a government endorsement of our products.</p>
          </div>
        </Reveal>
      </div>
    </section>
  )
}

/** A small line in the footer. */
export function BusinessFooter() {
  const b = useBusiness()
  if (!b || b.footerOn === false) return null
  const inner = <><BadgeCheck size={18} strokeWidth={1.8} aria-hidden="true" /><span>Udyam Registered Business{b.registrationNumber && <small>{b.registrationNumber}</small>}</span></>
  return b.certificate?.url ? <CertificateButton business={b} plain className="footer__udyam">{inner}</CertificateButton> : <p className="footer__udyam">{inner}</p>
}
