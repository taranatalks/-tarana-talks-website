import { isWebLink } from '../content/model.js'
import { fieldsOf } from './schemas.js'

/** Problems that stop a save, keyed by field. The database checks the same rules again. */
export function validate(collection, record, content) {
  const errors = {}
  for (const f of fieldsOf(collection)) {
    const v = record[f.key]
    const empty = v === undefined || v === null || v === '' || (typeof v === 'string' && !v.trim())
    if (f.required && empty) errors[f.key] = `Add ${f.type === 'slug' ? 'a URL slug' : `the ${f.label.startsWith('eBook') ? f.label : f.label.toLowerCase()}`}.`
    if (empty) continue
    if (f.type === 'url' && !isWebLink(v)) errors[f.key] = 'Enter a full web address that starts with https://'
    if ((f.type === 'money' || f.type === 'number') && !(Number(v) >= (f.min ?? 0))) errors[f.key] = `Enter a number that is ${f.min ?? 0} or more.`
    if (f.type === 'slug') {
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(v)) errors[f.key] = 'Use lowercase letters, numbers and single hyphens only.'
      else if (content[collection].some((r) => r.slug === v && r.id !== record.id && (collection !== 'batches' || r.classId === record.classId))) errors[f.key] = 'Another item already uses this slug. Choose a different one.'
    }
  }
  if (collection === 'categories' && !errors.name && content.categories.some((c) => c.id !== record.id && c.name.toLowerCase() === record.name.trim().toLowerCase())) errors.name = 'This category already exists.'
  return errors
}

/** Things worth finishing. They never block saving or publishing. */
export function suggestions(collection, r, content) {
  const list = []
  if (['ebooks', 'courses', 'liveClasses'].includes(collection)) {
    if (!r.coverId) list.push('Add a cover image')
    if (!r.description) list.push('Add a short description')
    if (!r.categoryId) list.push('Choose an instrument or category')
    if (!r.instructorId) list.push(collection === 'ebooks' ? 'Choose an author' : 'Choose an instructor')
  }
  if (['ebooks', 'courses', 'batches'].includes(collection)) {
    if (r.price === null || r.price === undefined || r.price === '') list.push('Add a price')
    if (!r.paymentUrl) list.push('Add a payment link')
  }
  if (collection === 'liveClasses' && r.id && !content.batches.some((b) => b.classId === r.id && b.status === 'published')) list.push('Publish at least one batch')
  if (r.placeholders?.length) list.push(`Confirm sample details: ${r.placeholders.join(', ')}`)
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
  return clean(fieldsOf(collection), record)
}
