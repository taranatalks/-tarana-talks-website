import { client, explain, session } from '../../content/repositories/supabaseRepository.js'
import { supabaseUrl } from '../../content/repositories/config.js'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import regular from './Inter-Regular.ttf?url'
import medium from './Inter-Medium.ttf?url'
import bold from './Inter-Bold.ttf?url'
import logo from './logo.png?url&no-inline'
import mark from './mark.png?url&no-inline'

const check = ({ data, error }) => {
  if (error) throw Object.assign(new Error(explain(error)), { duplicate: /^DUPLICATE (\S+)/.exec(error.message || '')?.[1] })
  return data
}
const rpc = async (name, args) => check(await client.rpc(name, args))
const store = () => client.storage.from('certificates')
const name = (c, version = c.version || 1) => `${c.id}${version > 1 ? `-${version}` : ''}.pdf`

let files
/** The fonts and pictures of the certificate, fetched once. */
const parts = () => (files ||= Promise.all(Object.entries({ regular, medium, bold, logo, mark }).map(async ([k, url]) => {
  const res = await fetch(url)
  if (!res.ok) throw new Error('The certificate design could not be loaded. Check your connection and try again.')
  return [k, new Uint8Array(await res.arrayBuffer())]
})).then(Object.fromEntries).catch((e) => { files = null; throw e.name === 'TypeError' ? new Error('The certificate design could not be loaded. Check your connection and try again.') : e }))

export const api = {
  list: () => rpc('cert_list'),
  get: (id) => rpc('cert_get', { p_id: id }),
  save: (p) => rpc('cert_save', { p }),
  discard: (id) => rpc('cert_discard', { p_id: id }),
  status: (id, status, why = null) => rpc('cert_status', { p_id: id, p_status: status, p_why: why }),
  settings: (p = null) => rpc('cert_settings', { p }),

  /** The PDF of a certificate: drawn now for a draft, and the stored file for an issued one. */
  async pdf(c) {
    if (c.status !== 'Draft') {
      const { data, error } = await store().download(name(c))
      if (error || !data?.size) throw new Error('The stored PDF could not be loaded. Check your connection and try again.')
      return data
    }
    return api.draw(c)
  },
  /** Draws it in the current design. `signer` is given while the signature is being set up. */
  async draw(c, signer) {
    const [{ drawCertificate }, now, design] = await Promise.all([import('./draw.js'), signer || api.settings(), parts()])
    return new Blob([await drawCertificate(c, design, now)], { type: 'application/pdf' })
  },
  /** Gives an issued certificate the current design and signature. Same ID. Its earlier PDF is kept. */
  async redraw(c) {
    const { error } = await store().upload(name(c, c.version + 1), await api.draw(c), { contentType: 'application/pdf', upsert: true })
    if (error) throw new Error('The new PDF could not be stored, so nothing was changed. Check your connection and try again.')
    return rpc('cert_redraw', { p_id: c.id, p_version: c.version })
  },
  /** Stores the PDF that was just looked at, then locks the details. */
  async issue(c, blob) {
    if (c.status !== 'Draft') return c
    const { error } = await store().upload(name(c), blob, { contentType: 'application/pdf', upsert: true })
    if (error) throw new Error('The PDF could not be stored, so nothing was sent. Check your connection and try again.')
    return rpc('cert_issue', { p_id: c.id, p_version: c.updated_at })
  },
  /** Asks the server to send it, and waits for what the mail server says. */
  async send(c, email) {
    let res
    try {
      res = await fetch(`${supabaseUrl}/functions/v1/certificates`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${await session.token()}` }, body: JSON.stringify({ id: c.id, email: email || null }) })
    } catch { throw new Error('The server could not be reached. Check your connection, then look at the email status before you try again.') }
    const answer = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(answer.error || 'The email could not be sent. Try again in a moment.')
    return answer
  },
}

/** Draws the first page of a PDF on a canvas, so it can be read on any phone. */
export async function showPdf(blob, canvas, width) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.min.mjs')
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  const doc = await pdfjs.getDocument({ data: await blob.arrayBuffer() }).promise
  const page = await doc.getPage(1)
  const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width })
  canvas.width = Math.round(viewport.width)
  canvas.height = Math.round(viewport.height)
  await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport, background: '#ffffff' }).promise
  await doc.loadingTask?.destroy?.()
}
export function savePdf(blob, c) {
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement('a'), { href: url, download: `Tarana Talks Certificate ${c.code}.pdf` })
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
