/**
 * FREE PREVIEWS
 * One product has one preview, set in the dashboard under "Free preview". Returns null when it is
 * switched off or has nothing to show, so a page never has an empty preview.
 */
import { isWebLink } from './model.js'
import { youtubeId } from '../utils/youtube.js'

export const previewDefault = { ebooks: 'images', courses: 'video', liveClasses: 'video' }
export const previewTypeOf = (record, collection) => record.previewType || previewDefault[collection]

const has = {
  images: (r, image) => { const pages = (r.previewPages || []).map((p) => ({ image: image(p.imageId), caption: p.caption })).filter((p) => p.image); return pages.length && { pages } },
  pdf: (r, image) => { const pages = (r.previewPdf?.pageIds || []).map((id) => ({ image: image(id) })).filter((p) => p.image); return pages.length && { pages, total: r.previewPdf.total } },
  video: (r) => {
    const lessons = [{ title: r.previewVideoTitle, url: r.previewVideoUrl }, ...(r.previewLessons || [])].map((l) => ({ title: l.title?.trim(), id: youtubeId(l.url) })).filter((l) => l.id)
    return lessons.length && { lessons }
  },
  text: (r) => r.previewText?.trim() && { text: r.previewText.trim() },
  link: (r) => isWebLink(r.previewLink) && { href: r.previewLink, label: r.previewLinkLabel?.trim() },
}
/**
 * The free preview of each language an eBook is sold in: { en, hi }. English uses the fields every product has.
 * Hindi has its own, `previewHi`: { on, pdf, thumbId }. A language without a preview is null, and never borrows the other one.
 */
export function previewsOf(record, image) {
  if (!record.languages?.length) return null
  const { on, pdf, thumbId } = record.previewHi || {}
  const hindi = () => previewOf({ previewOn: on, previewType: 'pdf', previewPdf: pdf, previewThumbId: thumbId }, 'ebooks', image)
  return Object.fromEntries(record.languages.map(({ code }) => [code, code === 'hi' ? hindi() : previewOf(record, 'ebooks', image)]))
}
export function previewOf(record, collection, image) {
  if (record.previewOn === false) return null
  const type = previewTypeOf(record, collection)
  const content = has[type]?.(record, image)
  return content ? { type: type === 'pdf' || type === 'images' ? 'pages' : type, note: record.previewNote?.trim() || '', thumb: image(record.previewThumbId), ...content } : null
}
