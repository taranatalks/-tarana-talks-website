import { pic } from '../utils/images.js'

/** Closing call to action with an instrument entering from each side. */
export default function CtaSection({ title, text, children, left = 'tabla', right = 'flute' }) {
  return (
    <section className="cta">
      <img className="cta__art cta__art--left" {...pic(`/assets/scene/hero-${left}.webp`, '(max-width: 760px) 240px, 340px')} alt="" loading="lazy" />
      <img className="cta__art cta__art--right" data-art={right} {...pic(`/assets/scene/hero-${right}.webp`, '(max-width: 760px) 240px, 340px')} alt="" loading="lazy" />
      <div className="container cta__copy">
        <h2>{title}</h2>
        {text && <p className="lead">{text}</p>}
        <div className="btn-row btn-row--center">{children}</div>
      </div>
    </section>
  )
}
