/**
 * Runs after `vite build`. Writes one finished HTML file per page: the page itself, so it shows before any
 * script has loaded, and its own title, description and social preview, so shared links and search engines see the right details, and
 * direct links work on any static host. Also writes robots.txt, and sitemap.xml once site.url is set.
 *
 * With a backend connected it reads the published products from there. A product added
 * later still opens (through 404.html), and gets its own file at the next build.
 */
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build, loadEnv } from 'vite'
import { makeCopies } from './make-images.mjs'
import { firstStyles } from './first-styles.mjs'
import { pagesFor, metaFor, slash } from '../src/utils/seo.js'
import { resolveContent } from '../src/content/resolve.js'
import { fetchPublished } from '../src/content/repositories/publicApi.js'
import { emptyContent } from '../src/content/model.js'
import { site } from '../src/data/site.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const env = loadEnv('production', root, 'VITE_')
const url = (env.VITE_SUPABASE_URL || '').replace(/\/+$/, '')
// CONTENT_FILE: a saved copy of the catalogue, to build without a connection while developing.
const raw = { ...emptyContent(), ...(process.env.CONTENT_FILE ? JSON.parse(await readFile(process.env.CONTENT_FILE, 'utf8')) : url && env.VITE_SUPABASE_PUBLISHABLE_KEY
  ? await fetchPublished(url, env.VITE_SUPABASE_PUBLISHABLE_KEY)
  : JSON.parse(await readFile(new URL('../src/content/seed.json', import.meta.url), 'utf8'))) }
const content = resolveContent(raw)
const pages = pagesFor(content)
const routes = Object.keys(pages)

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
// Visitors see the catalogue at once from this copy, then the live one replaces it.
const trimmed = { ...raw, media: raw.media.map(({ id, url, alt, width, height }) => ({ id, url, alt, width, height })) }
const copies = await makeCopies(dist, raw.media)
const builtAt = Date.now()
const copy = JSON.stringify({ builtAt, content: trimmed, copies }).replace(/</g, '\\u003c')
const template = (await readFile(join(dist, 'index.html'), 'utf8')).replace('</body>', () => `  <script id="tt-content" type="application/json">${copy}</script>\n  </body>`)

// A tap on a button before the script has arrived is kept, and carried out the moment the page is live.
const tap = `<script>addEventListener('click',function(e){if(document.documentElement.classList.contains('is-ready'))return;var b=e.target.closest&&e.target.closest('#root button');if(b){window.ttTap=b;b.setAttribute('aria-busy','true')}},true)</script>`

// The same code that runs in the browser, built once more to draw the pages here.
const ssr = join(root, 'node_modules/.pages')
await build({ root, logLevel: 'error', build: { ssr: 'src/entry-server.jsx', outDir: ssr, emptyOutDir: true, copyPublicDir: false } })
const { draw, allReady } = await import(pathToFileURL(join(ssr, 'entry-server.js')))
await allReady()
await rm(ssr, { recursive: true, force: true })
// The small files every first screen needs. The stylesheet would only ask for them later.
const files = await readdir(join(dist, 'assets'))
const font = (name) => files.find((f) => f.startsWith(`${name}-`) && f.endsWith('.woff2'))
// What can be seen goes first, and the script after that.
const early = [font('inter')].filter(Boolean).map((f) => `<link rel="preload" as="font" type="font/woff2" href="/assets/${f}" crossorigin />`).concat('<link rel="preload" as="image" type="image/webp" href="/assets/texture/sand-light-small.webp" media="(max-width: 760px)" />').join('\n    ')

// The files behind each page, asked for together with the script instead of after it.
const manifest = JSON.parse(await readFile(join(dist, '.vite/manifest.json'), 'utf8'))
await rm(join(dist, '.vite'), { recursive: true })
const entry = Object.values(manifest).find((f) => f.isEntry)
const pageFile = { '': 'HomePage', ebooks: 'EbooksPage', courses: 'CoursesPage', 'live-classes': 'LiveClassesPage', combos: 'CombosPage', 'become-a-partner': 'PartnerPage', founder: 'FounderPage', about: 'AboutPage', contact: 'ContactPage', 'verify-certificate': 'VerifyPage' }
function scripts(path) {
  const [, first, second] = path.split('/')
  const start = manifest[`src/pages/${second ? 'DetailPages' : pageFile[first] || 'LegalPage'}.jsx`]
  if (!start) throw new Error(`No file is known for the page ${path}`)
  const found = new Set()
  const add = (f) => { if (f === entry || found.has(f.file)) return; found.add(f.file); (f.imports || []).forEach((k) => add(manifest[k])) }
  add(start)
  return [...found].map((f) => `<link rel="modulepreload" fetchpriority="low" crossorigin href="/${f}" />`).join('\n    ')
}
const sheet = await readFile(join(dist, entry.css[0]), 'utf8')

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

