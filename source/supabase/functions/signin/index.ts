// TARANA TALKS: the "signin" function. Only the dashboard talks to this.
//   POST /signin/login    email and password, with the PIN or without
//   POST /signin/resume   a fresh one-hour access token for a sign-in that is still open
//   POST /signin/logout   ends the sign-in at once
//   POST /signin/probe    sets a harmless one-minute cookie and says whether it came back, asked before signing in with the PIN
// The refresh token never leaves the server. A browser holds one random key:
//   signed in with the PIN: in a cookie that scripts cannot read
//   signed in for one visit: in the page's memory (src/content/repositories/session.js)
// The database keeps only the SHA-256 of that key.

const env = (name: string) => Deno.env.get(name)?.trim() || ''
const DB = env('SUPABASE_URL')
const DB_KEY = env('SUPABASE_SERVICE_ROLE_KEY')
const ORIGINS = ['https://taranatalks.com', 'https://www.taranatalks.com', ...env('SIGNIN_TEST_ORIGIN').split(' ').filter(Boolean)]
const COOKIE = '__Host-tt-login'
const YEAR = 400 * 24 * 3600 // the longest a browser keeps a cookie; it starts again at every visit
const KEY = /^[A-Za-z0-9_-]{43}$/
const NO_MATCH = 'That email and password do not match. Check both and try again.'

