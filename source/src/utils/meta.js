/**
 * Every Meta event from the browser starts here. Nothing loads and nothing is sent until the owner has
 * connected Meta in the dashboard, and the visitor has allowed it.
 * Each event goes to the Pixel and to the "shop" function with one shared id, so Meta counts it once.
 * Purchase comes from the server the moment Razorpay confirms the payment. The Pixel repeats it with the same id,
 * and only after the server has said the order is paid. A Buy click never makes one.
 */
import { supabaseUrl, supabaseKey } from '../content/repositories/config.js'
import { isStaff, send, shopEnabled, store, testCode, uuid, visitor } from './shop.js'
import { metaId } from './metaId.js'

const SCRIPT = 'https://connect.facebook.net/en_US/fbevents.js'
const listeners = new Set()
let config = null // null: not known yet or not connected
let started = false
let pixel = ''
let waiting = []
let outbox = []
let timer
let patience = 0
let blocked = false
let click = null // Meta's click id from this visit's address, kept in memory until the visitor allows it

const cookie = (name) => { try { return document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))?.[1] || '' } catch { return '' } }
const domain = () => (/(^|\.)taranatalks\.com$/.test(location.hostname) ? '; domain=.taranatalks.com' : '')
const setCookie = (name, value, days) => { document.cookie = `${name}=${value}; path=/; max-age=${days * 86400}; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}${domain()}` }

/** 'yes', 'no' or '' when the visitor has not chosen. A browser that asks not to be tracked counts as "no" until then. */
const choice = () => store.get('tt-ads') || (navigator.globalPrivacyControl ? 'no' : '')
const testing = () => Boolean(testCode())
const active = () => config && (testing() ? config.test : config.browser || config.server)
const allowed = () => active() && (choice() === 'yes' || (!choice() && !config.ask))

export const adState = () => ({ on: Boolean(active()), ask: config?.ask, choice: choice(), allowed: Boolean(allowed()) })
export const onAdState = (fn) => { listeners.add(fn); return () => listeners.delete(fn) }
const changed = () => listeners.forEach((fn) => fn())

export function chooseAds(value) {
  store.set('tt-ads', value)
  if (value === 'yes') { window.fbq?.('consent', 'grant'); begin() } else {
    window.fbq?.('consent', 'revoke')
    waiting = []; outbox = []
    setCookie('_fbp', '', 0); setCookie('_fbc', '', 0)
  }
  changed()
}

function loadPixel(id) {
  if (!id || pixel) return
  pixel = id
  if (!window.fbq) {
    const fbq = window.fbq = function (...args) { fbq.callMethod ? fbq.callMethod(...args) : fbq.queue.push(args) }
    Object.assign(fbq, { push: fbq, loaded: true, version: '2.0', queue: [] })
    window._fbq ??= fbq
    const el = Object.assign(document.createElement('script'), { async: true, src: SCRIPT, onerror: () => { blocked = true } })
    document.head.append(el)
  }
  window.fbq.disablePushState = true // this file reports each page itself
  window.fbq('set', 'autoConfig', false, id) // no automatic button or form events
  window.fbq('init', id, { external_id: visitor().id })
}

/** Keeps the ad click, in Meta's own format, once the visitor has allowed it. */
function keepClick() {
  if (!click || cookie('_fbc').endsWith(`.${click.id}`)) return
  setCookie('_fbc', `fb.1.${click.at}.${click.id}`, 90)
}

/** Meta's browser id, in Meta's own format. Its script keeps the one it finds, so both reports carry the same id even when that script is slow or blocked. */
function keepBrowser() {
  if (cookie('_fbp')) return
  setCookie('_fbp', `fb.1.${Date.now()}.${crypto.getRandomValues(new Uint32Array(1))[0]}${Math.floor(Math.random() * 1e8)}`, 90)
}

function begin() {
  if (!allowed()) return
  started = true
  keepClick()
  keepBrowser()
  loadPixel(testing() ? config.test_pixel : config.browser ? config.pixel : '')
  // Only the page being looked at when permission was given. Earlier pages were seen without it.
  const list = waiting.filter((e) => e.url === location.origin + location.pathname)
  waiting = []
  list.forEach(report)
}

function firePixel(name, data, id) { if (pixel) window.fbq('trackSingle', pixel, name, data, { eventID: id }) }

