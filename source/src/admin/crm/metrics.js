/**
 * Dates, ratios and observations for the CRM. Counts and money come from crm_report in the
 * database. This file only divides them, always showing which numbers were used.
 */

const DAY = 864e5
const IST = 5.5 * 36e5
/** Midnight in India, `days` from today. */
export const midnight = (days = 0, now = Date.now()) => new Date(Math.floor((now + IST) / DAY) * DAY - IST + days * DAY)
export const dayText = (date) => new Date(+date + IST).toISOString().slice(0, 10)
const fromText = (text) => new Date(Date.parse(`${text}T00:00:00Z`) - IST)
const monthStart = (offset, now = Date.now()) => { const d = new Date(now + IST); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset, 1) - IST) }

export const ranges = [
  ['today', 'Today'], ['yesterday', 'Yesterday'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['month', 'This month'], ['last-month', 'Last month'], ['custom', 'Custom dates'],
]
export function rangeOf(key, custom = {}, now = Date.now()) {
  const t = midnight(0, now)
  const next = midnight(1, now)
  if (key === 'today') return { from: t, to: next }
  if (key === 'yesterday') return { from: midnight(-1, now), to: t }
  if (key === '7') return { from: midnight(-6, now), to: next }
  if (key === 'month') return { from: monthStart(0, now), to: next }
  if (key === 'last-month') return { from: monthStart(-1, now), to: monthStart(0, now) }
  if (key === 'custom' && custom.from && custom.to && custom.from <= custom.to) return { from: fromText(custom.from), to: new Date(+fromText(custom.to) + DAY) }
  return { from: midnight(-29, now), to: next }
}
/** The same number of days, straight before. */
export const before = ({ from, to }) => ({ from: new Date(+from - (to - from)), to: from })

export const ratio = (a, b) => (Number(b) > 0 ? Number(a) / Number(b) : null)
export const percent = (v) => (v == null ? 'No data' : `${(v * 100).toFixed(v > 0 && v < 0.1 ? 1 : 0)}%`)
export const money = (v) => { const n = Math.round((Number(v) || 0) * 100) / 100; return `${n < 0 ? '−' : ''}₹${Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}` }
export const count = (v) => new Intl.NumberFormat('en-IN').format(Number(v) || 0)

export const GST = 18
const paise = (n) => Math.round(n * 100 + 1e-7) / 100
/** The part before GST, when the full amount already includes it. */
export const beforeGst = (total) => paise((Number(total) || 0) / (1 + GST / 100))
/** Razorpay's standard charge: 2.5%, plus 18% GST on that. */
export const chargeOn = (amount) => { const c = paise(Number(amount) * 0.025); return paise(c + paise(c * 0.18)) }
export const gstOf = (base) => Math.round((Number(base) || 0) * GST) / 100

/**
 * ROAS uses sales that came from Meta ads whenever visits or sales with an ad link were recorded.
 * Otherwise it uses all sales and says so, because those sales may not have come from ads.
 */
export function roasOf({ ad_spend: spend, ad_revenue: fromAds, ad_events: seen, ad_purchases: sold, gross }) {
  if (!(Number(spend) > 0)) return { value: null, basis: 'No spend' }
  const known = seen > 0 || sold > 0
  return { value: Number(known ? fromAds : gross) / Number(spend), basis: known ? 'From ad sales' : 'Blended, all sales' }
}
export const times = (v) => (v == null ? 'No spend' : `${v.toFixed(2)}x`)

export function figures(r) {
  const net = r.gross - r.refunds
  const charge = r.charge_on ? Number(r.charge) : 0
  return {
    net, charge, afterCharge: net - charge, afterAds: net - charge - r.ad_spend, afterNote: `after ads${r.charge_on ? ' and Razorpay charges' : ''}, before other costs`,
    roas: roasOf(r), cpa: r.ad_spend > 0 ? ratio(r.ad_spend, r.ad_purchases) : null,
    checkoutRate: ratio(r.checkouts_paid, r.checkouts), leadRate: ratio(r.leads_bought, r.leads), leftRate: ratio(r.checkouts_left, r.checkouts_settled),
  }
}

export const productTypes = { ebooks: 'eBooks', courses: 'Courses', liveClasses: 'Live classes', combos: 'Combo offers' }
export const statusNames = { successful: 'Successful', pending: 'Pending', initiated: 'Started', failed: 'Failed', abandoned: 'Abandoned', refunded: 'Refunded', partially_refunded: 'Partly refunded', rejected: 'Rejected' }
export const methodNames = { upi: 'UPI by Razorpay', upi_direct: 'Direct UPI or Google Pay', card: 'Card', netbanking: 'Net banking', wallet: 'Wallet', emi: 'EMI', paylater: 'Pay later', other: 'Other' }
export const stages = ['Product page visit', 'Purchase button click', 'Details submitted', 'Checkout opened', 'Payment attempted', 'Successful purchase']

/** Groups long ranges, so a chart never has more than about 60 columns. */
export function series(days, key) {
  if (days.length <= 62) return days.map((d) => ({ label: new Date(d.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }), value: Number(d[key]) }))
  const months = new Map()
  for (const d of days) months.set(d.date.slice(0, 7), (months.get(d.date.slice(0, 7)) || 0) + Number(d[key]))
  return [...months].map(([m, value]) => ({ label: new Date(`${m}-01`).toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' }), value }))
}

/** Fixed rules, each with a minimum amount of data. Nothing is guessed. */
export function observations(r, prev) {
  const out = []
  const f = figures(r)
  const add = (tone, text, to) => out.push({ tone, text, to })
  if (r.to_verify) add('act', `${r.to_verify} direct ${r.to_verify === 1 ? 'payment is' : 'payments are'} waiting for you to verify.`, 'direct')
  if (r.followups >= 5) add('act', `${r.followups} customers are waiting for a follow-up.`, 'follow-up')
  if (r.checkouts_settled >= 10 && f.leftRate >= 0.6) add('watch', `${r.checkouts_left} of ${r.checkouts_settled} finished checkouts were abandoned (${percent(f.leftRate)}).`, 'funnel')
  if (prev && prev.ad_spend > 0 && r.ad_spend >= prev.ad_spend * 1.2) {
    const now = r.gross - r.refunds
    const then = prev.gross - prev.refunds
    if (now <= then * 1.05) add('watch', `Ad spend rose from ${money(prev.ad_spend)} to ${money(r.ad_spend)}, while net revenue went from ${money(then)} to ${money(now)}.`, 'advertising')
  }
  for (const p of r.products) {
    if (p.visitors >= 50 && p.buyers / p.visitors < 0.01) add('watch', `${p.title} had ${count(p.visitors)} visitors and ${p.buyers === 0 ? 'none' : count(p.buyers)} of them bought it.`, 'products')
    else if (p.visitors >= 30 && p.buyers / p.visitors >= 0.05) add('good', `${p.title} converts well: ${p.buyers} of ${p.visitors} visitors bought it (${percent(p.buyers / p.visitors)}).`, 'products')
    if (p.checkouts >= 5 && p.abandoned / p.checkouts >= 0.6) add('watch', `${p.title}: ${p.abandoned} of ${p.checkouts} checkouts were abandoned.`, 'products')
  }
  const overall = f.cpa
  for (const c of r.campaigns) {
    if (c.name === 'Not named') continue // spend without a campaign name is not one campaign
    const cost = ratio(c.spend, c.purchases)
    if (c.spend > 0 && !c.purchases && overall && c.spend >= overall * 1.5) add('watch', `Campaign “${c.name}” spent ${money(c.spend)} with no recorded purchase.`, 'advertising')
    else if (cost && overall && r.campaigns.length > 1 && r.ad_purchases >= 5 && cost >= overall * 1.5) add('watch', `Campaign “${c.name}” costs ${money(cost)} for each purchase, against ${money(overall)} overall.`, 'advertising')
  }
  return out.slice(0, 8)
}
