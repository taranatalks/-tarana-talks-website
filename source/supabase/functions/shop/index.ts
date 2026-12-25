// TARANA TALKS: the "shop" function. The website, Razorpay and the Google Sheet all talk to this.
//   POST /shop/track      page views and purchase clicks from the website
//   POST /shop/checkout   saves the customer, looks up the real price, opens a Razorpay order
//   POST /shop/progress   the checkout window opened or closed
//   POST /shop/verify     checks a payment after checkout, with Razorpay itself
//   POST /shop/webhook    signed payment notices from Razorpay
//   POST /shop/sync       the Google Sheet, using its own key
//   POST /shop/review     saves a customer review and says where its photos and video may be sent
//   POST /shop/review-done  the files have arrived, so the review waits for approval
//   POST /shop/check      runs every 10 minutes: finds missed payments and abandoned checkouts
// Secrets live in Supabase > Edge Functions > Secrets, never in this file.

const env = (name: string) => Deno.env.get(name)?.trim() || ''
const DB = env('SUPABASE_URL')
const DB_KEY = env('SUPABASE_SERVICE_ROLE_KEY')
const RAZORPAY = env('RAZORPAY_API') || 'https://api.razorpay.com/v1'
const ORIGINS = ['https://taranatalks.com', 'https://www.taranatalks.com']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

class Problem extends Error {
  constructor(public status: number, message: string) { super(message) }
}
const keys = (test: boolean) => {
  const kind = test ? 'TEST' : 'LIVE'
  return { id: env(`RAZORPAY_${kind}_KEY_ID`), secret: env(`RAZORPAY_${kind}_KEY_SECRET`) }
}
const hasKeys = (test: boolean) => {
  const k = keys(test)
  return k.id.startsWith(test ? 'rzp_test_' : 'rzp_live_') && Boolean(k.secret)
}

async function db(name: string, args: Record<string, unknown> = {}) {
  const res = await fetch(`${DB}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: DB_KEY, authorization: `Bearer ${DB_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(8000),
  })
  const text = await res.text()
  const data = text ? JSON.parse(text) : null
  if (res.ok) return data
  if (data?.code === 'P0400') throw new Problem(400, 'Check your details and try again.')
  if (data?.code === 'P0404') throw new Problem(404, 'This product is no longer available.')
  throw new Error(`${name}: ${data?.code} ${data?.message}`)
}
const report = (area: string, error: unknown) => {
  console.error(area, error)
  return db('shop_error', { p_area: area, p_message: String((error as Error)?.message || error) }).catch(() => {})
}

