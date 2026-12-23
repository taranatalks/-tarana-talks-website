/**
 * Prepares a certificate in the browser: checks that it is a real PDF, and makes a picture of
 * each page so visitors can read it on any phone. The PDF itself is kept exactly as uploaded.
 * The PDF reader is downloaded only here, never by visitors.
 */
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'

const MAX_MB = 10
const MAX_PAGES = 8

export async function preparePdf(file) {
  if (file.size > MAX_MB * 1024 * 1024) throw new Error(`This PDF is larger than ${MAX_MB} MB. Choose a smaller one.`)
  const start = new TextDecoder('latin1').decode(await file.slice(0, 1024).arrayBuffer())
  if (!start.includes('%PDF-')) throw new Error('This is not a PDF file. Choose the certificate in PDF format.')
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.min.mjs')
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  let doc
  try { doc = await pdfjs.getDocument({ data: await file.arrayBuffer(), useSystemFonts: true }).promise } catch (error) {
    throw new Error(error?.name === 'PasswordException' ? 'This PDF is locked with a password. Upload one that opens without it.' : 'This PDF could not be opened. Download it again, then try once more.')
  }
  if (doc.numPages > MAX_PAGES) throw new Error(`This PDF has ${doc.numPages} pages. A certificate can have up to ${MAX_PAGES}.`)
  const pages = []
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n)
    const size = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: 1800 / Math.max(size.width, size.height) })
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(viewport.width)
    canvas.height = Math.round(viewport.height)
    await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport, background: '#ffffff' }).promise
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.9))
    pages.push({ pending: true, optimised: blob, original: blob, width: canvas.width, height: canvas.height, name: `certificate-page-${n}`, previewUrl: URL.createObjectURL(blob) })
  }
  await doc.loadingTask?.destroy?.()
  return { pending: true, file, name: file.name.replace(/[^\p{L}\p{N}. _-]+/gu, '').slice(0, 120) || 'certificate.pdf', size: file.size, fileUrl: URL.createObjectURL(file), pages }
}
