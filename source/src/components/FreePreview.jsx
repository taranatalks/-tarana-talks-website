import { pic } from '../utils/images.js'
import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, ChevronLeft, ChevronRight, Expand, EyeOff, Play, X } from 'lucide-react'
import Button from './Button.jsx'
import VideoPlayer from './VideoPlayer.jsx'
import CoverImage from './CoverImage.jsx'
import { asset } from '../utils/links.js'
import { plural } from '../utils/format.js'
import { languageName } from '../data/languages.js'

/** One video, or a short list to choose from. `cover` is shown until someone presses play. */
export function VideoPreview({ preview, title, first = 'Watch free', small, cover }) {
  const [now, setNow] = useState({ index: 0, start: false })
  const { lessons, thumb } = preview
  const lesson = lessons[now.index] || lessons[0]
  const several = lessons.length > 1
  return (
    <>
      <VideoPlayer key={lesson.id} id={lesson.id} start={now.start} title={`${lesson.title || first}: ${title}`} label={lesson.title || first} note={small}>
        {thumb ? <img className="video__thumb" src={asset(thumb)} alt="" /> : cover}
      </VideoPlayer>
      {several && (
        <ol className="lesson-pick" aria-label="Free videos">
          {lessons.map((l, i) => <li key={l.id}><button type="button" aria-current={i === now.index ? 'true' : undefined} onClick={() => setNow({ index: i, start: true })}><Play size={14} fill="currentColor" strokeWidth={0} aria-hidden="true" /><span>{l.title || `Free video ${i + 1}`}</span></button></li>)}
        </ol>
      )}
    </>
  )
}

/** A page's picture, with a quiet sign of work while a slow connection fetches it. */
function PageImage(props) {
  const [waiting, setWaiting] = useState(true)
  const done = () => setWaiting(false)
  return <>{waiting && <i className="pageview__wait" aria-hidden="true" />}<img {...props} ref={(el) => { if (el?.complete && el.naturalWidth) done() }} onLoad={done} onError={done} /></>
}
const pageName = (p, i) => p.caption || `Page ${i + 1}`

/** A page at full size, over the website. */
function Reader({ pages, at, onClose }) {
  const ref = useRef(null)
  const [i, setI] = useState(at)
  const go = (n) => { setI(n); ref.current.querySelector('.reader__page').scrollTop = 0 }
  useEffect(() => { ref.current.showModal() }, [])
  return (
    <dialog ref={ref} className="reader" aria-label="Free preview pages" onClose={() => onClose(i)}
      onKeyDown={(e) => { if (e.key === 'ArrowRight' && i < pages.length - 1) go(i + 1); if (e.key === 'ArrowLeft' && i > 0) go(i - 1) }}>
      <header><p><strong>Free preview</strong><span aria-live="polite">{pageName(pages[i], i)}, {i + 1} of {pages.length}</span></p><button type="button" onClick={() => ref.current.close()} aria-label="Close"><X size={22} /></button></header>
      <div className="reader__page" tabIndex={0}><img src={asset(pages[i].image)} alt={pageName(pages[i], i)} /></div>
      {pages.length > 1 && <footer><button type="button" disabled={i === 0} onClick={() => go(i - 1)}><ChevronLeft size={20} aria-hidden="true" />Back</button><button type="button" disabled={i === pages.length - 1} onClick={() => go(i + 1)}>Next<ChevronRight size={20} aria-hidden="true" /></button></footer>}
    </dialog>
  )
}

