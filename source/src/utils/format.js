import { site } from '../data/site.js'
import { priceUnits } from '../data/taxonomy.js'

// Making a formatter is slow on a phone and using one is not, so each currency's is made once and kept.
const formatters = {}
const inCurrency = (currency) => (formatters[currency] ??= new Intl.NumberFormat(site.locale, { style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 2 }))
/** Whole rupees, 1499 as ₹1,499 and 150000 as ₹1,50,000. Nearly every price is one, and this needs no formatter at all. */
const rupees = (n) => `₹${String(n).replace(/(\d)(?=(\d\d)+\d$)/g, '$1,')}`
export const formatPrice = (amount, currency = site.currency) => {
  if (amount === 0) return 'Free'
  const of = currency || site.currency
  return of === 'INR' && site.locale === 'en-IN' && Number.isInteger(amount) && amount > 0 ? rupees(amount) : inCurrency(of).format(amount)
}

export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** 'per month', 'for the package'. Anything unknown is shown as typed. */
export const unitLabel = (unit) => (unit ? priceUnits[unit] || unit : '')

export const initials = (name) => name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('')
