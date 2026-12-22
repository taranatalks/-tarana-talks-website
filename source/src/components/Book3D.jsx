import CoverImage from './CoverImage.jsx'

/** A 3D book made from any flat cover image, so new eBooks need no extra mockup work. */
export default function Book3D({ book, size = 'md', eager, tilt = 'left' }) {
  // "Flat image" in the dashboard shows the uploaded cover exactly as it is.
  if (book.coverStyle === 'flat') {
    return (
      <div className={`flat-cover flat-cover--${size}`}>
        <CoverImage item={book} alt={`Cover of ${book.title}`} ratio="3 / 4" eager={eager} />
      </div>
    )
  }
  return (
    <div className={`book book--${size} book--${tilt}`} style={{ '--spine': book.spineColor || '#33264a' }}>
      <div className="book__body">
        <CoverImage className="book__cover" item={book} alt={`Cover of ${book.title}`} ratio="3 / 4" eager={eager} />
        <span className="book__spine" aria-hidden="true" />
        <span className="book__pages" aria-hidden="true" />
        <span className="book__back" aria-hidden="true" />
      </div>
      <span className="book__shadow" aria-hidden="true" />
    </div>
  )
}
