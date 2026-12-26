import { site } from '../data/site.js'

/** Resolves files in /public, including when the site is hosted in a sub-folder. */
export const asset = (path) =>
  !path || /^(https?:|data:|blob:)/.test(path) ? path : import.meta.env.BASE_URL + path.replace(/^\//, '')

/** A chat with any number, typed however the dashboard has it. Ten digits without a + means India. */
export function whatsappTo(number, message) {
  const digits = String(number).replace(/\D/g, '').replace(/^0+/, '')
  return `https://wa.me/${digits.length === 10 && !String(number).trim().startsWith('+') ? `91${digits}` : digits}?text=${encodeURIComponent(message)}`
}

export function whatsappLink(message = site.whatsapp.partnerMessage) {
  const number = site.whatsapp.number.replace(/\D/g, '')
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`
}

export const enquiryMessage = (title) =>
  `Hello Tarana Talks! I'd like to know more about ${title}.`
