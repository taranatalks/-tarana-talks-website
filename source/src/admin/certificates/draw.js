/**
 * Draws a certificate as a PDF: one A4 page, landscape, with the real logo and Inter inside the file, so it
 * looks the same on every phone, computer and printer. The same details always give the same certificate.
 * `files` holds the fonts and pictures. It also runs outside a browser, for tests.
 */
import { PDFDocument, PDFName, PDFString, rgb, setCharacterSpacing } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'

const W = 841.89, H = 595.28 // A4 landscape, in points
const colour = (hex) => rgb(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255))
const primary = colour('#463561'), accent = colour('#dbad43'), ink = colour('#26222e'), muted = colour('#5f596b'), line = colour('#cdc3de'), lilac = colour('#efecf4'), white = rgb(1, 1, 1)
const LEFT = 76, RIGHT = W - 76
export const words = { eBook: 'the eBook', 'Online Course': 'the online course', 'Group Live Class': 'the group live class', 'One-on-One Class': 'the one-on-one class', Other: 'the programme' }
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
  const mw = 318
  page.drawImage(mark, { x: W - 76 - mw, y: H - 128 - (mw * mark.height) / mark.width, width: mw, height: (mw * mark.height) / mark.width, opacity: 0.045 })

  const logo = await doc.embedPng(files.logo)
  page.drawImage(logo, { x: LEFT, y: H - 74 - (196 * logo.height) / logo.width, width: 196, height: (196 * logo.height) / logo.width })
  const right = (v, y, size, font, color) => put(v, RIGHT - wide(v, size, font), y, size, font, color)
  right('Certificate ID', 84, 9.5, regular, muted)
  right(c.code, 100, 12, bold, primary)

  put('Certificate of Completion', LEFT, 184, 30, bold, primary, -0.75)
  put('This certificate is presented to', LEFT, 218, 12.5, regular, muted)
  const room = RIGHT - LEFT
  const name = fit(c.name, bold, 50, 30, room, -0.032)
  let y = 218 + 14 + name.size * 0.98
  name.lines.forEach((l, i) => put(l, LEFT, y + i * name.size * 1.08, name.size, bold, primary, name.size * -0.032))
  y += (name.lines.length - 1) * name.size * 1.08 + 22
  page.drawRectangle({ x: LEFT, y: H - y, width: 72, height: 2.6, color: accent })
  y += 32
  put(`who has successfully completed ${words[c.category]}`, LEFT, y, 12.5, regular, muted)
  const course = fit(c.course, bold, 23, 16, room - 40, -0.02)
  y += 9 + course.size
  course.lines.forEach((l, i) => put(l, LEFT, y + i * course.size * 1.2, course.size, bold, ink, course.size * -0.02))
  y += (course.lines.length - 1) * course.size * 1.2 + 24
  put('and has met the certification requirements of Tarana Talks.', LEFT, y, 12.5, regular, muted)

  // The foot: dates, teacher and signature, on one line.
  const foot = 498
  const facts = [['Completed on', longDate(c.completed_on)], ['Issued on', longDate(c.issued_on)], c.instructor && ['Instructor', c.instructor]].filter(Boolean)
  facts.forEach(([k, v], i) => {
    const x = LEFT + i * 146, f = fit(v, medium, 12.5, 9, 132, 0)
    page.drawLine({ start: { x, y: H - foot + 20 }, end: { x: x + 126, y: H - foot + 20 }, thickness: 0.7, color: line })
    put(k, x, foot, 9.5, regular, muted)
    f.lines.forEach((l, n) => put(l, x, foot + 17 + n * 12, f.size, medium, ink))
  })
  const sx = RIGHT - 196
  if (signer.signature) {
    const pic = await doc.embedPng(signer.signature)
    const s = Math.min(170 / pic.width, 58 / pic.height)
    page.drawImage(pic, { x: sx, y: H - foot + 23, width: pic.width * s, height: pic.height * s })
  }
  page.drawLine({ start: { x: sx, y: H - foot + 20 }, end: { x: sx + 170, y: H - foot + 20 }, thickness: 1, color: primary })
  put('Authorised signature', sx, foot, 9.5, regular, muted)
  const who = fit(signer.signatory || 'Tarana Talks', medium, 12.5, 9, 165, 0)
  put(who.lines[0], sx, foot + 17, who.size, medium, ink)
  if (signer.role) put(signer.role, sx, foot + 31, 9.5, regular, muted)

  const site = 'taranatalks.com/verify-certificate'
  const lead = 'Confirm that this certificate is genuine at '
  put(lead, LEFT, 549, 8.5, regular, muted)
  const lx = LEFT + wide(lead, 8.5, regular)
  put(site, lx, 549, 8.5, medium, primary)
  const link = doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [lx, H - 553, lx + wide(site, 8.5, medium), H - 540], Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: PDFString.of(`https://${site}/?id=${c.code}`) } }))
  page.node.set(PDFName.of('Annots'), doc.context.obj([link]))

  const day = new Date(`${c.issued_on}T00:00:00Z`)
  doc.setTitle(`Certificate of Completion, ${c.name}`, { showInWindowTitleBar: true })
  doc.setAuthor('Tarana Talks')
  doc.setSubject(`${c.course}. Certificate ${c.code}`)
  doc.setCreator('Tarana Talks')
  doc.setProducer('Tarana Talks')
  doc.setLanguage('en')
  doc.setCreationDate(day)
  doc.setModificationDate(day)
  return doc.save()
}
