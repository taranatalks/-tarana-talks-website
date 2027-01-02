/**
 * Draws a certificate as a PDF: one A4 page, landscape, with the real logo and Inter inside the file, so it
 * looks the same on every phone, computer and printer. The same details always give the same certificate.
 * `files` holds the fonts and pictures. It also runs outside a browser, for tests.
 */
import { PDFDocument, PDFName, PDFString, rgb, setCharacterSpacing } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import qrcode from 'qrcode-generator'

const W = 841.89, H = 595.28 // A4 landscape, in points
const colour = (hex) => rgb(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255))
const primary = colour('#463561'), accent = colour('#dbad43'), ink = colour('#26222e'), primaryInk = colour('#2a1f3d'), muted = colour('#5f596b'), line = colour('#cdc3de'), lilac = colour('#efecf4'), white = rgb(1, 1, 1)
const LEFT = 76, RIGHT = W - 76
const site = 'taranatalks.com/verify-certificate'
/** What the certificate is, and what it is not. `udyam` is the registration number from Settings > Business Verification. */
export const disclosure = (udyam) => `This is an independent institutional certificate issued by Tarana Talks, a private enterprise registered as an MSME under the Government of India’s Udyam Registration framework${udyam ? ` (${udyam})` : ''}. It recognises the learner’s completion and/or achievement within the stated programme. It is not a government-issued qualification, a university degree or a government accreditation, and Udyam registration is not government approval of this programme.`
export const longDate = (d) => new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`))

/** The site's own shape: three tight corners and one wide curve, from the flag in the logo. */
function flag(x, y, w, h, r, big) {
  const k = 0.4477
  return `M${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h - big}C${x + w} ${y + h - big * k} ${x + w - big * k} ${y + h} ${x + w - big} ${y + h}H${x + r}Q${x} ${y + h} ${x} ${y + h - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`
}

export async function drawCertificate(c, files, signer = {}) {
  const doc = await PDFDocument.create()
  doc.registerFontkit(fontkit)
  const [regular, medium, bold] = await Promise.all([files.regular, files.medium, files.bold].map((f) => doc.embedFont(f)))
  const known = new Set(regular.getCharacterSet())
  const text = (v) => String(v || '').normalize('NFC')
  for (const [what, v] of [['student’s name', c.name], ['course name', c.course], ['instructor’s name', c.instructor], ['name of the person who signs', signer.signatory]]) {
    if ([...text(v)].some((ch) => !known.has(ch.codePointAt(0)))) throw new Error(`Type the ${what} in English letters. The certificate’s font has no other scripts.`)
  }
  const page = doc.addPage([W, H])
  /** y counts from the top of the page to the baseline. */
  const put = (v, x, y, size, font, color, space = 0) => {
    page.pushOperators(setCharacterSpacing(space))
    page.drawText(text(v), { x, y: H - y, size, font, color })
    page.pushOperators(setCharacterSpacing(0))
  }
  const wide = (v, size, font, space = 0) => font.widthOfTextAtSize(text(v), size) + space * [...text(v)].length
  /** The largest size that fits on one line, or two lines at the smallest. */
  const fit = (v, font, most, least, room, tight) => {
    let size = most
    while (size > least && wide(v, size, font, size * tight) > room) size -= 0.5
    if (wide(v, size, font, size * tight) <= room) return { size, lines: [text(v)] }
    const lines = ['']
    text(v).split(' ').forEach((w) => { const next = `${lines.at(-1)} ${w}`.trim(); if (wide(next, size, font, size * tight) <= room || !lines.at(-1)) lines[lines.length - 1] = next; else lines.push(w) })
    while (lines.length > 2 || lines.some((l) => wide(l, size, font, size * tight) > room)) { // a very long single word
      size -= 0.5
      const all = text(v).split(' '); lines.length = 0; lines.push('')
      all.forEach((w) => { const next = `${lines.at(-1)} ${w}`.trim(); if (wide(next, size, font, size * tight) <= room || !lines.at(-1)) lines[lines.length - 1] = next; else lines.push(w) })
      if (size < 8) break
    }
    return { size, lines }
  }

  // Frame, 9 mm from the edge, so home printers do not cut it.
  page.drawSvgPath(flag(26, 26, W - 52, H - 52, 6, 112), { x: 0, y: H, color: lilac, borderColor: primary, borderWidth: 1.6 })
  page.drawSvgPath(flag(38, 38, W - 76, H - 76, 4, 101), { x: 0, y: H, color: white, borderColor: accent, borderWidth: 0.9 })
  const mark = await doc.embedPng(files.mark)
  const mw = 216
  page.drawImage(mark, { x: W - 92 - mw, y: H - 142 - (mw * mark.height) / mark.width, width: mw, height: (mw * mark.height) / mark.width, opacity: 0.045 })

  const logo = await doc.embedPng(files.logo)
  page.drawImage(logo, { x: LEFT, y: H - 64 - (190 * logo.height) / logo.width, width: 190, height: (190 * logo.height) / logo.width })

  // The QR code opens this certificate's own page. Drawn as shapes, so it stays sharp at any size.
  const address = `https://${site}/?id=${c.code}`
  const qr = qrcode(0, 'M')
  qr.addData(address)
  qr.make()
  const cells = qr.getModuleCount(), qs = 66, cell = qs / cells, qx = RIGHT - qs, qy = 58
  let path = ''
  for (let r = 0; r < cells; r++) for (let k = 0; k < cells; k++) if (qr.isDark(r, k)) path += `M${(k * cell).toFixed(3)} ${(r * cell).toFixed(3)}h${(cell + 0.02).toFixed(3)}v${(cell + 0.02).toFixed(3)}h-${(cell + 0.02).toFixed(3)}z`
  page.drawSvgPath(path, { x: qx, y: H - qy, color: primaryInk })
  const beside = (v, y, size, font, color) => put(v, qx - 16 - wide(v, size, font), y, size, font, color)
  beside('Certificate ID', 74, 9.5, regular, muted)
  beside(c.code, 90, 12.5, bold, primary)
  beside('Scan to verify', 108, 9.5, regular, muted)

  const room = RIGHT - LEFT
  put('Certificate of Achievement', LEFT, 168, 30, bold, primary, -0.75)
  put('This certificate is proudly awarded to', LEFT, 197, 12.5, regular, muted)
  const name = fit(c.name, bold, 47, 28, room, -0.032)
  let y = 197 + 12 + name.size * 0.98
  name.lines.forEach((l, i) => put(l, LEFT, y + i * name.size * 1.08, name.size, bold, primary, name.size * -0.032))
  y += (name.lines.length - 1) * name.size * 1.08 + 18
  page.drawRectangle({ x: LEFT, y: H - y, width: 72, height: 2.6, color: accent })
  y += 27
  put('In recognition of successfully completing', LEFT, y, 12.5, regular, muted)
  const course = fit(c.course, bold, 23, 15, 490, -0.02)
  y += 8 + course.size
  course.lines.forEach((l, i) => put(l, LEFT, y + i * course.size * 1.2, course.size, bold, ink, course.size * -0.02))
  y += (course.lines.length - 1) * course.size * 1.2 + 21
  // An assessment is only named when the records say that there was one.
  put(`and fulfilling the learning ${c.assessed === false ? '' : 'and assessment '}requirements prescribed by Tarana Talks.`, LEFT, y, 12.5, regular, muted)

  // The foot: dates, teacher and signature, on one line.
  const foot = 452
  const facts = [['Completed on', longDate(c.completed_on)], ['Issued on', longDate(c.issued_on)], c.instructor && ['Instructor', c.instructor]].filter(Boolean)
  facts.forEach(([k, v], i) => {
    const x = LEFT + i * 146, f = fit(v, medium, 12.5, 9, 132, 0)
    page.drawLine({ start: { x, y: H - foot + 20 }, end: { x: x + 126, y: H - foot + 20 }, thickness: 0.7, color: line })
    put(k, x, foot, 9.5, regular, muted)
    f.lines.forEach((l, n) => put(l, x, foot + 17 + n * 12, f.size, medium, ink))
  })
  const sx = RIGHT - 184, sw = 168
  if (signer.show_signature !== false && signer.signature) {
    const pic = await doc.embedPng(signer.signature)
    // One scale for both directions, so it is never stretched. It rests on the line, as if signed there.
    const s = Math.min(176 / pic.width, 92 / pic.height) * (Number(signer.scale) || 1)
    page.drawImage(pic, { x: sx + (sw - pic.width * s) / 2 + (Number(signer.dx) || 0), y: H - foot + 11 + (Number(signer.dy) || 0), width: pic.width * s, height: pic.height * s })
  }
  page.drawLine({ start: { x: sx, y: H - foot + 20 }, end: { x: sx + sw, y: H - foot + 20 }, thickness: 0.9, color: primary })
  const who = fit(signer.signatory || 'Tarana Talks', bold, 12.5, 9, sw, 0)
  put(who.lines[0], sx, foot + 2, who.size, bold, ink)
  if (signer.role) put(signer.role, sx, foot + 15, 9.5, regular, muted)
  put('Tarana Talks', sx, foot + 27, 9.5, regular, muted)

  // Who issued this, and what it is not. 8 points: small, and still easy to read on paper.
  const size = 8, until = 628
  const lines = ['']
  disclosure(signer.show_udyam !== false && signer.udyam).split(' ').forEach((w) => { const next = `${lines.at(-1)} ${w}`.trim(); if (wide(next, size, regular) <= until) lines[lines.length - 1] = next; else lines.push(w) })
  const first = 546 - (lines.length - 1) * 11
  lines.forEach((l, i) => put(l, LEFT, first + i * 11, size, regular, muted))
  const link = (x, top, w, h) => doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [x, H - top - h, x + w, H - top], Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: PDFString.of(address) } }))
  page.node.set(PDFName.of('Annots'), doc.context.obj([link(qx, qy, qs, qs)]))

  const day = new Date(`${c.issued_on}T00:00:00Z`)
  doc.setTitle(`Certificate of Achievement, ${c.name}`, { showInWindowTitleBar: true })
  doc.setAuthor('Tarana Talks')
  doc.setSubject(`${c.course}. Certificate ${c.code}`)
  doc.setCreator('Tarana Talks')
  doc.setProducer('Tarana Talks')
  doc.setLanguage('en')
  doc.setCreationDate(day)
  doc.setModificationDate(day)
  return doc.save()
}
