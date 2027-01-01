/**
 * Keeps the website's own files on the visitor's device, so a second visit does not wait for the server.
 * Only finished pages and files that are the same for everybody are kept. Never: the dashboard, anything from the
 * database, payments, or any other address. Prices on a kept page are refreshed by the page itself, as always.
 * To switch it off for everyone, replace this file with:  self.registration.unregister()
 */
const KEEP = 'tt-1'
const DAY = 864e5
const PAGE_LIFE = 3 * DAY // a page older than this is asked for afresh before it is shown
const MOST = 260
const own = (url) => url.origin === self.location.origin
const isFile = (url) => own(url) && url.pathname.startsWith('/assets/') && !/\.(mp4|webm|pdf)$/.test(url.pathname)
const isPage = (url) => own(url) && !/^\/admin(\/|$)/.test(url.pathname) && !/\.\w+$/.test(url.pathname)
/** One page, one entry: the address without ?utm, ?fbclid and the like, always ending in a slash. */
const pageKey = (url) => url.origin + url.pathname.replace(/\/*$/, '/')
/** Files whose name changes when their content does. They never need to be asked for again. */
const fixed = (path) => /-[\w-]{8}\.(js|mjs|css|woff2)$/.test(path) || /\/[0-9a-f]{8}-[0-9a-f-]{27}-\d+\.avif$/.test(path)
const age = (res) => Date.now() - Number(res.headers.get('x-kept') || 0)

async function keep(key, res) {
  if (res.status !== 200 || res.type !== 'basic' || res.redirected) return
  const headers = new Headers(res.headers)
  headers.set('x-kept', Date.now())
  for (const h of ['content-encoding', 'content-length']) headers.delete(h) // what is kept is already unpacked
  const cache = await caches.open(KEEP)
  await cache.put(key, new Response(await res.blob(), { status: 200, headers }))
}
async function tidy() {
  const cache = await caches.open(KEEP)
  const keys = await cache.keys()
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MOST)).map((k) => cache.delete(k))) // the oldest come first
}
/** The files a fresh page names, so a new version of the site is complete before it is shown. */
async function keepPage(key, res) {
  const html = await res.clone().text()
  const cache = await caches.open(KEEP)
  const files = [...new Set([...html.matchAll(/(?:href|src)="(\/assets\/[\w./-]+\.(?:js|css|woff2))"/g)].map((m) => m[1]))]
  await Promise.all(files.map(async (f) => { if (!await cache.match(f)) await keep(f, await fetch(f)) }))
  await keep(key, res)
  await tidy()
}

async function file(event, url) {
  const key = url.origin + url.pathname
  const cache = await caches.open(KEEP)
  const kept = await cache.match(key)
  const ask = (init) => fetch(event.request, init).then((res) => { const copy = res.clone(); event.waitUntil(keep(key, copy).catch(() => {})); return res })
  if (!kept) return ask()
  if (!fixed(url.pathname) && age(kept) > DAY) event.waitUntil(ask({ cache: 'no-cache' }).catch(() => {}))
  return kept
}
async function page(event, url) {
  const key = pageKey(url)
  const kept = await (await caches.open(KEEP)).match(key)
  const ask = async (request = event.request, init) => {
    const res = await fetch(request, init)
    if (res.status === 200) { const copy = res.clone(); event.waitUntil(keepPage(key, copy).catch(() => {})) }
    return res
  }
  // A reload by hand always gets the newest page.
  if (!kept || age(kept) > PAGE_LIFE || event.request.cache === 'reload' || event.request.cache === 'no-cache') return ask().catch((e) => { if (kept) return kept; throw e })
  event.waitUntil(ask(key, { cache: 'no-cache' }).catch(() => {})) // past the browser's own ten-minute store, so an update is never missed
  return kept
}

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('tt-') && name !== KEEP) await caches.delete(name)
  await self.clients.claim()
})()))
self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || request.headers.has('range')) return
  const url = new URL(request.url)
  if (request.mode === 'navigate') { if (isPage(url)) event.respondWith(page(event, url)) } else if (isFile(url)) event.respondWith(file(event, url))
})
// What the first visit had already loaded before this was ready. It comes out of the browser's own store, not over the network.
self.addEventListener('message', (event) => {
  if (!Array.isArray(event.data?.keep)) return
  event.waitUntil((async () => {
    const cache = await caches.open(KEEP)
    for (const address of event.data.keep.slice(0, 120)) {
      try {
        const url = new URL(address)
        const ofPage = isPage(url)
        if (!ofPage && !isFile(url)) continue
        const key = ofPage ? pageKey(url) : url.origin + url.pathname
        if (!await cache.match(key)) await (ofPage ? keepPage : keep)(key, await fetch(key, { cache: 'force-cache' }))
      } catch { /* next one */ }
    }
  })())
})
