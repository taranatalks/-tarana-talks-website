import { pic } from '../utils/images.js'
import PartnerButton from '../components/PartnerButton.jsx'
import Button from '../components/Button.jsx'
import Reveal from '../components/Reveal.jsx'
import Script from '../components/Script.jsx'
import NotFoundPage from './NotFoundPage.jsx'
import { asset } from '../utils/links.js'
import { useContent } from '../content/ContentProvider.jsx'

const Paragraphs = ({ text }) => (text || '').split(/\n{2,}/).filter((p) => p.trim()).map((p, i) => <p key={i}>{p}</p>)

/** The founder's introduction. Every word and the photograph are edited in the dashboard. */
export default function FounderPage() {
  const { pages, status } = useContent()
  const f = pages?.founder
  if (!f) return status === 'loading' ? <div className="container page-status" role="status">Loading</div> : <NotFoundPage />
  // The shape chosen in the photo editor. A photo without one keeps the upright frame.
  const shape = f.photoCrop?.image === f.photoId ? f.photoCrop.format : 'portrait'
  return (
    <>
      <section className={`founder-hero ${f.photo ? '' : 'founder-hero--plain'}`}>
        <div className="container founder-hero__row">
          <div className="founder-hero__copy">
            <h1>{f.title}</h1>
            {f.role && <p className="founder-hero__role">{f.role}</p>}
            {f.headline && <p className="founder-hero__line">{f.headline}</p>}
          </div>
          <div className="founder-hero__media">
            {f.photo
              ? <div className={`founder-photo founder-photo--${shape}`}><img {...pic(f.photo, '(max-width: 900px) 66vw, 520px')} fetchPriority="high" alt={f.title} /></div>
              : <img className="founder-hero__art" src={asset('/assets/scene/v2-note.webp')} alt="" />}
          </div>
        </div>
      </section>

      {f.intro && <section className="section founder-intro"><Reveal className="container"><div className="founder-intro__text"><Paragraphs text={f.intro} /></div></Reveal></section>}

      {f.story && (
        <section className="section section--tint">
          <Reveal className="container founder-row"><h2>{f.storyTitle || 'The story so far'}</h2><div className="founder-row__text"><Paragraphs text={f.story} /></div></Reveal>
        </section>
      )}

      {(f.vision || f.mission) && (
        <section className="founder-vision">
          <Reveal className="container">
            <h2>{f.visionTitle || 'A vision for music education'}</h2>
            <div className="founder-vision__cols">
              {f.vision && <div className="founder-vision__main"><Paragraphs text={f.vision} /></div>}
              {f.mission && <div className="founder-vision__mission"><h3>The mission</h3><Paragraphs text={f.mission} /></div>}
            </div>
          </Reveal>
        </section>
      )}

      {f.philosophy?.length > 0 && (
        <section className="section">
          <Reveal className="container founder-row"><h2>{f.philosophyTitle || 'What we believe'}</h2><ul className="founder-beliefs">{f.philosophy.map((p, i) => <li key={i}><h3>{p.title}</h3><p>{p.detail}</p></li>)}</ul></Reveal>
        </section>
      )}

      {f.closing && (
        <section className="section section--tint founder-close">
          <Reveal className="container">
            <Paragraphs text={f.closing} />
            <p className="founder-close__sign"><Script>{f.title}</Script></p>
            <div className="btn-row btn-row--center"><Button to="/#explore">Explore Learning</Button><PartnerButton variant="outline" icon={null} /></div>
          </Reveal>
        </section>
      )}
    </>
  )
}
