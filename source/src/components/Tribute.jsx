import { pic } from '../utils/images.js'
import Reveal from './Reveal.jsx'
import { useContent } from '../content/ContentProvider.jsx'

/** A quiet page of the listing given to a maestro. Text and photograph come from the dashboard. */
export default function Tribute() {
  const t = useContent().pages?.tribute
  if (!t || t.on === false || !t.quote) return null
  return (
    <section className="tribute" aria-labelledby="tribute-name">
      <div className={`tribute__art ${t.photo ? 'tribute__art--photo' : ''}`}>
        <img {...pic(t.photo || '/assets/scene/sitar.webp', '(max-width: 900px) 90vw, 520px')} alt={t.photo ? `${t.title}, in black and white` : ''} loading="lazy" />
      </div>
      <div className="container">
        <Reveal as="figure" className="tribute__copy">
          <blockquote cite={t.sourceUrl || undefined}><p>&ldquo;{t.quote}&rdquo;</p></blockquote>
          <figcaption>
            <strong id="tribute-name">{t.title}</strong>
            <span>{t.role}{t.years && `, ${t.years}`}</span>
            {t.source && <span className="tribute__source">From his essay {t.sourceUrl ? <a href={t.sourceUrl} target="_blank" rel="noopener noreferrer"><cite>{t.source}</cite></a> : <cite>{t.source}</cite>}</span>}
            {t.photo && t.photoCredit && <small>Photograph: {t.photoCredit}</small>}
          </figcaption>
        </Reveal>
      </div>
    </section>
  )
}
