import { site } from '../data/site.js'

/** Resolves files in /public, including when the site is hosted in a sub-folder. */
export const asset = (path) =>
  !path || /^(https?:|data:|blob:)/.test(path) ? path : import.meta.env.BASE_URL + path.replace(/^\//, '')

export function whatsappLink(message = site.whatsapp.partnerMessage) {
  const number = site.whatsapp.number.replace(/\D/g, '')
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`
}

export const enquiryMessage = (title) =>
  `Hello Tarana Talks! I'd like to know more about ${title}.`