async function razorpay(path: string, test: boolean, body?: unknown, attempt = 1): Promise<any> {
  const k = keys(test)
  let res: Response
  try {
    res = await fetch(RAZORPAY + path, {
      method: body ? 'POST' : 'GET',
      headers: { authorization: 'Basic ' + btoa(`${k.id}:${k.secret}`), 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(7000),
    })
  } catch (error) {
    if (attempt < 2) return razorpay(path, test, body, attempt + 1)
    throw error
  }
  if ((res.status === 429 || res.status >= 500) && attempt < 3) {
    await new Promise((done) => setTimeout(done, 900 * attempt))
    return razorpay(path, test, body, attempt + 1)
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`Razorpay ${res.status}: ${data?.error?.description || 'request refused'}`)
  return data
}

const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')
const sha = async (text: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
async function signature(secret: string, text: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text)))
}
function same(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

const when = (seconds: number) => new Date(seconds * 1000).toISOString()
// Only what the business record needs. Card numbers, UPI ids and bank details are never kept.
const paymentOf = (p: any) => ({
  id: p.id, order: p.order_id, amount: p.amount / 100, currency: p.currency, method: p.method,
  // An uncaptured payment that Razorpay sent back was never a sale.
  status: p.status === 'refunded' ? (p.captured ? 'captured' : 'failed') : p.status,
  error: p.error_description || null, fee: p.fee == null ? null : p.fee / 100, at: when(p.created_at),
})
const refundOf = (r: any) => ({ id: r.id, payment: r.payment_id, amount: r.amount / 100, at: when(r.created_at) })

async function refresh(order: { razorpay: string; test: boolean }) {
  const list = await razorpay(`/orders/${order.razorpay}/payments`, order.test)
  let status = ''
  // Razorpay normally collects the money by itself. If a payment is only held, collect it here,
  // unless this order is already paid.
  const held = list.items.find((p: any) => p.status === 'authorized')
  if (held && !list.items.some((p: any) => p.captured)) {
    try { Object.assign(held, await razorpay(`/payments/${held.id}/capture`, order.test, { amount: held.amount, currency: held.currency })) } catch (error) { await report('collecting a held payment', error) }
  }
  for (const p of list.items.sort((a: any, b: any) => a.created_at - b.created_at)) status = await db('shop_payment', { p: paymentOf(p) })
  // A bank or app was chosen, but Razorpay has not heard back from it.
  return { status, unfinished: status === 'initiated' && list.items.some((p: any) => p.status === 'created') }
}

// Review photos and videos pass through a private bucket on their way to Google Drive.
const INBOX = 'review-inbox'
async function storage(method: string, path: string, body?: unknown) {
  const res = await fetch(`${DB}/storage/v1/object/${path}`, {
    method, headers: { apikey: DB_KEY, authorization: `Bearer ${DB_KEY}`, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(8000),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`Storage ${res.status}: ${data?.message || 'request refused'}`)
  return data
}
/** Deletes copies that are already in Google Drive, or were never finished. */
async function clearInbox() {
  const paths = await db('shop_review_leftovers')
  if (!paths.length) return
  await storage('DELETE', INBOX, { prefixes: paths })
  await db('shop_review_cleared', { p_paths: paths })
}

async function limit(req: Request, name: string, max: number, seconds: number, salt: string) {
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown'
  const ok = await db('shop_rate', { p_key: `${name}:${(await sha(salt + ip)).slice(0, 24)}`, p_max: max, p_seconds: seconds })
  if (!ok) throw new Problem(429, 'Too many attempts. Wait a few minutes, then try again.')
}

async function read(req: Request, max: number) {
  const text = await req.text()
  if (text.length > max) throw new Problem(413, 'That request is too large.')
  return text
}
const parse = (text: string) => {
  try { const v = JSON.parse(text); if (v && typeof v === 'object') return v } catch { /* below */ }
  throw new Problem(400, 'That request could not be read.')
}

const routes: Record<string, (req: Request) => Promise<unknown>> = {
  async track(req) {
    const body = parse(await read(req, 40000))
    const settings = await db('shop_settings')
    await limit(req, 'track', 240, 600, settings.cron_token)
    const events = (Array.isArray(body.events) ? body.events : []).slice(0, 50)
      .filter((e: any) => UUID.test(e?.id) && UUID.test(e?.visitor) && UUID.test(e?.product) && !Number.isNaN(Date.parse(e?.at)))
    if (events.length) await db('shop_track', { p: events, p_test: same(String(body.test || ''), settings.test_code) })
    return { ok: true }
  },

  async checkout(req) {
    const b = parse(await read(req, 10000))
    const settings = await db('shop_settings')
    await limit(req, 'checkout', 12, 600, settings.cron_token)
    if (b.website) return { status: 'saved' } // a hidden field that only bots fill in
    const phone = String(b.phone || '').replace(/[^\d+]/g, '')
    const digits = phone.replace(/\D/g, '').replace(/^0+/, '')
    const full = phone.startsWith('+') ? digits : digits.length === 10 ? `91${digits}` : digits
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(b.email || '').trim())) throw new Problem(400, 'Enter a valid email address.')
    if (full.length < 10 || full.length > 15) throw new Problem(400, 'Enter a valid phone number.')
    if (String(b.name || '').trim().length < 2) throw new Problem(400, 'Enter your name.')
    if (b.consent !== true) throw new Problem(400, 'Please agree so that we can process your order.')
    if (!UUID.test(b.key) || !(UUID.test(b.product) || UUID.test(b.batch))) throw new Problem(400, 'Reload the page and try again.')

    const test = same(String(b.test || ''), settings.test_code)
    const pay = test ? hasKeys(true) : settings.live_enabled === 'true' && hasKeys(false)
    const from = b.from && typeof b.from === 'object' ? b.from : {}
    const { order } = await db('shop_checkout', {
      p: { key: b.key, name: String(b.name), email: String(b.email), phone: `+${full}`, consent: true, from,
        product: UUID.test(b.product) ? b.product : null, batch: UUID.test(b.batch) ? b.batch : null,
        visitor: UUID.test(b.visitor) ? b.visitor : null, first_visit: Number.isNaN(Date.parse(b.first_visit)) ? null : b.first_visit },
      p_test: test, p_pay: pay,
    })
    if (!order) return { status: 'saved' }
    if (order.paid_at) return { status: 'successful', order: order.id }
    let id = order.razorpay_order_id
    if (!id) {
      try {
        const created = await razorpay('/orders', order.test, {
          amount: Math.round(order.amount * 100), currency: order.currency, receipt: order.code,
          notes: { order: order.code, product: order.product_title.slice(0, 200), website: 'taranatalks.com' },
        })
        id = await db('shop_attach', { p_order: order.id, p_razorpay: created.id })
      } catch (error) {
        await report('starting a payment', error)
        throw new Problem(502, 'The payment could not be started. Your details are saved. Try again, or message us on WhatsApp.')
      }
    }
    return { status: 'ready', order: order.id, code: order.code, title: order.product_title, key: keys(order.test).id, razorpay: id,
      amount: Math.round(order.amount * 100), currency: order.currency, name: order.customer_name, email: order.customer_email, phone: order.customer_phone, test: order.test }
  },

  async progress(req) {
    const b = parse(await read(req, 2000))
    const settings = await db('shop_settings')
    await limit(req, 'progress', 60, 600, settings.cron_token)
    if (UUID.test(b.order)) await db('shop_checkout_event', { p_order: b.order, p_type: b.type === 'opened' ? 'checkout_opened' : 'checkout_closed' })
    return { ok: true }
  },

  async verify(req) {
    const b = parse(await read(req, 2000))
    const settings = await db('shop_settings')
    await limit(req, 'verify', 40, 600, settings.cron_token)
    if (!UUID.test(b.order)) throw new Problem(400, 'That order was not found.')
    const order = await db('shop_order', { p_order: b.order })
    if (!order?.razorpay_order_id) throw new Problem(404, 'That order was not found.')
    let signed = false
    if (b.payment) {
      // The order id comes from our record, not from the browser.
      signed = same(await signature(keys(order.test).secret, `${order.razorpay_order_id}|${b.payment}`), String(b.signature || ''))
      if (!signed) { await report('payment signature', `Did not match for ${order.code}`); throw new Problem(400, 'This payment could not be confirmed. Message us and we will check it.') }
    }
    try {
      const now = await refresh({ razorpay: order.razorpay_order_id, test: order.test })
      return { status: now.status || order.status, code: order.code, unfinished: now.unfinished }
    } catch (error) {
      await report('checking a payment', error)
      return { status: signed ? 'pending' : order.status, code: order.code } // the webhook or the next check settles it
    }
  },

  async webhook(req) {
    const raw = await read(req, 300000)
    const given = req.headers.get('x-razorpay-signature') || ''
    const secret = env('RAZORPAY_WEBHOOK_SECRET')
    if (!secret || !same(await signature(secret, raw), given)) throw new Problem(401, 'Signature did not match.')
    const event = parse(raw)
    const payment = event.payload?.payment?.entity
    const refund = event.event?.startsWith('refund.') && event.payload?.refund?.entity
    const useful = refund ? event.event === 'refund.processed' : Boolean(payment?.order_id)
    const id = req.headers.get('x-razorpay-event-id') || await sha(raw)
    return { result: await db('shop_webhook', { p_id: id, p_type: String(event.event || ''),
      p_payment: useful && payment ? paymentOf(payment) : null, p_refund: useful && refund ? refundOf(refund) : null }) }
  },

  async review(req) {
    const b = parse(await read(req, 12000))
    const settings = await db('shop_settings')
    await limit(req, 'review', 8, 3600, settings.cron_token)
    if (b.website) return { done: true } // a hidden field that only bots fill in
    if (!UUID.test(b.id) || !UUID.test(b.product)) throw new Problem(400, 'Reload the page and try again.')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(b.email || '').trim())) throw new Problem(400, 'Enter a valid email address.')
    if (![1, 2, 3, 4, 5].includes(b.rating)) throw new Problem(400, 'Choose a star rating.')
    if (b.consent !== true) throw new Problem(400, 'Please agree, so that we may show your review.')
    const files = (Array.isArray(b.media) ? b.media : []).slice(0, 5).map((m: any) => ({ mime: String(m?.mime), bytes: Math.round(Number(m?.bytes)) || 0 }))
    const made = await db('shop_review_start', { p: { id: b.id, product: b.product, name: String(b.name || ''), place: String(b.place || ''), email: String(b.email), rating: b.rating, body: String(b.body || ''), media: files } })
    if (made.done) return { done: true }
    const uploads = []
    for (const m of made.media) uploads.push(`${DB}/storage/v1${(await storage('POST', `upload/sign/${INBOX}/${m.path}`, {})).url}`)
    return { done: false, full: made.full, uploads }
  },

  async 'review-done'(req) {
    const b = parse(await read(req, 2000))
    const settings = await db('shop_settings')
    await limit(req, 'review-done', 20, 3600, settings.cron_token)
    if (!UUID.test(b.id) || !(await db('shop_review_done', { p_review: b.id }))) throw new Problem(404, 'That review was not found. Please send it again.')
    return { done: true }
  },

  async sync(req) {
    const settings = await db('shop_settings')
    if (!same(await sha(req.headers.get('x-sheets-key') || ''), settings.sheets_key_hash || '')) throw new Problem(401, 'This key is not valid. Create a new one in the dashboard.')
    const b = parse(await read(req, 5000000))
    if (typeof b.sheet_url === 'string' && b.sheet_url.startsWith('https://docs.google.com/')) await db('shop_set', { p_key: 'sheet_url', p_value: b.sheet_url.slice(0, 300) })
    const since = b.since || '2020-01-01'
    const data = await db('shop_sync', { p_since: since, p_push: b.push || {} })
    // Only a script that knows about reviews (version 4) is given them. A problem here never holds up the sales records.
    if (Number(b.push?.version) >= 4) {
      try {
        const { problems, ...rest } = await db('shop_review_sync', { p_since: since, p_push: b.push || {} })
        for (const f of rest.store) f.url = `${DB}/storage/v1${(await storage('POST', `sign/${INBOX}/${f.path}`, { expiresIn: 900 })).signedURL}`
        data.problems = [...data.problems, ...problems]
        data.reviews = rest
        await clearInbox()
      } catch (error) { await report('reviews', error) }
    }
    return data
  },

  async check(req) {
    const settings = await db('shop_settings')
    if (!same(req.headers.get('x-cron-token') || '', settings.cron_token)) throw new Problem(401, 'Not allowed.')
    await db('shop_set', { p_key: 'keys_seen', p_value: JSON.stringify({ test: hasKeys(true), live: hasKeys(false), webhook: Boolean(env('RAZORPAY_WEBHOOK_SECRET')) }) })
    try { await clearInbox() } catch (error) { await report('review files', error) }
    const checked: string[] = []
    for (const o of await db('shop_unfinished')) {
      if (!hasKeys(o.test)) continue
      try { await refresh(o); checked.push(o.id) } catch (error) { await report('checking a payment', error) }
    }
    for (const test of [true, false]) {
      if (!hasKeys(test)) continue
      try {
        const list = await razorpay(`/refunds?count=100&from=${Math.floor(Date.now() / 1000) - 3 * 86400}`, test)
        for (const r of list.items) if (r.status === 'processed') await db('shop_refund', { p: refundOf(r) })
      } catch (error) { if (!/^Error: Razorpay 429/.test(String(error))) await report('checking refunds', error) } // busy: the next run catches up
    }
    return { checked: checked.length, abandoned: await db('shop_abandon', { p_checked: checked }) }
  },
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin') || ''
  const headers: Record<string, string> = { 'content-type': 'application/json', 'cache-control': 'no-store', vary: 'Origin' }
  if (ORIGINS.includes(origin) || /^http:\/\/localhost:\d+$/.test(origin)) {
    headers['access-control-allow-origin'] = origin
    headers['access-control-allow-headers'] = 'content-type'
    headers['access-control-allow-methods'] = 'POST'
    headers['access-control-max-age'] = '86400'
  }
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  const name = new URL(req.url).pathname.split('/').filter(Boolean).pop() || ''
  const route = Object.hasOwn(routes, name) ? routes[name] : null
  try {
    if (!route || req.method !== 'POST') throw new Problem(404, 'Not found.')
    return new Response(JSON.stringify(await route(req)), { headers })
  } catch (error) {
    if (error instanceof Problem) return new Response(JSON.stringify({ error: error.message }), { status: error.status, headers })
    await report(name, error)
    return new Response(JSON.stringify({ error: 'Something went wrong on our side. Try again in a moment.' }), { status: 500, headers })
  }
})
