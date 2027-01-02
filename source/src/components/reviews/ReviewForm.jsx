import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { BadgeCheck, CircleCheck, ImagePlus, Star, UserCheck, Video, X } from 'lucide-react'
import Button from '../Button.jsx'
import { newKey, ShopError } from '../../utils/shop.js'
import { limits, monthName, monthWords, pastMonths, sendReview } from '../../utils/reviews.js'
import { shrinkPhoto, shrinkVideo } from '../../utils/reviewMedia.js'

const words = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent']
const size = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

/** A short form. Photos and the video are made smaller here, on the customer's own device, before anything is sent. */
export default function ReviewForm({ item, askMonth, onClose }) {
  const ref = useRef(null)
  const id = useRef(newKey())
  const jobs = useRef(new Map())
  const [rating, setRating] = useState(0)
  const [media, setMedia] = useState([]) // { key, kind, name, before, url, file, progress, cut }
  const [step, setStep] = useState('form') // form | sending | done
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')
  const [full, setFull] = useState(false)

  useEffect(() => {
    ref.current.showModal()
    const running = jobs.current
    return () => running.forEach((job) => { job.stop.abort(); URL.revokeObjectURL(job.url) })
  }, [])

  const patch = (key, change) => setMedia((list) => list.map((m) => (m.key === key ? { ...m, ...change } : m)))
  const remove = (key) => {
    const job = jobs.current.get(key)
    job?.stop.abort()
    if (job) URL.revokeObjectURL(job.url)
    jobs.current.delete(key)
    setMedia((list) => list.filter((m) => m.key !== key))
  }
  const add = async (files, kind) => {
    setError('')
    const room = (kind === 'image' ? limits.photos : limits.videos) - media.filter((m) => m.kind === kind).length
    const chosen = [...files].slice(0, room)
    if (files.length > room) setError(kind === 'image' ? `You can add up to ${limits.photos} photos.` : 'You can add one video.')
    for (const file of chosen) {
      const key = newKey()
      const stop = new AbortController()
      const url = URL.createObjectURL(file)
      jobs.current.set(key, { stop, url })
      setMedia((list) => [...list, { key, kind, name: file.name, before: file.size, url, progress: 0 }])
      try {
        if (kind === 'image') patch(key, { file: await shrinkPhoto(file) })
        else {
          const made = await shrinkVideo(file, (p) => patch(key, { progress: p }), stop.signal)
          patch(key, { file: made.file, cut: made.cut })
        }
      } catch (e) {
        if (stop.signal.aborted) continue
        remove(key)
        setError(e instanceof ShopError ? e.message : `${file.name} could not be prepared. Try another one.`)
      }
    }
  }
  const months = pastMonths()
  const years = [...new Set(months.map((m) => m.slice(0, 4)))].map((y) => [y, months.filter((m) => m.startsWith(y))]).sort(([a], [b]) => b - a)
  const preparing = media.some((m) => !m.file)

  const submit = async (e) => {
    e.preventDefault()
    const form = Object.fromEntries(new FormData(e.currentTarget))
    if (!rating) return setError('Choose a star rating.')
    if (form.body.trim().length < 10) return setError('Write a few words about your experience.')
    setError('')
    setProgress(0)
    setStep('sending')
    try {
      const result = await sendReview({ id: id.current, product: item.id, rating, month: form.month, name: form.name.trim(), place: form.place.trim(), email: form.email.trim(), body: form.body.trim(), website: form.website }, media.map((m) => m.file), setProgress)
      setFull(Boolean(result.full && media.length))
      setStep('done')
    } catch (err) { setError(err.message); setStep('form') }
  }
  const sending = step === 'sending'
  const close = () => ref.current.close()
  const pick = (kind, Icon, label, multiple) => (
    <label className="review-pick">
      <Icon size={20} aria-hidden="true" /><span>{label}</span>
      <input type="file" className="visually-hidden" accept={kind === 'image' ? 'image/*' : 'video/*'} multiple={multiple} onChange={(e) => { add([...e.target.files], kind); e.target.value = '' }} />
    </label>
  )

  return (
    <dialog ref={ref} className="dialog" aria-labelledby="review-title" onClose={onClose} onCancel={(e) => sending && e.preventDefault()}>
      <div className="dialog__inner checkout review-form">
        {!sending && <button type="button" className="dialog__close" onClick={close} aria-label="Close"><X size={20} /></button>}
        {step === 'done' ? (
          <div role="status">
            <CircleCheck className="checkout__icon" size={44} strokeWidth={1.5} aria-hidden="true" />
            <h2 id="review-title">Thank you for your review</h2>
            <p>We verify each review before it is posted here, usually within a day or two.{full && ' Your words are saved, but we could not take the photos or video just now.'}</p>
            <Button onClick={close}>Done</Button>
          </div>
        ) : (
          <form onSubmit={submit}>
            <h2 id="review-title">Write a review</h2>
            <p className="review-form__item">{item.title}</p>
            <fieldset disabled={sending}>
              <div className="rate" role="radiogroup" aria-label="Your rating">
                <span className="rate__stars">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <label key={n} className={n <= rating ? 'is-on' : ''}>
                      <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="visually-hidden" aria-label={`${n} ${n === 1 ? 'star' : 'stars'}, ${words[n]}`} />
                      <Star size={34} strokeWidth={1.5} fill={n <= rating ? 'currentColor' : 'none'} aria-hidden="true" />
                    </label>
                  ))}
                </span>
                <span className="rate__word">{words[rating] || 'Tap to rate'}</span>
              </div>
              <label><span>Your review</span><textarea name="body" rows={4} required minLength={10} maxLength={1500} placeholder="What did you learn? What could be better?" /></label>
              {askMonth && <label><span>{monthWords(item.type).ask}</span><select name="month" required defaultValue=""><option value="" disabled>Choose the month</option>{years.map(([y, list]) => <optgroup key={y} label={y}>{list.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}</optgroup>)}</select><small>Shown with your review.</small></label>}

              <div className="review-media">
                <div className="review-media__add">
                  {media.filter((m) => m.kind === 'image').length < limits.photos && pick('image', ImagePlus, 'Add photos', true)}
                  {!media.some((m) => m.kind === 'video') && pick('video', Video, 'Add a video', false)}
                </div>
                <p className="review-media__help">Optional. Up to {limits.photos} photos and one video of {limits.seconds} seconds. We make them smaller on your device first, to save your data.</p>
                {media.length > 0 && (
                  <ul className="review-media__list">
                    {media.map((m) => (
                      <li key={m.key}>
                        {m.kind === 'image' ? <img src={m.url} alt="" /> : <video src={m.url} muted playsInline preload="metadata" />}
                        <span>
                          <strong>{m.kind === 'image' ? 'Photo' : 'Video'}</strong>
                          <small role="status">{m.file ? <>{size(m.before)} made into {size(m.file.size)}{m.cut && <>. The first {limits.seconds} seconds are used</>}</> : m.kind === 'video' ? `Making it smaller, ${Math.round(m.progress * 100)}%` : 'Making it smaller'}</small>
                          {!m.file && m.kind === 'video' && <progress max={1} value={m.progress} aria-label="Making the video smaller" />}
                        </span>
                        <button type="button" onClick={() => remove(m.key)} aria-label={`Remove this ${m.kind === 'image' ? 'photo' : 'video'}`}><X size={18} /></button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <p className="review-form__name" id="review-name"><UserCheck size={19} aria-hidden="true" /><span><strong>Fill in your name correctly.</strong> Use the same name as when you {item.type === 'liveClasses' ? 'joined' : 'bought it'}. We use it to verify your purchase.</span></p>
              <div className="review-form__two">
                <label><span>Your name</span><input name="name" autoComplete="name" required minLength={2} maxLength={60} aria-describedby="review-name" /></label>
                <label><span>City (optional)</span><input name="place" autoComplete="address-level2" maxLength={60} /></label>
              </div>
              <label><span>Email (optional)</span><input name="email" type="email" autoComplete="email" maxLength={200} aria-describedby="review-email" /><small id="review-email">Never shown. With the email you bought with, we can verify your purchase faster.</small></label>
              <label className="checkout__trap" aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
              <label className="checkout__consent"><input type="checkbox" required /><span>Tarana Talks may show my review, name, city, photos and video on its website. Everyone shown in them agrees, and a parent agrees for anyone under 18. See the <Link to="/privacy-policy" target="_blank">Privacy Policy</Link>.</span></label>
              {error && <p className="checkout__error" role="alert">{error}</p>}
              {sending && media.length > 0 && <progress className="review-form__progress" max={1} value={progress} aria-label="Sending your review" />}
              <button type="submit" className="btn btn--accent" disabled={preparing}>{sending ? (media.length ? `Sending, ${Math.round(progress * 100)}%` : 'Sending') : preparing ? 'Preparing your files' : 'Send review'}</button>
              <p className="review-note"><BadgeCheck size={18} aria-hidden="true" />We verify each review. It is posted only after we have checked it.</p>
            </fieldset>
          </form>
        )}
      </div>
    </dialog>
  )
}
