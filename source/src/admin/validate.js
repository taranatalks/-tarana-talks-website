import { numberOk } from '../data/achievement.js'
import { previewDefault, previewOf, previewTypeOf } from '../content/preview.js'
import { isWebLink } from '../content/model.js'
import { youtubeId } from '../utils/youtube.js'
import { offerHours } from './offerTiming.js'
import { fieldsOf } from './schemas.js'
import { NONE, sellables } from '../content/related.js'
import { resolveContent } from '../content/resolve.js'
import { comboState } from '../content/combos.js'
import { comboGoods } from './comboGoods.js'

const whole = (v, least) => v !== '' && v !== null && Number.isInteger(Number(v)) && Number(v) >= least && Number(v) <= 720

/** Problems that stop a save, keyed by field. The database checks the same rules again. */
export function validate(collection, record, content) {
  const errors = {}
  for (const f of fieldsOf(collection, record)) {
    if (f.when && !f.when(record)) continue // not on screen, so it cannot be put right
    const v = record[f.key]
    const empty = v === undefined || v === null || v === '' || (typeof v === 'string' && !v.trim())
    if (f.required && empty) errors[f.key] = `Add ${f.type === 'slug' ? 'a URL slug' : `the ${f.label.startsWith('eBook') ? f.label : f.label.toLowerCase()}`}.`
    if (empty) continue
    if (f.type === 'url' && !isWebLink(v)) errors[f.key] = 'Enter a full web address that starts with https://'
    if (f.type === 'youtube' && !youtubeId(v)) errors[f.key] = 'Paste the link of one YouTube video, for example https://youtu.be/ and its code.'
    if (f.key === 'previewLessons' && v.some((l) => !youtubeId(l.url))) errors[f.key] = 'Each video needs a YouTube link, for example https://youtu.be/ and its code.'
    if ((f.type === 'money' || f.type === 'number') && !(Number(v) >= (f.min ?? 0))) errors[f.key] = `Enter a number that is ${f.min ?? 0} or more.`
    if (f.type === 'slug') {
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(v)) errors[f.key] = 'Use lowercase letters, numbers and single hyphens only.'
      else if (content[collection].some((r) => r.slug === v && r.id !== record.id && (collection !== 'batches' || r.classId === record.classId))) errors[f.key] = 'Another item already uses this slug. Choose a different one.'
    }
  }
  // Its own page, or for a batch the page of its class.
  if (record.relatedId && [record.id, record.classId].includes(record.relatedId) || content.batches.some((b) => b.id === record.relatedId && b.classId === (record.classId || record.id))) errors.relatedId = 'A product cannot be related to itself. Choose another one.'
  if (record.offerOn) {
    if (record.offerPrice == null) errors.offerPrice = 'Add the offer price, or switch the offer off.'
    else if (!(Number(record.price) > 0)) errors.price = 'Add the original price first. An offer needs one to compare with.'
    else if (Number(record.offerPrice) >= Number(record.price)) errors.offerPrice = 'The offer price must be lower than the original price.'
    if (!whole(offerHours(record), 0)) errors.offerHours = 'Type the hours as a whole number, from 1 to 720.'
  }
  if (collection === 'combos') {
    const s = comboState(record, comboGoods(content))
    if (s.items.length < (record.productIds || []).length) errors.productIds = 'One of these products was deleted. Untick it.'
    else if (s.items.length < 2) errors.productIds = 'Choose at least two products.'
    if (!errors.price && !errors.productIds && s.original != null && !(s.saved > 0)) errors.price = `The combo price must be lower than ₹${s.original.toLocaleString('en-IN')}, what the products cost one by one.`
    if (!record.endsAt && record.loopTimer !== false && !whole(record.loopHours ?? 1, 1)) errors.loopHours = 'Type the hours as a whole number, from 1 to 720.'
    if (record.startsAt && record.endsAt && Date.parse(record.endsAt) <= Date.parse(record.startsAt)) errors.endsAt = 'The end must be after the start.'
  }
  if (collection === 'pages') {
    if (!record.title?.trim()) errors.title = 'This cannot be empty.'
    if (record.slug === 'achievement' && !numberOk(record.number)) errors.number = 'Use figures, commas and a plus sign only, for example 1,000+.'
    if (record.slug === 'achievement' && (record.stats || []).filter((x) => x.value || x.label).length > 3) errors.stats = 'Three is the most that fits.'
    if (record.upiId && !/^[\w.-]{2,}@[a-z][\w.-]*$/i.test(record.upiId)) errors.upiId = 'A UPI ID looks like name@bank.'
    if (record.upiNumber && !/^(\+?91[\s-]?)?[6-9]\d{4}\s?\d{5}$/.test(record.upiNumber)) errors.upiNumber = 'Enter the 10-digit mobile number linked to your UPI account.'
    if (record.registrationNumber && !/^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/.test(record.registrationNumber)) errors.registrationNumber = 'It should look like UDYAM-XX-00-0000000.'
    if (record.slug === 'payment-help' && !/^\+?[\d\s()-]{10,18}$/.test(record.whatsapp || '')) errors.whatsapp = 'Enter the full WhatsApp number, for example +91 98765 43210.'
  }
  if (collection === 'categories' && !errors.name && content.categories.some((c) => c.id !== record.id && c.name.toLowerCase() === record.name.trim().toLowerCase())) errors.name = 'This category already exists.'
  return errors
}

