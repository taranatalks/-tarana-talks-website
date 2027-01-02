import { late } from '../../utils/late.jsx'
import { Suspense, useEffect, useRef, useState } from 'react'
import { BadgeCheck, ChevronLeft, ChevronRight, ExternalLink, Play, X } from 'lucide-react'
import Button from '../Button.jsx'
import Stars from '../Stars.jsx'
import { drivePhoto, driveVideo, monthName, monthWords } from '../../utils/reviews.js'
import { plural } from '../../utils/format.js'

const ReviewForm = late(() => import('./ReviewForm.jsx'))
const STEP = 6
const day = (at) => new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date(at))

function Thumb({ m, name, onOpen }) {
  const [broken, setBroken] = useState(false)
  return (
    <button type="button" className="review-thumb" onClick={onOpen} aria-label={`Open the ${m.kind === 'video' ? 'video' : 'photo'} from ${name}`}>
      {!broken && <img src={drivePhoto(m.drive, 400)} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />}
      {m.kind === 'video' && <span aria-hidden="true"><Play size={18} fill="currentColor" strokeWidth={0} /></span>}
    </button>
  )
}

/** One photo or video at a time, with the arrow keys or the buttons. */
function Viewer({ all, start, onClose }) {
  const ref = useRef(null)
  const [at, setAt] = useState(start)
  const m = all[at]
  const go = (n) => setAt((i) => (i + n + all.length) % all.length)
  useEffect(() => { ref.current.showModal() }, [])
  return (
    <dialog ref={ref} className="review-viewer" aria-label={`From ${m.name}`} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}
      onKeyDown={(e) => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1) }}>
      <div className="review-viewer__stage">
        {m.kind === 'video' ? <iframe key={m.drive} src={driveVideo(m.drive)} title={`Video from ${m.name}`} allow="autoplay; fullscreen" allowFullScreen /> : <img key={m.drive} src={drivePhoto(m.drive, 1400)} alt={`Sent by ${m.name}`} referrerPolicy="no-referrer" />}
      </div>
      <footer>
        <p>{m.name}{all.length > 1 && <small>{at + 1} of {all.length}</small>}</p>
        {m.kind === 'video' && <a href={`https://drive.google.com/file/d/${m.drive}/view`} target="_blank" rel="noopener noreferrer"><ExternalLink size={18} aria-hidden="true" />Open in Drive</a>}
        {all.length > 1 && <><button type="button" onClick={() => go(-1)} aria-label="Previous"><ChevronLeft size={22} /></button><button type="button" onClick={() => go(1)} aria-label="Next"><ChevronRight size={22} /></button></>}
        <button type="button" onClick={() => ref.current.close()} aria-label="Close"><X size={22} /></button>
      </footer>
    </dialog>
  )
}

function Review({ r, type, open }) {
  const [long, setLong] = useState(r.body.length > 420)
  return (
    <li className="review">
      <Stars value={r.rating} />
      <p className="review__body">{long ? `${r.body.slice(0, 340).trimEnd()}…` : r.body}</p>
      {long && <button type="button" className="text-link review__more" onClick={() => setLong(false)}>Read more</button>}
      {r.media.length > 0 && <div className="review__media">{r.media.map((m) => <Thumb key={m.drive} m={m} name={r.name} onOpen={() => open(m.drive)} />)}</div>}
      <p className="review__who"><strong>{r.name}</strong><span>{[r.place, r.bought ? `${monthWords(type).show} ${monthName(r.bought)}` : day(r.at)].filter(Boolean).join(', ')}</span>{r.verified && <em><BadgeCheck size={16} aria-hidden="true" />Verified buyer</em>}</p>
      {r.reply && <p className="review__reply"><strong>Reply from Tarana Talks</strong>{r.reply}</p>}
    </li>
  )
}

/** Approved reviews for one product, and the button to add one. `data` comes from useReviews. */
export default function Reviews({ item, data }) {
  const [writing, setWriting] = useState(false)
  const [shown, setShown] = useState(STEP)
  const [viewing, setViewing] = useState(null)
  if (!data) return null
  const all = data.items.flatMap((r) => r.media.map((m) => ({ ...m, name: r.name })))
  const write = <Button variant={data.count ? 'outline' : 'primary'} aria-haspopup="dialog" onClick={() => setWriting(true)}>Write a review</Button>
  return (
    <section className="section reviews" id="reviews" aria-labelledby="reviews-title">
      <div className="container">
        {data.count > 0 ? (
          <div className="reviews__grid">
            <div className="reviews__side">
              <h2 id="reviews-title">Student reviews</h2>
              <p className="reviews__score"><strong>{Number(data.average).toFixed(1)}</strong><span><Stars value={Number(data.average)} size={22} />{plural(data.count, 'review')}</span></p>
              {data.count > 4 && <ol className="reviews__bars">{data.stars.map((n, i) => <li key={i}><span>{plural(5 - i, 'star')}</span><i><b style={{ width: `${(n / data.count) * 100}%` }} /></i><span>{n}</span></li>)}</ol>}
              {write}
            </div>
            <div>
              <ul className="reviews__list">{data.items.slice(0, shown).map((r) => <Review key={r.id} r={r} type={item.type} open={(drive) => setViewing(all.findIndex((m) => m.drive === drive))} />)}</ul>
              {data.items.length > shown && <Button variant="outline" className="reviews__next" onClick={() => setShown(shown + STEP)}>Show more reviews</Button>}
            </div>
          </div>
        ) : (
          <div className="reviews__empty">
            <div><h2 id="reviews-title">Student reviews</h2><p>There are no reviews yet. If you have learned with this, tell others how it went. You can add photos or a short video of your playing.</p></div>
            {write}
          </div>
        )}
        <p className="review-note"><BadgeCheck size={18} aria-hidden="true" />We verify each review. It is posted only after we have checked it.</p>
      </div>
      {viewing !== null && <Viewer all={all} start={viewing} onClose={() => setViewing(null)} />}
      {writing && <Suspense fallback={null}><ReviewForm item={item} askMonth={data.ask_month !== false} onClose={() => setWriting(false)} /></Suspense>}
    </section>
  )
}
