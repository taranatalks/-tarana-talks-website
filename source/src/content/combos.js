/**
 * COMBO OFFERS: several products sold together for one price.
 * A combo stores only which products are in it and its price. Their names, covers and prices are read from the
 * products themselves, so nothing is typed twice and a change there shows here at once.
 */
import { now } from '../utils/time.js'

export const comboTypes = ['ebooks', 'courses']
const round = (n) => Math.round(n * 100) / 100

/**
 * What a combo is worth and whether it can be sold right now. private.combo in supabase/combos.sql decides the same
 * at checkout, so both must change together. `products` maps ids to resolved products.
 */
export function comboState(combo, products, at = now()) {
  const ids = combo.productIds || []
  const items = ids.map((id) => products.get(id)).filter(Boolean)
  const price = combo.price == null || combo.price === '' ? null : Number(combo.price)
  const original = items.length && items.every((i) => i.price != null) ? round(items.reduce((n, i) => n + Number(i.price), 0)) : null
  const saved = original != null && price != null ? round(original - price) : null
  const problem = ids.length < 2 ? 'Choose at least two products.'
    : items.length < ids.length || items.some((i) => i.status !== 'published') ? `${items.find((i) => i.status !== 'published')?.title || 'One of its products'} is not on the website.`
      : original == null ? 'One of its products has no price.'
        : items.some((i) => (i.currency || 'INR') !== (combo.currency || 'INR')) ? 'Its products have different currencies.'
          : !(price >= 1) ? 'Enter the combo price.'
            : !(saved > 0) ? 'The combo price is not lower than buying the products one by one.'
              : combo.startsAt && Date.parse(combo.startsAt) > at ? 'It has not started yet.'
                : combo.endsAt && Date.parse(combo.endsAt) <= at ? 'It has ended.' : null
  // Rounded down, so the saving is never overstated.
  return { items, price, original, saved, percent: saved > 0 ? Math.floor((saved / original) * 100 + 1e-9) : 0, problem }
}
