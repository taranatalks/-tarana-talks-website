/**
 * Turns stored records into what the pages show: ids become names, people and image links.
 * Listings, product pages, featured sections, filters and related items all read this result.
 */
const byId = (list) => new Map(list.map((r) => [r.id, r]))
const newest = (a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')

const minutes = (time) => { const [h, m] = time.split(':').map(Number); return h * 60 + m }
export function clock(total) {
  const t = ((total % 1440) + 1440) % 1440
  const h = Math.floor(t / 60)
  return `${h % 12 || 12}:${String(t % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}
export function zoneName(timezone) {
  try {
    // Each region's own English gives the familiar short name: IST, GMT, AEDT, EST.
    const locale = timezone === 'Asia/Kolkata' ? 'en-IN' : timezone.startsWith('Europe/') ? 'en-GB' : timezone.startsWith('Australia/') ? 'en-AU' : 'en-US'
    return new Intl.DateTimeFormat(locale, { timeZone: timezone, timeZoneName: 'short' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName').value
  } catch { return timezone || '' }
}
export function scheduleText(batch) {
  if (!batch) return 'Schedule to be announced'
  const days = batch.days?.length ? new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(batch.days) : ''
  const time = batch.startTime ? `${clock(minutes(batch.startTime))} ${batch.zone}` : ''
  return [days, time].filter(Boolean).join(', ') || 'Flexible timing'
}

export function resolveContent(raw, { includeDrafts = false } = {}) {
  const live = (list) => [...list].filter((r) => includeDrafts || r.status === 'published').sort(newest)
  const media = byId(raw.media)
  const image = (id) => media.get(id)?.url || ''
  const categories = [...raw.categories].sort((a, b) => (a.position ?? 999) - (b.position ?? 999) || a.name.localeCompare(b.name))
  const categoryMap = byId(categories)
  const instructors = raw.instructors.map((p) => ({ ...p, photo: image(p.photoId) }))
  const people = byId(instructors)

  const common = (type) => (r) => ({
    ...r,
    type,
    category: categoryMap.get(r.categoryId)?.name || '',
    person: people.get(r.instructorId) || null,
    image: image(r.coverId),
  })
  const ebooks = live(raw.ebooks).map(common('ebooks')).map((r) => ({
    ...r,
    previewPages: (r.previewPages || []).map((p) => ({ ...p, image: image(p.imageId) })).filter((p) => p.image),
  }))
  const courses = live(raw.courses).map(common('courses'))
  const liveClasses = live(raw.liveClasses).map(common('liveClasses')).map((r) => {
    const batches = live(raw.batches).filter((b) => b.classId === r.id).reverse().map((b) => ({
      ...b,
      image: image(b.coverId),
      person: people.get(b.instructorId) || r.person,
      zone: zoneName(b.timezone),
      endTime: b.startTime && b.duration ? clock(minutes(b.startTime) + b.duration) : '',
      startLabel: b.startTime ? clock(minutes(b.startTime)) : '',
    }))
    const cheapest = batches.filter((b) => b.price != null).sort((a, b) => a.price - b.price)[0]
    return { ...r, batches, price: cheapest?.price ?? null, currency: cheapest?.currency, priceUnit: cheapest?.priceUnit, priceFrom: new Set(batches.map((b) => b.price)).size > 1,
      placeholders: [...new Set([...(r.placeholders || []), ...(cheapest?.placeholders || [])])] }
  })
  return { ebooks, courses, liveClasses, instructors, categories }
}

export const categoriesFor = (content, type) => content.categories.filter((c) => !c.appliesTo?.length || c.appliesTo.includes(type)).map((c) => c.name)
export const findBySlug = (list, slug) => list.find((r) => r.slug === slug)
export const featured = (list) => list.filter((r) => r.featured)
export const related = (list, item, limit = 3) =>
  list.filter((r) => r.id !== item.id).sort((a, b) => (b.categoryId === item.categoryId) - (a.categoryId === item.categoryId)).slice(0, limit)
