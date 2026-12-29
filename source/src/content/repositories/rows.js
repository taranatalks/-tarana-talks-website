/** Converts between app records (camelCase) and database rows (snake_case + details). */
import { collections } from '../model.js'

const snake = (s) => s.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase())
const camel = (s) => s.replace(/_([a-z])/g, (_, c) => c.toUpperCase())
// `languages` is worked out by the database from the delivery settings, so it is never saved with an eBook.
const managed = new Set(['createdAt', 'updatedAt', 'languages'])

export function toRow(collection, record) {
  const { fields } = collections[collection]
  const row = {}
  const details = {}
  for (const [key, value] of Object.entries(record)) {
    if (managed.has(key) || value === undefined) continue
    if (fields.includes(key)) row[snake(key)] = value === '' ? null : value
    // A document's address is worked out when it is read, so it is never stored.
    else details[key] = key === 'certificate' && value ? { ...value, url: undefined } : value
  }
  if (collection !== 'categories' && collection !== 'media') row.details = details
  return row
}

/** Puts the languages on sale beside each eBook: [{ code, preview }]. Never a delivery link. */
export const addLanguages = (content, map) => content.ebooks.forEach((e) => { e.languages = map?.[e.id] || [] })

export function fromRow(collection, { details, ...row }, base = '') {
  const record = { ...details }
  for (const [key, value] of Object.entries(row)) record[camel(key)] = value
  if (record.startTime) record.startTime = record.startTime.slice(0, 5)
  if (collection === 'media' && record.path) record.url = `${base}/storage/v1/object/public/media/${record.path}`
  if (record.certificate?.path) record.certificate = { ...record.certificate, url: `${base}/storage/v1/object/public/documents/${record.certificate.path}` }
  return record
}