class Problem extends Error {
  constructor(public status: number, message: string, public code = '') { super(message) }
}
const url64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
const sha = async (text: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((x) => x.toString(16).padStart(2, '0')).join('')
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const until = (s: any) => new Date((s.expires_at || Date.now() / 1000 + (s.expires_in || 3600)) * 1000).toISOString()

// The website and this server have different addresses, so the browser sends the cookie only with SameSite=None.
// What SameSite would guard against is stopped below: requests from any other website are refused.
const cookie = (name: string, value: string, age: number) => `${name}=${value}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=None; Partitioned`
const read = (req: Request, name: string) => (req.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1) || ''

async function db(name: string, args: Record<string, unknown>) {
  const res = await fetch(`${DB}/rest/v1/rpc/${name}`, {
    method: 'POST', headers: { apikey: DB_KEY, authorization: `Bearer ${DB_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify(args), signal: AbortSignal.timeout(8000),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${name}: ${res.status} ${text.slice(0, 200)}`)
  return text ? JSON.parse(text) : null
}
async function auth(grant: string, body: unknown) {
  const res = await fetch(`${DB}/auth/v1/token?grant_type=${grant}`, { method: 'POST', headers: { apikey: DB_KEY, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) })
  const data = await res.json().catch(() => ({}))
  if (res.ok && data.access_token) return data
  if (res.status === 429) throw new Problem(429, 'Too many attempts. Wait a few minutes, then try again.')
  if (res.status >= 500) throw new Error(`auth ${grant}: ${res.status}`)
  return null
}
const drop = (token: string) => fetch(`${DB}/auth/v1/logout?scope=local`, { method: 'POST', headers: { apikey: DB_KEY, authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) }).then((r) => r.body?.cancel()).catch(() => {})
const claims = (token: string) => JSON.parse(atob(token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')))

type Out = { body: unknown; cookies?: string[] }
const routes: Record<string, (req: Request, p: any) => Promise<Out>> = {
  async login(req, p) {
    const { email, password } = p
    const pin = typeof p.pin === 'string' ? p.pin.trim() : ''
    const keep = Boolean(pin) && p.cookies === true // a browser that refuses cookies gets one visit, PIN or not
    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password || email.length > 200 || password.length > 200 || pin.length > 60) throw new Problem(400, NO_MATCH)
    const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown'
    if (!await db('shop_rate', { p_key: `signin:${(await sha(DB_KEY + ip)).slice(0, 24)}`, p_max: 15, p_seconds: 900 })) throw new Problem(429, 'Too many attempts. Wait 15 minutes, then try again.')
    const s = await auth('password', { email: email.trim(), password })
    if (!s) throw new Problem(401, NO_MATCH)
    const key = url64(crypto.getRandomValues(new Uint8Array(32)))
    let state = ''
    try {
      state = await db('signin_open', { p_session: claims(s.access_token).session_id, p_user: s.user.id, p_pin: pin, p_permanent: keep, p_key: await sha(key), p_refresh: s.refresh_token, p_access: s.access_token, p_until: until(s), p_agent: req.headers.get('user-agent') || '' })
    } finally { if (state !== 'ok') await drop(s.access_token) }
    if (state === 'wrong-pin') throw new Problem(403, 'The Permanent Login PIN is not correct, so you were not signed in. Correct it, or leave it empty to sign in for this visit only.', 'pin')
    if (state === 'locked') throw new Problem(429, 'Too many PIN attempts. Wait 15 minutes, or leave the PIN empty to sign in for this visit only.', 'pin')
    if (state !== 'ok') throw new Problem(401, NO_MATCH) // same words as a wrong password, so outsiders learn nothing
    const old = read(req, COOKIE)
    if (KEY.test(old)) await db('signin_close', { p_key: await sha(old) })
    const body = { access: s.access_token, until: until(s), email: s.user.email, permanent: keep }
    return keep ? { body, cookies: [cookie(COOKIE, key, YEAR)] } : { body: { ...body, visit: key }, cookies: [cookie(COOKIE, '', 0)] }
  },

  async resume(req, p) {
    const permanent = !p.visit
    const key = permanent ? read(req, COOKIE) : p.visit
    if (typeof key !== 'string' || !KEY.test(key)) return { body: { signedIn: false } }
    const hash = await sha(key)
    const gone: Out = { body: { signedIn: false }, cookies: permanent ? [cookie(COOKIE, '', 0)] : [] }
    for (let i = 0; i < 16; i++) {
      const s = await db('signin_resume', { p_key: hash, p_permanent: permanent })
      if (s.state === 'none') return gone
      if (s.state === 'wait') { await wait(700); continue }
      if (s.state === 'refresh') {
        const n = await auth('refresh_token', { refresh_token: s.refresh })
        if (!n) { await db('signin_close', { p_key: hash }); return gone }
        await db('signin_refreshed', { p_key: hash, p_refresh: n.refresh_token, p_access: n.access_token, p_until: until(n) })
        s.access = n.access_token; s.until = until(n)
      }
      return { body: { signedIn: true, access: s.access, until: s.until, email: s.email, permanent }, cookies: permanent ? [cookie(COOKIE, key, YEAR)] : [] }
    }
    throw new Problem(503, 'The server is busy. Try again in a moment.')
  },

  async logout(req, p) {
    for (const key of new Set([read(req, COOKIE), p.visit])) if (typeof key === 'string' && KEY.test(key)) await db('signin_close', { p_key: await sha(key) })
    return { body: { signedIn: false }, cookies: [cookie(COOKIE, '', 0)] }
  },

  probe: async (req) => ({ body: { seen: read(req, '__Host-tt-probe') === '1' }, cookies: [cookie('__Host-tt-probe', '1', 60)] }),
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin') || ''
  const headers = new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store', vary: 'Origin' })
  const known = ORIGINS.includes(origin)
  if (known) {
    headers.set('access-control-allow-origin', origin)
    headers.set('access-control-allow-credentials', 'true')
    headers.set('access-control-allow-headers', 'content-type')
    headers.set('access-control-allow-methods', 'POST')
    headers.set('access-control-max-age', '86400')
  }
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  const name = new URL(req.url).pathname.split('/').filter(Boolean).pop() || ''
  const route = Object.hasOwn(routes, name) ? routes[name] : null
  try {
    if (!known) throw new Problem(403, 'Not allowed.')
    if (!route || req.method !== 'POST' || !/^application\/json/.test(req.headers.get('content-type') || '')) throw new Problem(404, 'Not found.')
    const text = await req.text()
    let p: unknown = null
    try { p = text.length < 4000 ? JSON.parse(text || '{}') : null } catch { /* refused below */ }
    if (!p || typeof p !== 'object') throw new Problem(400, 'Check your details and try again.')
    const out = await route(req, p)
    for (const c of out.cookies || []) headers.append('set-cookie', c)
    return new Response(JSON.stringify(out.body), { headers })
  } catch (error) {
    if (error instanceof Problem) return new Response(JSON.stringify({ error: error.message, code: error.code }), { status: error.status, headers })
    console.error(name, String((error as Error)?.message || error)) // never the request, which holds the password
    return new Response(JSON.stringify({ error: 'Something went wrong on our side. Try again in a moment.' }), { status: 500, headers })
  }
})
