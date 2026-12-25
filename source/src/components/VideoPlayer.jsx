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
  // The words sit below the picture, because many covers have words of their own.
  const words = <span className="video__label"><strong>{label}</strong>{note && <small>{note}</small>}</span>
  return (
    <div className="video" ref={box}>
      {playing ? (
        <><span className="video__screen"><iframe src={youtubePlayer(id)} title={title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /></span>{words}</>
      ) : (
        <button type="button" className="video__cover" onClick={() => setPlaying(true)}>
          <span className="video__screen">{children}<span className="video__play" aria-hidden="true"><Play size={30} fill="currentColor" strokeWidth={0} /></span></span>
          {words}
        </button>
      )}
    </div>
  )
}
