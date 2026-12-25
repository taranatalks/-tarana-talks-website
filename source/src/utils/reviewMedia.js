/**
 * Makes photos and videos small before they leave the customer's phone.
 * Photos: at most 1400 px, about 100 to 300 KB. Making a new picture also drops the hidden
 * details a phone adds, such as where it was taken.
 * Videos: at most 960 px and 30 frames a second, about 9 MB a minute. The sound is kept as recorded when
 * possible, because these are music reviews.
 */
import { ShopError } from './shop.js'
import { limits } from './reviews.js'

const PHOTO = 1400
const PHOTO_BYTES = 320 * 1024
const VIDEO = 960
const VIDEO_RATE = 1_100_000 // for the largest size. Smaller videos need less
const MAX_UPLOAD = 30 * 1024 * 1024
const MAX_PICK = 1024 * 1024 * 1024

const toBlob = (canvas, type, quality) => new Promise((done) => canvas.toBlob(done, type, quality))

export async function shrinkPhoto(file) {
  const source = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = source
    try { await img.decode() } catch { throw new ShopError(`${file.name} could not be opened. Choose a JPG, PNG or WebP photo.`) }
    let longest = PHOTO
    let best = null
    for (const quality of [0.8, 0.7, 0.6, 0.6]) {
      const scale = Math.min(1, longest / Math.max(img.naturalWidth, img.naturalHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
      const ctx = canvas.getContext('2d')
      ctx.imageSmoothingQuality = 'high'
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      best = await toBlob(canvas, 'image/webp', quality)
      if (best?.type !== 'image/webp') best = await toBlob(canvas, 'image/jpeg', quality) // Safari
      if (!best) throw new ShopError(`${file.name} could not be prepared. Try another photo.`)
      if (best.size <= PHOTO_BYTES) break
      if (quality === 0.6) longest = 1000
    }
    return best
  } finally { URL.revokeObjectURL(source) }
}

/** `onProgress` gets 0 to 1. `signal` stops the work when the customer removes the video. */
export async function shrinkVideo(file, onProgress, signal) {
  if (file.size > MAX_PICK) throw new ShopError('This video is larger than 1 GB. Choose a shorter one.')
  const { Input, Output, Conversion, BlobSource, BufferTarget, Mp4OutputFormat, MP4, QTFF, WEBM, MATROSKA } = await import('mediabunny')
  const input = new Input({ source: new BlobSource(file), formats: [MP4, QTFF, WEBM, MATROSKA] })
  try {
    const track = await input.getPrimaryVideoTrack().catch(() => null)
    if (!track) throw new ShopError('This video could not be opened. Choose an MP4 or MOV video.')
    const length = await track.computeDuration()
    const cut = length > limits.seconds + 0.5
    const made = await convert().catch((error) => { if (signal?.aborted) throw error; console.warn(error); return null })
    if (signal?.aborted) throw new DOMException('Stopped', 'AbortError')
    if (made && (cut || made.size < file.size)) return { file: made, cut }
    // This browser cannot make it smaller. A short, small video can still go as it is.
    const type = { 'video/mp4': 'video/mp4', 'video/quicktime': 'video/quicktime', 'video/webm': 'video/webm' }[file.type]
    if (type && !cut && file.size <= MAX_UPLOAD) return { file, cut: false }
    throw new ShopError(`This browser cannot make the video smaller. Choose one under ${MAX_UPLOAD / 1024 / 1024} MB and ${limits.seconds} seconds, or try Chrome.`)

    async function convert() {
      const w = await track.getDisplayWidth()
      const h = await track.getDisplayHeight()
      const scale = Math.min(1, VIDEO / Math.max(w, h))
      const even = (n) => Math.max(2, Math.round((n * scale) / 2) * 2)
      const bitrate = Math.round(Math.min(VIDEO_RATE, Math.max(300_000, even(w) * even(h) * 30 * 0.07)))
      const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() })
      const conversion = await Conversion.init({
        input, output, tracks: 'primary', showWarnings: false, tags: {}, // no location or phone model
        trim: { start: 0, end: Math.min(length, limits.seconds) },
        video: { codec: 'avc', width: even(w), height: even(h), fit: 'fill', frameRate: 30, bitrate, forceTranscode: true, allowRotationMetadata: false },
      })
      // A silent music review is no use, so losing the sound counts as not working.
      if (!conversion.isValid || conversion.discardedTracks.some((d) => d.reason !== 'max_track_count_of_type_reached' && d.reason !== 'discarded_by_user')) throw new Error(`Cannot convert: ${conversion.discardedTracks.map((d) => d.reason).join(', ')}`)
      conversion.onProgress = onProgress
      const stop = () => conversion.cancel().catch(() => {})
      signal?.addEventListener('abort', stop)
      try { await conversion.execute() } finally { signal?.removeEventListener('abort', stop) }
      const blob = new Blob([output.target.buffer], { type: 'video/mp4' })
      if (blob.size > MAX_UPLOAD) throw new Error('Still too large')
      return blob
    }
  } finally { input.dispose?.() }
}
