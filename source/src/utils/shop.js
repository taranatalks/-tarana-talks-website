/**
 * Everything the website sends to the "shop" function: visits, checkout and payment checks.
 * Contact details are sent only from the checkout form, after the customer agrees.
 */
import { supabaseUrl, supabaseKey, backendConnected } from '../content/repositories/config.js'

const ENDPOINT = `${supabaseUrl}/functions/v1/shop`
export const shopEnabled = backendConnected

export const uuid = () => crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16))
const memory = {}
export const store = {
  get(key) { try { return JSON.parse(localStorage.getItem(key)) ?? memory[key] } catch { return memory[key] } },
  set(key, value) { memory[key] = value; try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* private window */ } },
}

/** The owner's own visits are not counted, except while testing. The mark is only a time: it opens nothing. */
export const isStaff = () => store.get('tt-staff') > Date.now() && !testCode()
export const markStaff = (until) => store.set('tt-staff', until)
// Sign-ins of the old kind were kept here. They no longer open anything.
try { Object.keys(localStorage).filter((k) => /^sb-.*-auth-token/.test(k)).forEach((k) => localStorage.removeItem(k)) } catch { /* no storage */ }

/** A random number for this browser. It says nothing about who the person is. */
export function visitor() {
  let v = store.get('tt-visitor')
  if (!v?.id) { v = { id: uuid(), first: new Date().toISOString() }; store.set('tt-visitor', v) }
  return v
}

/** Where the visitor came from. The latest link with a source counts, for 30 days. */
export function rememberSource() {
  const q = new URLSearchParams(location.search)
  let referrer = ''
  try { referrer = document.referrer ? new URL(document.referrer).hostname : '' } catch { /* not an address */ }
  if (referrer.replace(/^www\./, '') === location.hostname.replace(/^www\./, '')) referrer = ''
  const from = {
    utm_source: q.get('utm_source') || '', utm_medium: q.get('utm_medium') || '', utm_campaign: q.get('utm_campaign') || '',
    click: q.has('gclid') ? 'gclid' : q.has('fbclid') ? 'fbclid' : '', referrer,
  }
  if (from.utm_source || from.click || from.referrer) store.set('tt-from', { ...from, at: Date.now() })
}
const source = () => {
  const { at, ...from } = store.get('tt-from') || {}
  return at && Date.now() - at < 30 * 864e5 ? from : {}
}

/** Set from the dashboard to use Razorpay's test mode in this browser only. */
export const testCode = () => store.get('tt-test') || ''
export const setTestCode = (code) => store.set('tt-test', code || '')

export class ShopError extends Error {}
export async function send(route, body, { tries = 1, timeout = 20000, keepalive = false } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${ENDPOINT}/${route}`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive,
        signal: AbortSignal.timeout?.(timeout),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok) return data
      if (res.status < 500 || attempt >= tries) throw new ShopError(data.error || 'Something went wrong. Try again in a moment.')
    } catch (error) {
      if (error instanceof ShopError) throw error
      if (attempt >= tries) throw new ShopError('We could not reach the server. Check your connection and try again.')
    }
    await new Promise((r) => setTimeout(r, 700 * attempt))
  }
}

/* Visits wait in the browser until the server has them. Each has its own id, so a repeat is never counted twice. */
let timer
async function flush() {
  const waiting = store.get('tt-queue') || []
  if (!waiting.length) return
  try {
    await send('track', { events: waiting.slice(0, 50), test: testCode() }, { keepalive: true })
    const sent = new Set(waiting.slice(0, 50).map((e) => e.id))
    store.set('tt-queue', (store.get('tt-queue') || []).filter((e) => !sent.has(e.id)))
  } catch { /* sent with the next visit */ }
}
export function track(type, product) {
  if (!shopEnabled || !product || navigator.webdriver || isStaff()) return
  store.set('tt-queue', [...(store.get('tt-queue') || []).slice(-99), { id: uuid(), type, visitor: visitor().id, product, at: new Date().toISOString(), from: source() }])
  clearTimeout(timer)
  timer = setTimeout(flush, 400)
}

/** 'digital', 'class' or null: only whether an email will come, for the message after payment. */
export const deliveryOn = (id) => fetch(`${supabaseUrl}/rest/v1/rpc/delivery_on`, { method: 'POST', headers: { apikey: supabaseKey, 'content-type': 'application/json' }, body: JSON.stringify({ p_id: id }) }).then((r) => (r.ok ? r.json() : null)).catch(() => null)

/** Ids of the products in a combo that this person already has. The server answers only when email and phone both match a past order. */
export const comboOwned = (combo, email, phone) => fetch(`${supabaseUrl}/rest/v1/rpc/combo_owned`, { method: 'POST', headers: { apikey: supabaseKey, 'content-type': 'application/json' }, body: JSON.stringify({ p_combo: combo, p_email: email, p_phone: phone, p_test: testCode() || null }), signal: AbortSignal.timeout?.(6000) }).then((r) => (r.ok ? r.json() : [])).catch(() => [])

export const newKey = uuid
/** `meta` holds Meta's own identifiers, and only when the visitor allowed ad tracking. */
/** `language` goes along in `from`. The database checks that it is on sale, keeps it on the order and never changes it. */
export const startCheckout = (key, { language, ...target }, details, meta) =>
  send('checkout', { key, ...target, ...details, consent: true, visitor: visitor().id, first_visit: visitor().first, from: { ...source(), ...(language && { language }) }, test: testCode(), meta }, { tries: 3 })
export const reportProgress = (order, type, meta) => send('progress', { order, type, meta }, { tries: 2, keepalive: true }).catch(() => {})
export const checkPayment = (order, response) =>
  send('verify', { order, ...(response && { payment: response.razorpay_payment_id, signature: response.razorpay_signature }) }, { tries: 3 })

let script
/** Razorpay's own checkout, downloaded only when someone is about to buy. */
export function loadRazorpay() {
  script ??= new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve(window.Razorpay)
    const el = document.createElement('script')
    el.src = 'https://checkout.razorpay.com/v1/checkout.js'
    el.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error('empty')))
    el.onerror = () => { script = undefined; el.remove(); reject(new ShopError('The payment window could not load. Check your connection, or turn off any ad blocker, then try again.')) }
    document.head.append(el)
  })
  return script
}
