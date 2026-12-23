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
export const kinds = {
  ebooks: digital,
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

export const blankFulfilment = (collection) => ({ enabled: ['batches', 'instructors'].includes(collection), data: {}, checks: {} })

/** Trims, drops empty rows, and says what is wrong in plain words. */
export function tidyFulfilment({ enabled, data }) {
  const out = {}
  for (const [k, v] of Object.entries(data)) {
    if (k === 'extra_links') { const rows = (v || []).map((r) => ({ label: (r.label || '').trim(), url: (r.url || '').trim() })).filter((r) => r.label || r.url); if (rows.length) out[k] = rows } else if (typeof v === 'string' && v.trim()) out[k] = v.trim()
  }
  const urls = [out.drive_link, ...(out.extra_links || []).map((r) => r.url || 'missing')].filter(Boolean)
  if (urls.some((u) => !/^https:\/\/[^\s"<>]+$/i.test(u))) throw new Error('Delivery links must be full addresses that start with https://')
  if (out.extra_links && !out.drive_link) throw new Error('Add the main Google Drive link before additional links.')
  if (out.teacher_email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(out.teacher_email)) throw new Error('The instructor email is not complete.')
  return { enabled, data: out }
}
