/**
 * Turns stored records into what the pages show: ids become names, people and image links.
 * Listings, product pages, featured sections, filters and the related product all read this result.
 */
import { now } from '../utils/time.js'
import { previewOf, previewsOf } from './preview.js'
import { comboState } from './combos.js'

const byId = (list) => new Map(list.map((r) => [r.id, r]))
const newest = (a, b) => { const x = a.createdAt || '', y = b.createdAt || ''; return x < y ? 1 : x > y ? -1 : 0 } // plain dates need no language rules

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
  if (!batch || batch.timePending) return 'Timings to be announced'
  const days = batch.days?.length ? new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(batch.days) : ''
  const time = batch.startTime ? `${clock(minutes(batch.startTime))} ${batch.zone}` : ''
  return [days, time].filter(Boolean).join(', ') || 'Flexible timing'
}

/**
 * The round an offer is in, or the next one. A repeating offer starts its next
 * round the moment one ends (offerGap is 0; the dashboard no longer offers a break). price_at in the database follows the same rule.
 */
export function offerRound(r, at = now()) {
  let start = r.offerStartsAt ? Date.parse(r.offerStartsAt) : null
  let end = r.offerEndsAt ? Date.parse(r.offerEndsAt) : null
  const repeats = Boolean(r.offerLoop && start != null && end > start)
  if (repeats) {
    const length = end - start
    const cycle = length + Number(r.offerGap ?? 0) * 36e5
    if (at >= start) start += Math.floor((at - start) / cycle) * cycle
    if (at >= start + length) start += cycle
    end = start + length
  }
  return { start, end, repeats, running: (start == null || start <= at) && (end == null || end > at) }
}
/** The price right now. While an offer runs, the regular price becomes the crossed-out one. */
export function priceNow(r, at = now()) {
  const round = offerRound(r, at)
  if (!(r.offerOn && r.offerPrice != null && r.price > 0 && r.offerPrice < r.price && round.running)) return { price: r.price, originalPrice: null, offer: null }
  const until = round.end ? new Date(round.end).toISOString() : null
  return { price: r.offerPrice, originalPrice: r.price, offer: { until, timer: Boolean(until) && r.offerTimer !== false, repeats: round.repeats, label: r.offerLabel || 'Special offer', note: r.offerNote || '', percent: percentOff(r.price, r.offerPrice) } }
}
/** Rounded down, so the saving is never overstated. */
export const percentOff = (price, offerPrice) => Math.floor(((price - offerPrice) / price) * 100 + 1e-9)
/**
 * The countdown of a combo. With an end date it counts to that date. Without one it repeats, like the offers on
 * the products, counted from the moment the combo was made. The price does not change when a round ends.
 */
export function comboTimer(c, at = now()) {
  if (c.endsAt) return { until: c.endsAt, timer: c.showTimer !== false, repeats: false }
  const from = Date.parse(c.startsAt || c.createdAt || new Date(at).toISOString())
  const hours = Number(c.loopHours ?? 1)
  if (c.loopTimer === false || !(hours >= 1)) return { until: null, timer: false, repeats: false }
  const { end } = offerRound({ offerLoop: true, offerStartsAt: new Date(from).toISOString(), offerEndsAt: new Date(from + hours * 36e5).toISOString() }, at)
  return { until: new Date(end).toISOString(), timer: true, repeats: true }
}
/** The next moment an offer starts or ends, so the page can change exactly then. */
export const nextOfferChange = (raw, at = now()) => Math.min(...[...raw.ebooks, ...raw.courses, ...raw.batches].flatMap((r) => { const { start, end } = offerRound(r, at); return r.offerOn ? [start, end] : [] }).concat((raw.combos || []).flatMap((c) => [c.startsAt, c.endsAt, comboTimer(c, at).until].filter(Boolean).map((t) => Date.parse(t)))).filter((t) => t > at))

/**
 * Details still marked as sample in the dashboard were written as examples, so visitors
 * never see them. Removing the mark there shows the detail here.
 */
const hidden = {
  contents: (r) => { r.contents = [] },
  'preview pages': (r) => { r.previewPages = [] },
  curriculum: (r) => { r.curriculum = [] },
  language: (r) => { r.facts = (r.facts || []).filter((f) => f.label !== 'Language') },
  'batch details': (r) => { r.structure = [] },
  schedule: (r) => { Object.assign(r, { days: [], startTime: null, duration: null, timePending: true }) },
  biography: (r) => { r.bio = '' },
}
function confirmed(record) {
  if (!record.placeholders?.length) return record
  const r = { ...record }
  record.placeholders.forEach((p) => hidden[p]?.(r))
  return r
}

