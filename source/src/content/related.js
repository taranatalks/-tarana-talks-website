/**
 * THE ONE RELATED PRODUCT OF A PAGE
 * The dashboard saves the id of the chosen product (`relatedId`). Name, picture, price and offer are always read
 * from that product itself. Nothing is ever chosen automatically.
 * Every product type in model.js takes part, so a new type appears here by itself.
 */
import { productTypes } from './model.js'

/** Saved on a batch when its page must show nothing, although its class has a related product. */
export const NONE = 'none'
const onSale = (r) => r.status === 'published' && r.price != null && !r.problem
const open = (b) => onSale(b) && !['full', 'waitlist'].includes(b.availability)

/** What can be bought right now. `content` is the resolved catalogue. `buy` is what the checkout gets, or empty when a batch has to be chosen first. */
export function sellables(content) {
  return Object.entries(productTypes).flatMap(([type, t]) => (content[type] || []).flatMap((item) => {
    const to = `${t.base}/${item.slug}`
    const entry = { id: item.id, type, item, owner: item.id, title: item.title, kind: t.kind, to, buy: item, price: item }
    if (!item.batches) return onSale(item) ? [entry] : []
    if (item.status !== 'published') return []
    const several = item.batches.length > 1
    const batches = item.batches.filter(open)
    if (!batches.length) return []
    const each = batches.map((b) => {
      const title = several ? `${item.title}, ${b.title}` : item.title
      const buy = { ...b, title, parent: item }
      return { ...entry, id: b.id, title, kind: 'Batch', to: several ? `${to}/${b.slug}` : to, buy, price: b, item: { ...item, ...(b.image && { image: b.image, imageWidth: b.imageWidth, imageHeight: b.imageHeight }) } }
    })
    // One batch is the class itself, so it is offered once. It can still be found by its own id if more batches existed before.
    return [{ ...entry, buy: several ? null : each[0].buy }, ...each.map((e) => ({ ...e, hidden: !several }))]
  }))
}

/** The product to show under `item`, or null. `batch` is the batch being looked at, which may have its own choice. */
export function relatedTo(content, item, batch) {
  const id = batch?.relatedId || item.relatedId
  if (!id || id === NONE) return null
  const found = sellables(content).find((s) => s.id === id)
  return found && found.owner !== item.id ? found : null
}
