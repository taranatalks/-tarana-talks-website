/**
 * CONTENT MODEL
 * One place that says which collections exist and how they relate.
 *
 *   categories ─┐
 *   instructors ┼─< ebooks / courses / liveClasses ─< batches (liveClasses only)
 *   media ──────┘
 *   combos ──< ebooks / courses (by id, in the order shown)
 *
 * Records refer to each other by id, so nothing is typed twice.
 * `fields` marks the columns the database stores on their own. Everything else a product
 * has (outcomes, curriculum, FAQs...) goes in its `details` column, so new page fields
 * need no database change.
 */
const product = ['id', 'slug', 'title', 'status', 'featured', 'categoryId', 'instructorId', 'coverId', 'description', 'createdAt', 'updatedAt']
const priced = ['price', 'originalPrice', 'currency', 'paymentUrl', 'offerOn', 'offerPrice', 'offerEndsAt', 'offerTimer', 'offerStartsAt', 'offerLoop', 'offerGap']

export const collections = {
  categories: { table: 'categories', fields: ['id', 'name', 'slug', 'position', 'appliesTo', 'createdAt', 'updatedAt'] },
  instructors: { table: 'instructors', fields: ['id', 'slug', 'name', 'role', 'photoId', 'createdAt', 'updatedAt'] },
  ebooks: { table: 'ebooks', fields: [...product, ...priced] },
  courses: { table: 'courses', fields: [...product, ...priced, 'level'] },
  liveClasses: { table: 'live_classes', fields: [...product, 'classType', 'level'] },
  batches: {
    table: 'batches',
    fields: ['id', 'classId', 'slug', 'title', 'status', 'instructorId', 'coverId', 'days', 'startTime', 'timezone', 'duration',
      'startDate', 'capacity', 'availability', ...priced, 'priceUnit', 'createdAt', 'updatedAt'],
  },
  combos: { table: 'combos', fields: ['id', 'slug', 'title', 'status', 'description', 'coverId', 'productIds', 'price', 'currency', 'startsAt', 'endsAt', 'createdAt', 'updatedAt'] },
  // One record each: founder, payment-help and tribute.
  pages: { table: 'pages', fields: ['id', 'slug', 'title', 'photoId', 'createdAt', 'updatedAt'] },
  media: { table: 'media', fields: ['id', 'path', 'originalPath', 'url', 'name', 'alt', 'width', 'height', 'createdAt', 'updatedAt'] },
}

export const collectionNames = Object.keys(collections)
export const emptyContent = () => Object.fromEntries(collectionNames.map((n) => [n, []]))

/** Public product types: where they live and what they are called. `kind` names one in the dashboard, `buy` is the button that opens its checkout. */
export const productTypes = {
  ebooks: { base: '/ebooks', noun: 'eBook', plural: 'eBooks', kind: 'eBook', buy: 'Buy eBook' },
  courses: { base: '/courses', noun: 'course', plural: 'courses', kind: 'Course', buy: 'Buy Course' },
  liveClasses: { base: '/live-classes', noun: 'live class', plural: 'live classes', kind: 'Live Class', buy: 'Join Class' },
  combos: { base: '/combos', noun: 'combo offer', plural: 'combo offers', kind: 'Bundle', buy: 'Buy Combo' },
}

export const slugify = (text = '') =>
  text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80)

export const newId = () =>
  crypto.randomUUID?.() ??
  '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16))

/** Ids of every image a record uses. */
export function imageIds(record) {
  return [record.coverId, record.photoId, record.markId, record.previewThumbId, ...(record.previewPdf?.pageIds || []), record.previewHi?.thumbId, ...(record.previewHi?.pdf?.pageIds || []), ...(record.certificate?.pageIds || []), ...(record.previewPages || []).map((p) => p.imageId)].filter(Boolean)
}

/** What else in the catalogue depends on this record. Deleting is blocked or explained with this. */
export function usage(content, collection, id) {
  const label = (type) => (r) => ({ collection: type, id: r.id, title: r.title || r.name })
  const products = ['ebooks', 'courses', 'liveClasses']
  if (collection === 'categories') return products.flatMap((t) => content[t].filter((r) => r.categoryId === id).map(label(t)))
  if (collection === 'instructors') return [...products, 'batches'].flatMap((t) => content[t].filter((r) => r.instructorId === id).map(label(t)))
  if (collection === 'liveClasses') return content.batches.filter((b) => b.classId === id).map(label('batches'))
  if (['ebooks', 'courses'].includes(collection)) return (content.combos || []).filter((c) => c.productIds?.includes(id)).map(label('combos'))
  if (collection === 'media') return [...products, 'combos', 'batches', 'instructors', 'pages'].flatMap((t) => content[t].filter((r) => imageIds(r).includes(id)).map(label(t)))
  return []
}

/** Only secure web links are accepted, which also rules out script links. */
export const isWebLink = (value) => {
  try { return new URL(value).protocol === 'https:' } catch { return false }
}
