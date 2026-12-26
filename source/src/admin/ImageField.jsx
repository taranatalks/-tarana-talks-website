import { useEffect, useId, useRef, useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { accept, prepareImage, willCrop } from './images.js'
import { useAdmin } from './AdminContext.jsx'
import { asset } from '../utils/links.js'
import Banner from '../components/Banner.jsx'

/**
 * Choose, preview, replace or remove an image. The value is a stored image's id, or a
 * chosen file waiting to be uploaded when the form is saved. `banner` shows it exactly as
 * the course or class page will, with the settings in the form.
 */
export default function ImageField({ label, value, onChange, ratio = '4 / 3', best, fit = 'cover', banner }) {
  const { content } = useAdmin()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  const input = useRef(null)
  const id = useId()
  const image = value?.pending ? value : content.media.find((m) => m.id === value)
  const src = value?.pending ? value.previewUrl : image?.url

  // Free the temporary preview when it is replaced or the form closes.
  useEffect(() => () => { if (value?.pending) setTimeout(() => URL.revokeObjectURL(value.previewUrl), 60000) }, [value])

  const choose = async (file) => {
    if (!file) return
    setError('')
    setBusy(true)
    try { onChange(await prepareImage(file)) } catch (e) { setError(e.message) }
    setBusy(false)
    if (input.current) input.current.value = ''
  }

  return (
    <div className="image-field">
      <span className="field__label" id={`${id}-l`}>{label}</span>
      <div className={`image-field__drop ${over ? 'is-over' : ''} ${banner && src ? 'image-field__drop--banner' : ''}`} style={{ '--ratio': ratio }}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); choose(e.dataTransfer.files[0]) }}>
        {src && banner ? <Banner item={{ ...banner.record, image: src, imageWidth: image.width, imageHeight: image.height }} kind={banner.kind} alt={`${label} preview`} ratio={banner.kind === 'courses' ? 16 / 10 : 4 / 3} />
          : src ? <img src={asset(src)} alt={`${label} preview`} style={{ objectFit: fit }} />
          : <button type="button" onClick={() => input.current.click()}><ImagePlus size={26} aria-hidden="true" /><span>{busy ? 'Preparing image' : 'Choose or drop an image'}</span></button>}
      </div>
      <input ref={input} id={id} type="file" accept={accept} aria-labelledby={`${id}-l`} className="visually-hidden" tabIndex={-1} onChange={(e) => choose(e.target.files[0])} />
      {src && (
        <div className="image-field__actions">
          <button type="button" className="link-btn" onClick={() => input.current.click()} disabled={busy}>{busy ? 'Preparing image' : 'Replace'}</button>
          <button type="button" className="link-btn" onClick={() => onChange(null)}>Remove</button>
        </div>
      )}
      {value?.pending && <p className="field__help">New image, {value.width} x {value.height} px. It is uploaded when you save.</p>}
      {src && !banner && fit === 'cover' && willCrop(image, ratio) && <p className="field__help">The edges are cropped to fit the frame, as shown here.</p>}
      {error && <p className="field__error" role="alert">{error}</p>}
      <p className="field__help">JPG, PNG or WebP, up to 15 MB.{best && ` Best size: ${best}.`}</p>
    </div>
  )
}
