/**
 * WHO IS SIGNED IN TO THE DASHBOARD
 * The server (supabase/functions/signin) checks the password and the PIN, and keeps the long-lived tokens.
 * This page holds only an access token of at most one hour, in memory. Nothing that signs anyone in is put in localStorage.
 *
 * With the PIN: the browser keeps a cookie that no script can read, until Log out.
 * Without it: the key to this visit is in the memory of the open dashboard tabs. It is written to the tab's own
 *   storage only while the page reloads, and is refused if any time has passed since, so a browser that was
 *   closed and brought back with its old tabs has to sign in again.
 */
import { markStaff } from '../../utils/shop.js'
import { supabaseUrl } from './config.js'

const VISIT = 'tt-visit'
const OFFLINE = 'The server could not be reached. Check your connection and try again.'
const clock = () => Date.now()
const ended = new Set()
let now = null // { access, until, email, permanent, visit }
let busy = null

async function call(name, body = {}) {
  let res
  try {
    res = await fetch(`${supabaseUrl}/functions/v1/signin/${name}`, { method: 'POST', credentials: 'include', cache: 'no-store', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  } catch { throw new Error(OFFLINE) }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(data.error || OFFLINE), { code: data.code })
  return data
}

/** The key left by this same tab a moment ago, if this page is a reload of it. Read once. */
function reloaded() {
  try {
    const left = JSON.parse(sessionStorage.getItem(VISIT))
    sessionStorage.removeItem(VISIT)
    const opened = clock() - performance.now()
    return left && opened <= left.at + 400 && clock() - left.at < 600000 ? left.key : null
  } catch { return null }
}
let key = reloaded()
window.addEventListener('pagehide', () => { try { if (now?.visit) sessionStorage.setItem(VISIT, JSON.stringify({ key: now.visit, at: clock() })) } catch { /* no storage: sign in again */ } })

// Dashboard tabs that are open together share one visit, and one Log out.
const tabs = typeof BroadcastChannel === 'function' ? new BroadcastChannel('tt-dashboard') : null
let answer = () => {}
tabs?.addEventListener('message', ({ data }) => {
  if (data?.ask && now?.visit) tabs.postMessage({ visit: now.visit })
  if (data?.visit) answer(data.visit)
  if (data?.out && now) forget()
})
const askTabs = () => (tabs ? new Promise((done) => { answer = done; tabs.postMessage({ ask: true }); setTimeout(() => done(null), 250) }) : null)

function forget() {
  now = null
  key = null
  try { sessionStorage.removeItem(VISIT) } catch { /* nothing stored */ }
  markStaff(0)
  ended.forEach((fn) => fn())
}
function keep(data) {
  now = { access: data.access, until: Date.parse(data.until), email: data.email, permanent: data.permanent, visit: data.visit || now?.visit || null }
  if (now.permanent) now.visit = null
  markStaff(clock() + (now.permanent ? 400 * 24 : 12) * 3600000)
  return { email: now.email, permanent: now.permanent }
}

/** Asks the server whether this sign-in is still open. */
function renew() {
  busy ||= call('resume', now?.visit ? { visit: now.visit } : {}).then((data) => {
    if (data.signedIn) return keep(data)
    if (now) forget()
    return null
  }).finally(() => { busy = null })
  return busy
}

export const session = {
  /** On opening the dashboard. Returns the person, or null when a sign-in is needed. */
  async start() {
    if (now) return renew()
    const visit = key || await askTabs()
    key = null
    if (visit) {
      const data = await call('resume', { visit })
      if (data.signedIn) return keep({ ...data, visit })
    }
    return renew()
  },
  async signIn(email, password, pin) {
    // Some browsers refuse the cookie. Better to say so now than when the browser is next opened.
    const cookies = Boolean(pin) && (await call('probe')) && (await call('probe')).seen
    const user = keep(await call('login', { email, password, pin, cookies }))
    if (pin && !user.permanent) user.warning = 'This browser does not keep secure cookies, so you are signed in for this visit only. The usual reason is a private window or blocked cookies.'
    return user
  },
  /** Ends it on the server first. If that fails nobody is told they are signed out. */
  async signOut() {
    await call('logout', now?.visit ? { visit: now.visit } : {})
    tabs?.postMessage({ out: true })
    forget()
  },
  /** When the page is looked at again: was it ended elsewhere, or is its time over? */
  check: async () => { if (now) await renew() },
  /** For every request to the database. Never falls back to being a visitor: that would show a catalogue without its drafts. */
  async token() {
    if (now && now.until - clock() < 60000) await renew()
    if (!now) throw new Error('Your session has ended. Sign in again.')
    return now.access
  },
  onEnded(fn) { ended.add(fn); return () => ended.delete(fn) },
}
