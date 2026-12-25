import { useEffect, useRef, useState } from 'react'
import { Play } from 'lucide-react'
import { youtubePlayer } from '../utils/youtube.js'

const openEvent = 'tt-play-video'
/** Starts the video from another button on the page, and brings it into view. */
export const playVideo = () => window.dispatchEvent(new Event(openEvent))

/**
 * An unlisted YouTube video behind your own cover. Nothing is loaded from YouTube until
 * someone presses play, so the page opens fast and visitors are not tracked before that.
 */
export default function VideoPlayer({ id, title, label, note, children }) {
  const [playing, setPlaying] = useState(false)
  const box = useRef(null)
  useEffect(() => {
    const start = () => {
      setPlaying(true)
      const { top, bottom } = box.current.getBoundingClientRect()
      if (top < 80 || bottom > window.innerHeight) box.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
    window.addEventListener(openEvent, start)
    return () => window.removeEventListener(openEvent, start)
  }, [])
  useEffect(() => setPlaying(false), [id])
  return (
    <div className="video" ref={box}>
      {playing ? (
        <iframe src={youtubePlayer(id)} title={title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
      ) : (
        <button type="button" className="video__cover" onClick={() => setPlaying(true)}>
          {children}
          <span className="video__play" aria-hidden="true"><Play size={30} fill="currentColor" strokeWidth={0} /></span>
          <span className="video__label"><strong>{label}</strong>{note && <small>{note}</small>}</span>
        </button>
      )}
    </div>
  )
}