function report(e) {
  if (!started || !allowed()) { if (config === null || (active() && !choice())) waiting = [...waiting.slice(-19), e]; return }
  firePixel(e.name, e.data, e.id)
  outbox.push(e)
  clearTimeout(timer)
  patience = 3
  timer = setTimeout(whenReady, 1500) // by now Meta's own cookie exists
}
/** A slow connection gets a few more seconds, so the server event carries Meta's cookie too. */
function whenReady() {
  if (pixel && !blocked && !pixelWorks() && patience-- > 0) { timer = setTimeout(whenReady, 1500); return }
  flush()
}
function flush() {
  clearTimeout(timer)
  const events = outbox.splice(0, 20)
  if (!events.length || !allowed()) return
  const seen = pixelWorks()
  send('meta', { events: events.map(({ data, ...e }) => ({ ...e, pixel: seen })), visitor: visitor().id, test: testCode(), meta: metaIds() }, { keepalive: true }).catch(() => {})
}
/** False when an ad blocker stopped the Pixel. The server event then counts alone. */
const pixelWorks = () => Boolean(pixel && window.fbq?.callMethod)

let asked = false
function prepare() {
  if (asked || !shopEnabled || navigator.webdriver || isStaff()) return asked
  asked = true
  const id = new URLSearchParams(location.search).get('fbclid')
  if (id && /^[\w.-]{8,850}$/.test(id)) click = { id, at: Date.now() }
  addEventListener('pagehide', flush)
  const ask = () => fetch(`${supabaseUrl}/rest/v1/rpc/meta_public`, { method: 'POST', headers: { apikey: supabaseKey, 'content-type': 'application/json' }, body: '{}' })
    .then((r) => (r.ok ? r.json() : null)).catch(() => null)
    .then((c) => { config = c || false; if (!active() || choice() === 'no') waiting = []; begin(); changed() })
  if (window.requestIdleCallback) requestIdleCallback(ask, { timeout: 2000 }); else setTimeout(ask, 300)
  return true
}
const event = (name, data = {}, more = {}) => {
  if (!prepare()) return
  report({ id: uuid(), name, at: new Date().toISOString(), url: location.origin + location.pathname, data, ...more })
}
const about = (collection, item, price = item.price, currency = item.currency) => {
  const id = metaId(collection, item)
  return { content_type: 'product', content_ids: [id], content_name: item.title, contents: [{ id, quantity: 1 }], ...(price != null && { value: price, currency: currency || 'INR' }) }
}

export const metaPage = () => event('PageView')
export const metaSearch = (text) => event('Search', { search_string: text.slice(0, 100) }, { search: text })
/** The product page being shown. Most checkouts open from there. */
let viewed = null
export function metaView(collection, item) {
  const prices = (item.batches || []).map((b) => b.price).filter((p) => p != null)
  const data = about(collection, item, item.price ?? (prices.length ? Math.min(...prices) : null))
  viewed = { id: item.id, data }
  event('ViewContent', data, { product: item.id })
}

/** Sent with the checkout, so the server can use them when the payment is confirmed. Undefined without permission. */
export const metaIds = () => (started && allowed() ? { fbp: cookie('_fbp'), fbc: cookie('_fbc'), url: location.origin + location.pathname, pixel: pixelWorks() } : undefined)
/** The server sends these two as well, with the same ids. */
const bought = (item) => (viewed?.id === (item.classId || item.id) ? viewed.data : item.type ? about(item.type, item) : item.parent ? about('liveClasses', item.parent, item.price, item.currency) : {}) // from a card, such as a combo or a related product
export const metaCheckout = (item, order) => { if (started && allowed()) firePixel('InitiateCheckout', { ...bought(item), value: order.amount / 100, currency: order.currency }, `checkout_${order.order}`) }
const paid = new Set()
/** Only for an order the server has confirmed as paid. The server is told, so it never sends a late copy that Meta would count again. */
export function metaPurchase(item, order) {
  if (!started || !allowed() || !order?.order || paid.has(order.order)) return
  paid.add(order.order)
  const value = order.amount / 100
  const data = bought(item)
  firePixel('Purchase', { ...data, ...(data.contents && { contents: data.contents.map((c) => ({ ...c, item_price: value })) }), value, currency: order.currency, order_id: order.code }, `purchase_${order.order}`)
  if (pixelWorks()) fetch(`${supabaseUrl}/rest/v1/rpc/meta_bought`, { method: 'POST', keepalive: true, headers: { apikey: supabaseKey, 'content-type': 'application/json' }, body: JSON.stringify({ p_order: order.order }) }).catch(() => {})
}
export const metaLead = (item, key) => { if (started && allowed()) firePixel('Lead', bought(item), `lead_${key}`) }