/** Things worth finishing. They never block saving or publishing. */
export function suggestions(collection, r, content) {
  const list = []
  if (r.relatedId && r.relatedId !== NONE && !sellables(resolveContent(content)).some((s) => s.id === r.relatedId)) list.push('Its related product is not on sale. Choose another one')
  if (collection === 'combos') {
    const { problem } = comboState(r, comboGoods(content))
    if (problem && r.status === 'published') list.push(`Not on sale: ${problem.replace(/\.$/, '')}`)
    if (!r.description) list.push('Add a short description')
    return list
  }
  if (['ebooks', 'courses', 'liveClasses'].includes(collection)) {
    if (!r.coverId) list.push('Add a cover image')
    if (!r.description) list.push('Add a short description')
    if (!r.categoryId) list.push('Choose an instrument or category')
    if (!r.instructorId) list.push(collection === 'ebooks' ? 'Choose an author' : 'Choose an instructor')
  }
  if (['ebooks', 'courses', 'batches'].includes(collection)) {
    if (r.price === null || r.price === undefined || r.price === '') list.push('Add a price')
  }
  if (previewDefault[collection] && r.previewOn !== false && !(r.languages?.length && !r.languages.some((l) => l.code === 'en')) && !previewOf(r, collection, Boolean)) list.push({ images: 'Add free preview pages', pdf: 'Choose the preview PDF', video: collection === 'courses' ? 'Add the YouTube link of the first free lecture' : 'Add an instructor video, or switch the free preview off', text: 'Add the sample text', link: 'Add the link of the sample' }[previewTypeOf(r, collection)])
  if (collection === 'batches' && !r.introVideoUrl) list.push('Add the YouTube link of the intro video')
  if (collection === 'liveClasses' && r.id && !content.batches.some((b) => b.classId === r.id && b.status === 'published')) list.push('Publish at least one batch')
  if (r.offerOn && !r.offerLoop && r.offerEndsAt && Date.parse(r.offerEndsAt) <= Date.now()) list.push('This offer has ended. Press Start it again, or switch it off')
  if (r.placeholders?.some((p) => p !== 'price')) list.push(`Confirm these, so visitors can see them: ${r.placeholders.filter((p) => p !== 'price').join(', ')}`)
  if (collection === 'pages' && r.slug === 'payment-help' && !r.photoId) list.push('Upload your QR code')
  if (collection === 'pages' && r.slug === 'payment-help' && !r.upiId) list.push('Add your UPI ID')
  if (collection === 'pages' && r.slug === 'payment-help' && !r.upiNumber) list.push('Add your UPI number')
  if (collection === 'pages' && r.slug === 'payment-help' && !r.markId) list.push('Upload the UPI brand mark')
  if (collection === 'pages' && r.slug === 'business-verification' && !r.certificate) list.push('Upload your certificate, so the View button appears')
  if (collection === 'pages' && ['founder', 'tribute'].includes(r.slug) && !r.photoId) list.push('Add a photograph')
  return list
}

/** Cleans a form before saving: trims text, drops empty rows, makes numbers real numbers. */
export function tidy(collection, record) {
  const clean = (fields, source) => {
    const out = { ...source }
    for (const f of fields) {
      const v = out[f.key]
      if (typeof v === 'string') out[f.key] = v.trim()
      if (f.type === 'number' || f.type === 'money') out[f.key] = v === '' || v === null || v === undefined ? null : Number(v)
      if ((f.type === 'relation' || f.type === 'image') && !v) out[f.key] = null
      if (f.type === 'list') out[f.key] = (v || []).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean)
      if (f.type === 'rows') {
        out[f.key] = (v || []).map(({ _key, ...row }) => clean(f.fields, row))
          .filter((row) => f.fields.some((x) => (Array.isArray(row[x.key]) ? row[x.key].length : row[x.key] !== null && row[x.key] !== '' && row[x.key] !== undefined)))
      }
    }
    return out
  }
  return clean(fieldsOf(collection, record), record)
}
