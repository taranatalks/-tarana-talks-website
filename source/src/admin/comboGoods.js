import { priceNow } from '../content/resolve.js'
import { comboTypes } from '../content/combos.js'

/** Every product that can be part of a combo, with today's price, drafts included. */
export const comboGoods = (content) => new Map(comboTypes.flatMap((type) => content[type].map((r) => [r.id, { ...r, type, ...priceNow(r) }])))
