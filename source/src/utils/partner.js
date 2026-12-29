/** Saving a partner enquiry, and the WhatsApp message made from it. */
import { supabaseUrl, supabaseKey } from '../content/repositories/config.js'
import { countries } from '../data/partner.js'

const openEvent = 'tt-partner'
export const loadPartnerForm = () => import('../components/PartnerForm.jsx')
export const openPartnerForm = () => window.dispatchEvent(new Event(openEvent))
export const onPartnerForm = (fn) => { window.addEventListener(openEvent, fn); return () => window.removeEventListener(openEvent, fn) }

const call = async (name, body, rest) => {
  let res
  try {
    res = await fetch(`${supabaseUrl}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: supabaseKey, 'content-type': 'application/json' }, body: JSON.stringify(body), ...rest })
  } catch { throw new Error('We could not reach the server. Check your connection and try again.') }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(data?.code === 'P0400' ? data.message : 'Your details could not be saved. Try again in a moment.')
  return data
}

/** The number without its country code. People often type the code or a leading 0 as well. */
export function localNumber(country, typed) {
  const { code } = countries().find((c) => c.id === country)
  let digits = String(typed).replace(/\D/g, '')
  if (/^\s*(\+|00)/.test(typed)) digits = digits.replace(/^00/, '')
  if (/^\s*(\+|00)/.test(typed) && digits.startsWith(code)) digits = digits.slice(code.length)
  else if (country === 'IN' && digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2)
  return country === 'IT' ? digits : digits.replace(/^0+/, '')
}
export function phoneProblem(country, typed) {
  if (!typed.trim()) return 'Enter your WhatsApp number.'
  if (/[^\d\s()+.-]/.test(typed)) return 'Use numbers only.'
  const n = localNumber(country, typed)
  if (country === 'IN') return /^[6-9]\d{9}$/.test(n) ? '' : 'Enter a 10-digit mobile number.'
  return n.length >= 5 && n.length + countries().find((c) => c.id === country).code.length <= 15 ? '' : 'Check this number. It looks too short or too long.'
}
export const fullNumber = (country, typed) => `+${countries().find((c) => c.id === country).code}${localNumber(country, typed)}`

/** +919876543210 becomes +91 9876543210. */
export function showPhone(phone) {
  const code = countries().map((c) => c.code).filter((c) => phone.startsWith(`+${c}`)).sort((a, b) => b.length - a.length)[0]
  return code ? `+${code} ${phone.slice(code.length + 1)}` : phone
}

const withOther = (list, other) => list.map((v) => (v === 'Other' && other ? `Other (${other})` : v)).join(', ')
export const offerText = (r) => withOther([r.offer], r.offer_other)
export const instrumentText = (r) => withOther(r.instruments || [], r.instrument_other)

export const savePartner = (record) => call('partner_submit', { p: record })
export const noteWhatsApp = (id) => { call('partner_whatsapp', { p_id: id }, { keepalive: true }).catch(() => {}) }

export const partnerMessage = (r) => [
  'Hello Tarana Talks Team!', '', 'I am interested in becoming a partner.', '', 'Here are my details:', '',
  `Name: ${r.name}`, `Email: ${r.email}`, `WhatsApp: ${showPhone(r.phone)}`, '',
  `What I want to offer: ${offerText(r)}`, '',
  `Do I play an instrument? ${r.plays ? 'Yes' : 'No'}`,
  ...(r.plays ? ['', `Instruments: ${instrumentText(r)}`, '', `Musical Experience: ${r.experience}`] : []), '',
  `Enquiry number: ${r.code}`, '',
  'I would like to discuss the partnership opportunities and next steps.', '', 'Thank you!',
].join('\n')