/** Facts for search engines. Prices are left out, because offers change between two builds. */
function facts(path, m) {
  const org = { '@type': 'Organization', '@id': `${site.url}/#organization`, name: site.name, url: `${site.url}/`, logo: `${site.url}/apple-touch-icon.png`, email: site.contact.email, telephone: site.contact.phone.replace(/\s/g, '') }
  if (path === '/') return [org, { '@type': 'WebSite', name: site.name, url: `${site.url}/`, publisher: { '@id': org['@id'] } }]
  const [, base, slug, batch] = path.split('/')
  const lists = { ebooks: ['Music eBooks', content.ebooks], courses: ['Online music courses', content.courses], 'live-classes': ['Live music classes', content.liveClasses], combos: ['Combo offers', content.combos] }
  const item = !batch && lists[base]?.[1].find((i) => i.slug === slug)
  if (!item) return null
  const crumbs = [['Home', '/'], [lists[base][0], `/${base}`], [item.title, path]]
  const about = { name: item.title, description: m.description, url: m.url, image: m.image }
  return [
    { '@type': 'BreadcrumbList', itemListElement: crumbs.map(([name, to], i) => ({ '@type': 'ListItem', position: i + 1, name, item: site.url + slash(to) })) },
    ...(base === 'combos' ? [] : [base === 'ebooks' ? { '@type': 'Book', bookFormat: 'https://schema.org/EBook', publisher: org, ...about } : { '@type': 'Course', provider: org, ...about }]),
  ]
}

function html(path) {
  const m = metaFor(path, pages)
  const put = (source, attr, name, value) =>
    source.replace(new RegExp(`(<meta ${attr}="${name}" content=")[^"]*`), (_, start) => start + esc(value))
  let page = template.replace(/<title>.*?<\/title>/, () => `<title>${esc(m.title)}</title>`)
  page = put(page, 'name', 'description', m.description)
  page = put(page, 'property', 'og:title', m.title)
  page = put(page, 'property', 'og:description', m.description)
  page = put(page, 'property', 'og:image', m.image)
  if (m.found && m.url) page = page.replace('</head>', `  <link rel="canonical" href="${m.url}" />\n    <meta property="og:url" content="${m.url}" />\n  </head>`)
  const known = m.found && site.url && facts(path, m)
  if (known) page = page.replace('</head>', () => `  <script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': known }).replace(/</g, '\\u003c')}</script>\n  </head>`)
  // The rules this page uses travel inside it, so nothing has to be fetched before it can be seen. The pictures of the
  // first screen are named ahead of them, so they start at once. The full stylesheet comes last: it holds up
  // nothing that can be seen, and the script still waits for it.
  if (m.found && path !== '/admin') {
    const [, pictures, body] = draw(path, trimmed, copies, builtAt).match(/^((?:<link rel="preload"[^>]*>)*)([\s\S]*)$/)
    page = page
      .replace(/(<script type="module")( [^>]*><\/script>)\s*(<link rel="stylesheet"[^>]*>)/, (_, a, b) => `${early}\n    ${pictures}\n    ${a} fetchpriority="low"${b}\n    ${scripts(path)}\n    <style>${firstStyles(sheet, body)}</style>`)
      .replace('<div id="root"></div>', () => `${tap}\n    <div id="root">${body}</div>\n    <link rel="stylesheet" crossorigin href="/${entry.css[0]}" />`)
  }
  if (!m.found) page = page.replace('</head>', '  <meta name="robots" content="noindex" />\n  </head>')
  return page
}

// The combo list always has its address, so the menu link works in the hour the first combo is switched on.
for (const route of new Set([...routes, '/combos', '/admin'])) {
  const folder = join(dist, route)
  await mkdir(folder, { recursive: true })
  await writeFile(join(folder, 'index.html'), html(route))
}
await writeFile(join(dist, '404.html'), html('/404'))

if (site.url) {
  const urls = routes.filter((r) => !pages[r].canonical).map((r) => `  <url><loc>${site.url}${slash(r)}</loc></url>`).join('\n')
  await writeFile(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`)
  await writeFile(join(dist, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /admin\n\nSitemap: ${site.url}/sitemap.xml\n`)
}
console.log(`Wrote ${routes.length} pages${site.url ? ' and sitemap.xml' : ''}`)