export function resolveContent(source, { includeDrafts = false } = {}) {
  const raw = { ...source, ...Object.fromEntries(['instructors', 'ebooks', 'courses', 'liveClasses', 'batches'].map((k) => [k, source[k].map(confirmed)])) }
  const live = (list) => [...list].filter((r) => includeDrafts || r.status === 'published').sort(newest)
  const media = byId(raw.media)
  const image = (id) => media.get(id)?.url || ''
  const cover = (id) => ({ image: image(id), imageWidth: media.get(id)?.width, imageHeight: media.get(id)?.height })
  const categories = [...raw.categories].sort((a, b) => (a.position ?? 999) - (b.position ?? 999) || a.name.localeCompare(b.name))
  const categoryMap = byId(categories)
  const instructors = raw.instructors.map((p) => ({ ...p, photo: image(p.photoId) }))
  const people = byId(instructors)

  const common = (type) => (r) => ({
    ...r,
    type,
    rating: raw.ratings?.[r.id] || null, // { average, count } of its approved reviews
    category: categoryMap.get(r.categoryId)?.name || '',
    person: people.get(r.instructorId) || null,
    ...cover(r.coverId),
    preview: previewOf(r, type, image),
  })
  const ebooks = live(raw.ebooks).map(common('ebooks')).map((r) => ({
    ...r,
    previews: previewsOf(r, image),
    ...priceNow(r),
  }))
  const courses = live(raw.courses).map(common('courses')).map((r) => ({ ...r, ...priceNow(r) }))
  const liveClasses = live(raw.liveClasses).map(common('liveClasses')).map((r) => {
    const batches = live(raw.batches).filter((b) => b.classId === r.id).reverse().map((b) => ({
      ...b,
      ...priceNow(b),
      ...cover(b.coverId),
      person: people.get(b.instructorId) || r.person,
      zone: zoneName(b.timezone),
      endTime: b.startTime && b.duration ? clock(minutes(b.startTime) + b.duration) : '',
      startLabel: b.startTime ? clock(minutes(b.startTime)) : '',
    }))
    const cheapest = batches.filter((b) => b.price != null).sort((a, b) => a.price - b.price)[0]
    return { ...r, batches, price: cheapest?.price ?? null, originalPrice: cheapest?.originalPrice ?? null, offer: cheapest?.offer ?? null, currency: cheapest?.currency, priceUnit: cheapest?.priceUnit, priceFrom: new Set(batches.map((b) => b.price)).size > 1,
      placeholders: [...new Set([...(r.placeholders || []), ...(cheapest?.placeholders || [])])] }
  })
  // Everything sold in a combo is a product of its own, drafts included, so the dashboard can say what is missing.
  const goods = byId([...raw.ebooks.map(common('ebooks')), ...raw.courses.map(common('courses'))].map((r) => ({ ...r, ...priceNow(r) })))
  const everyCombo = live(raw.combos || []).map((c) => {
    const s = comboState(c, goods)
    // An eBook sold in two languages makes the whole combo ask once. See private.combo_languages.
    const both = s.items.some((i) => i.languages?.length > 1)
    return { ...c, type: 'combos', languages: both ? [{ code: 'en' }, { code: 'hi' }] : [], image: '', items: s.items.filter((i) => includeDrafts || i.status === 'published'), price: s.price, originalPrice: s.original, saved: s.saved, problem: s.problem,
      offer: s.problem && !(s.saved > 0) ? null : { label: 'Combo offer', percent: s.percent, note: '', ...comboTimer(c) } }
  })
  const combos = everyCombo.filter((c) => includeDrafts || !c.problem)
  const combosOff = everyCombo.filter((c) => !includeDrafts && c.problem)
  const pages = Object.fromEntries((raw.pages || []).map((p) => [p.slug, { ...p, photo: image(p.photoId), mark: image(p.markId), certificate: p.certificate && { ...p.certificate, pages: (p.certificate.pageIds || []).map(image).filter(Boolean) } }]))
  return { ebooks, courses, liveClasses, combos, combosOff, instructors, categories, pages }
}

export const categoriesFor = (content, type) => content.categories.filter((c) => !c.appliesTo?.length || c.appliesTo.includes(type)).map((c) => c.name)
export const findBySlug = (list, slug) => list.find((r) => r.slug === slug)
export const featured = (list) => list.filter((r) => r.featured)
