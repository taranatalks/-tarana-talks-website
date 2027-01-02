import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { Award } from 'lucide-react'
import Logo from './Logo.jsx'
import Reveal from './Reveal.jsx'
import { useLive, useParallax } from '../hooks/useMotion.js'
import { useContent } from '../content/ContentProvider.jsx'

/** A certificate standing in space. It leans a little with the pointer, and a light passes over it while it is in view. */
function Sheet3D() {
  const ref = useRef(null)
  useLive(ref)
  useParallax(ref)
  return (
    <div className="cert3d" ref={ref} aria-hidden="true">
      <div className="cert3d__body">
        <i className="cert3d__back" /><i className="cert3d__edge" />
        <div className="cert3d__face">
          <div className="cert3d__page">
            <Logo height={26} lazy />
            <b>Certificate of Achievement</b>
            <span>This certificate is proudly awarded to</span>
            <strong>Your Name</strong>
            <em />
            <u /><u />
            <p><s /><s /><s /></p>
          </div>
          <i className="cert3d__light" />
        </div>
        <span className="cert3d__seal"><Award size={30} strokeWidth={1.75} /></span>
      </div>
    </div>
  )
}

/** "How to get your certificate", on course and live class pages. The words come from the dashboard, under Pages. */
export default function CertificateGuide() {
  const g = useContent().pages?.['certificate-guide']
  const steps = (g?.steps || []).filter((s) => s.title)
  if (!g || g.on === false || !steps.length) return null
  return (
    <section className="certguide" id="certificate" aria-labelledby="certificate-title">
      <div className="container">
        <div className="certguide__top">
          <Reveal className="certguide__copy">
            <h2 id="certificate-title">{g.title}</h2>
            {g.text && <p className="lead">{g.text}</p>}
          </Reveal>
          <Sheet3D />
        </div>
        <ol className="certguide__steps">
          {steps.map((s, i) => <Reveal as="li" key={i} delay={i * 90}><span className="certguide__n" aria-hidden="true">{i + 1}</span><div><h3>{s.title}</h3><p>{s.text}</p></div></Reveal>)}
        </ol>
        {g.note && <p className="certguide__note">{g.note}</p>}
        {(g.highlightTitle || g.highlight) && (
          <div className="certguide__gold">
            <Award size={40} strokeWidth={1.5} aria-hidden="true" />
            <div>{g.highlightTitle && <h3>{g.highlightTitle}</h3>}{g.highlight && <p>{g.highlight}</p>}</div>
            <Link className="text-link" to="/verify-certificate">Check a certificate</Link>
          </div>
        )}
      </div>
    </section>
  )
}
