import { languageName } from '../data/languages.js'

/** Private delivery settings. These are kept apart from the product, because products can be read by anyone. */
const digital = {
  title: 'Digital Delivery Settings', preview: true, toggle: 'Email this product after payment',
  text: 'Sent by itself once the payment is confirmed. Links are private: they are never shown on the website.',
  fields: [
    { key: 'drive_link', label: 'Google Drive access link', type: 'url', help: 'A file or a folder. In Google Drive choose Share, then "Anyone with the link", then Copy link.' },
    { key: 'button', label: 'Main button text', type: 'text', placeholder: 'ACCESS YOUR PRODUCT' },
    { key: 'extra_links', label: 'Additional links', type: 'rows', item: 'link', help: 'Optional. Each one becomes its own button in the email.', fields: [
      { key: 'label', label: 'Button text', type: 'text', width: 'half', placeholder: 'For example, Download practice sheets' },
      { key: 'url', label: 'Link', type: 'url', width: 'half' }] },
    { key: 'subject', label: 'Email subject', type: 'text', placeholder: 'Your [product name] is ready' },
    { key: 'message', label: 'Email message', type: 'textarea', rows: 3, help: 'Leave empty to use the standard thank-you message.' },
    { key: 'instructions', label: 'Delivery instructions', type: 'textarea', rows: 3, help: 'How to open or use the product. Leave empty for the standard Google Drive steps.' },
  ],
}
const contact = [
  { key: 'whatsapp', label: 'Instructor WhatsApp number', type: 'text', width: 'half', placeholder: '+91 98765 43210' },
  { key: 'teacher_email', label: 'Instructor email', type: 'text', width: 'half' },
  { key: 'contact_note', label: 'Contact instructions', type: 'text', placeholder: 'For example, Message between 10 am and 7 pm' },
]
/** An eBook has a link for each language instead of one. What stays here is the same for both. */
export const languageFields = [
  { key: 'drive_link', label: 'Google Drive delivery link', type: 'url', help: 'Buyers of this language get this link and no other. In Google Drive choose Share, then "Anyone with the link", then Copy link.' },
  { key: 'preview_link', label: 'Preview PDF link (optional)', type: 'url', help: 'A free sample. Everyone can open it from the product page, so never use the delivery link here.' },
  { key: 'instructions', label: 'Delivery instructions (optional)', type: 'textarea', rows: 2, help: 'Only for this language. Leave empty to use the general ones below.' },
]
const ebook = {
  ...digital, title: 'Language & Digital Delivery Settings', toggle: 'Email this eBook after payment', languages: true,
  text: 'Switch on each language you sell and give it its own link. Customers choose on the product page, and after payment they get only the version they chose. Delivery links are private: they are never shown on the website.',
  fields: digital.fields.slice(1).map((f) => ({ ...f, ...{
    button: { placeholder: 'ACCESS YOUR PRODUCT' },
    extra_links: { label: 'Additional links, for every language', help: 'Optional. Sent with both versions, so use it only for files that suit both.' },
    subject: { placeholder: 'Your [eBook name] – [language] Version Is Ready!', help: 'Leave empty for the standard subject. With your own, the language is added after it.' },
    instructions: { label: 'General delivery instructions' },
  }[f.key] })),
}
/** The two languages of an eBook. One saved before languages existed is the English version. */
export const languagesOf = (data) => ({ en: {}, hi: {}, ...(data.languages || (data.drive_link ? { en: { on: true, drive_link: data.drive_link } } : {})) })
const isLink = (v) => /^https:\/\/[^\s"<>]+$/i.test(v || '')
/** What stops this eBook from being on sale, in plain words. */
export function languageProblem(data) {
  const all = Object.entries(languagesOf(data)).filter(([, l]) => l.on)
  if (!all.length) return 'Switch on at least one language before this eBook is published.'
  const [code] = all.find(([, l]) => !isLink(l.drive_link?.trim())) || []
  if (code && languagesOf(data)[code].drive_link?.trim()) return `The ${languageName(code)} delivery link must be a full address that starts with https://`
  return code ? `Add the ${languageName(code)} Google Drive delivery link, or switch ${languageName(code)} off.` : ''
}
export const kinds = {
  ebooks: ebook,
  courses: digital,
  batches: {
    title: 'Enrolment & Confirmation Settings', preview: true, toggle: 'Email a confirmation after payment',
    text: 'After payment the student gets a Student ID and a confirmation email with this batch\'s details.',
    fields: [
      { ...contact[0], help: 'Leave empty to use the number saved on the instructor. With no number, the email has no WhatsApp button.' }, contact[1], contact[2],
      { key: 'end_date', label: 'Last class', type: 'date', width: 'half', help: 'Optional.' },
      { key: 'join_info', label: 'How to join', type: 'textarea', rows: 2, help: 'For example, the platform and meeting link. Only paid students see this.' },
      { key: 'instructions', label: 'Important instructions', type: 'textarea', rows: 3 },
      { key: 'next_steps', label: 'What happens next', type: 'textarea', rows: 2, help: 'Leave empty to use the standard text.' },
      { key: 'subject', label: 'Email subject', type: 'text', placeholder: 'Your enrolment is confirmed: [class name]' },
      { key: 'message', label: 'Email introduction', type: 'textarea', rows: 3, help: 'Leave empty to use the standard welcome.' },
      { key: 'additional', label: 'Additional information', type: 'textarea', rows: 2 },
    ],
  },
  instructors: { title: 'Contact for enrolled students', text: 'Private. Sent only to students who have paid, for every batch this instructor teaches. A batch can have its own number instead.', fields: contact },
}

export const blankFulfilment = (collection) => ({ enabled: ['batches', 'instructors'].includes(collection), data: collection === 'ebooks' ? { languages: { en: { on: true }, hi: { on: false } } } : {}, checks: {} })

/** Trims, drops empty rows, and says what is wrong in plain words. */
export function tidyFulfilment({ enabled, data }, collection) {
  const out = {}
  for (const [k, v] of Object.entries(data)) {
    if (k === 'extra_links') { const rows = (v || []).map((r) => ({ label: (r.label || '').trim(), url: (r.url || '').trim() })).filter((r) => r.label || r.url); if (rows.length) out[k] = rows } else if (typeof v === 'string' && v.trim()) out[k] = v.trim()
  }
  if (collection === 'ebooks') {
    out.languages = Object.fromEntries(Object.entries(languagesOf(data)).map(([code, l]) => [code, { on: Boolean(l.on), ...Object.fromEntries(languageFields.map((f) => [f.key, (l[f.key] || '').trim()]).filter(([, v]) => v)) }]))
    const list = Object.entries(out.languages)
    for (const [code, l] of list) {
      if ([l.drive_link, l.preview_link].some((u) => u && !isLink(u))) throw new Error(`The ${languageName(code)} links must be full addresses that start with https://`)
    }
    // Two versions with one file would send somebody the wrong language.
    if (out.languages.en.on && out.languages.hi.on && out.languages.en.drive_link && out.languages.en.drive_link === out.languages.hi.drive_link) throw new Error('English and Hindi have the same delivery link. Give each its own file.')
    // The first one on sale is kept under the old name too, for a dashboard that was open before this update.
    out.drive_link = list.find(([, l]) => l.on && l.drive_link)?.[1].drive_link
    if (!out.drive_link) delete out.drive_link
  }
  const urls = [out.drive_link, ...(out.extra_links || []).map((r) => r.url || 'missing')].filter(Boolean)
  if (urls.some((u) => !/^https:\/\/[^\s"<>]+$/i.test(u))) throw new Error('Delivery links must be full addresses that start with https://')
  if (out.extra_links && !out.drive_link && collection !== 'ebooks') throw new Error('Add the main Google Drive link before additional links.')
  if (out.teacher_email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(out.teacher_email)) throw new Error('The instructor email is not complete.')
  return { enabled, data: out }
}
