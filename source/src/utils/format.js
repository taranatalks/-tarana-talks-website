import { site } from '../data/site.js'
import { priceUnits } from '../data/taxonomy.js'

export const formatPrice = (amount, currency) =>
  amount === 0
    ? 'Free'
    : new Intl.NumberFormat(site.locale, {
        style: 'currency', currency: currency || site.currency, minimumFractionDigits: 0, maximumFractionDigits: 2,
      }).format(amount)

export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** 'per month', 'for the package'. Anything unknown is shown as typed. */
export const unitLabel = (unit) => (unit ? priceUnits[unit] || unit : '')

export const initials = (name) => name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('')
