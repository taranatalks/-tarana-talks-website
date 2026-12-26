/**
 * Prepares a certificate in the browser: checks that it is a real PDF, and makes a picture of
 * each page so visitors can read it on any phone. The PDF itself is kept exactly as uploaded.
 * The PDF reader is downloaded only here, never by visitors.
 */
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'

const MAX_MB = 10
const MAX_PAGES = 8

async function open(file, most, what) {
  if (file.size > most * 1024 * 1024) throw new Error(`This PDF is larger than ${most} MB. Choose a smaller one.`)
  const start = new TextDecoder('latin1').decode(await file.slice(0, 1024).arrayBuffer())
  if (!start.includes('%PDF-')) throw new Error(`This is not a PDF file. Choose the ${what} in PDF format.`)
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.min.mjs')
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  try { return await pdfjs.getDocument({ data: await file.arrayBuffer(), useSystemFonts: true }).promise } catch (error) {
    throw new Error(error?.name === 'PasswordException' ? 'This PDF is locked with a password. Upload one that opens without it.' : 'This PDF could not be opened. Download it again, then try once more.')
  }
}
async function pictures(doc, count, side, quality, label) {
  const pages = []
  for (let n = 1; n <= count; n++) {
    const page = await doc.getPage(n)
    const size = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: side / Math.max(size.width, size.height) })
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(viewport.width)
    canvas.height = Math.round(viewport.height)
    await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport, background: '#ffffff' }).promise
    // A browser that cannot make WebP gives a PNG, which would be too large.
    let blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality))
    if (blob.type !== 'image/webp') blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    pages.push({ pending: true, optimised: blob, original: blob, width: canvas.width, height: canvas.height, name: `${label}-${n}`, previewUrl: URL.createObjectURL(blob) })
  }
  return pages
}
const nameOf = (file, fallback) => file.name.replace(/[^\p{L}\p{N}. _-]+/gu, '').slice(0, 120) || fallback

export async function preparePdf(file) {
  const doc = await open(file, MAX_MB, 'certificate')
  if (doc.numPages > MAX_PAGES) throw new Error(`This PDF has ${doc.numPages} pages. A certificate can have up to ${MAX_PAGES}.`)
  const pages = await pictures(doc, doc.numPages, 1800, 0.9, 'certificate-page')
  await doc.loadingTask?.destroy?.()
  return { pending: true, file, name: nameOf(file, 'certificate.pdf'), size: file.size, fileUrl: URL.createObjectURL(file), pages }
}
/** The first pages of a sample. The file is only read here. It is not part of what gets uploaded. */
export async function prepareSample(file, count) {
  const doc = await open(file, 100, 'sample')
  const total = doc.numPages
  const pages = await pictures(doc, Math.min(count, total), 1600, 0.86, 'preview-page')
  await doc.loadingTask?.destroy?.()
  return { pending: true, file, name: nameOf(file, 'sample.pdf'), total, pages }
}