/** Pages side by side. Swipe, scroll or use the arrows. The last card says that the free part ends here. */
function Pages({ pages, title, noun, buy }) {
  const track = useRef(null)
  const [at, setAt] = useState(0)
  const [ends, setEnds] = useState({ start: true, end: false })
  const [open, setOpen] = useState(null)
  const step = () => { const [a, b] = track.current.children; return b ? b.offsetLeft - a.offsetLeft : a.offsetWidth }
  const look = () => {
    const el = track.current
    if (!el) return // a last scroll or resize notice can arrive as the page closes
    setAt(Math.min(pages.length - 1, Math.round(el.scrollLeft / step())))
    setEnds({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 })
  }
  useEffect(() => { look(); const w = new ResizeObserver(look); w.observe(track.current); return () => w.disconnect() }, [pages.length]) // eslint-disable-line
  const move = (n) => track.current.scrollBy({ left: n * step(), behavior: 'smooth' })
  return (
    <div className="pageview">
      <ul className="pageview__track" ref={track} onScroll={look} tabIndex={0} aria-label="Free preview pages. Scroll sideways.">
        {pages.map((p, i) => (
          <li key={i}>
            <button type="button" className="pageview__page" onClick={() => setOpen(i)} aria-label={`Open ${pageName(p, i)} at full size`}>
              <PageImage {...pic(p.image, '(max-width: 720px) 41vw, 300px')} alt="" loading="lazy" fetchPriority="low" /><span className="pageview__open" aria-hidden="true"><Expand size={16} /></span>
            </button>
            {p.caption && <p>{p.caption}</p>}
          </li>
        ))}
        <li className="pageview__end"><div><strong>The free pages end here</strong><p>The rest is in the full {noun}.</p>{buy}</div></li>
      </ul>
      <div className="pageview__bar">
        <button type="button" onClick={() => move(-1)} disabled={ends.start} aria-label="Previous page"><ChevronLeft size={20} /></button>
        <p aria-live="polite">{ends.end && pages.length > 1 ? 'End of the free pages' : `Free page ${at + 1} of ${pages.length}`}</p>
        <button type="button" onClick={() => move(1)} disabled={ends.end} aria-label="Next page"><ChevronRight size={20} /></button>
      </div>
      {open !== null && <Reader pages={pages} at={open} title={title} onClose={(i) => { setOpen(null); track.current?.scrollTo({ left: i * step() }) }} />}
    </div>
  )
}

function Extract({ text }) {
  const [open, setOpen] = useState(false)
  const long = text.length > 900
  return (
    <div className={`extract ${long && !open ? 'is-short' : ''}`}>
      <div className="extract__text">{text.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>
      {long && <button type="button" className="text-link" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Show less' : 'Keep reading'}</button>}
    </div>
  )
}

const heading = { pages: 'Look inside before you buy', video: 'Watch before you buy', text: 'Read a sample before you buy', link: 'Try a sample before you buy' }
const standard = {
  pages: (p, noun) => `${plural(p.pages.length, 'page')} from the ${noun}, free to read. Tap a page to see it at full size.`,
  video: (p) => (p.lessons.length > 1 ? 'Choose a video to watch it free. There is no sign-up.' : 'Watch it free. There is no sign-up.'),
  text: (p, noun) => `A short part of the ${noun}, free to read.`,
  link: () => 'It opens in a new tab.',
}
/**
 * Sits directly under the price. The same frame for every kind of product.
 * `language` and `picker` come with an eBook in two languages: only the chosen one's preview is drawn, so only its
 * pictures are downloaded. Without a preview in that language it says so, in a frame of the same height.
 */
export default function FreePreview({ item, preview, noun, buy, language, picker }) {
  const type = preview?.type || 'pages'
  return (
    <section className={`free free--${type}`} id="preview" aria-labelledby="preview-title">
      <div className="container free__row">
        <div className="free__copy">
          <p className="free__tag" aria-live="polite">Free preview{language && `, ${languageName(language)}`}</p>
          <h2 id="preview-title">{heading[type]}</h2>
          <p>{preview ? preview.note || standard[type](preview, noun) : `There is no free preview of the ${languageName(language)} version yet.`}</p>
          {picker}
          {type === 'pages' && preview?.thumb && <img key={preview.thumb} className="free__thumb" src={asset(preview.thumb)} alt="" loading="lazy" />}
        </div>
        <div className="free__stage" key={language}>
          {!preview && <div className="pageview pageview--none"><p><EyeOff size={26} aria-hidden="true" /><strong>Preview currently unavailable</strong></p></div>}
          {preview && type === 'pages' && <Pages pages={preview.pages} title={item.title} noun={noun} buy={buy} />}
          {type === 'video' && <VideoPreview preview={preview} title={item.title} cover={<CoverImage item={item} ratio={16 / 9} alt="" />} />}
          {type === 'text' && <div className={preview.thumb ? 'free__with' : ''}>{preview.thumb && <img src={asset(preview.thumb)} alt="" loading="lazy" />}<Extract text={preview.text} /></div>}
          {type === 'link' && <div className="free__link">{preview.thumb && <img src={asset(preview.thumb)} alt="" loading="lazy" />}<div><Button href={preview.href} icon={ArrowUpRight}>{preview.label || 'Open the free sample'}</Button><p>{new URL(preview.href).hostname.replace(/^www\./, '')}</p></div></div>}
        </div>
      </div>
    </section>
  )
}
