/**
 * Runs after `vite build`. Writes one HTML file per page with its own title, description
 * and social preview, so shared links and search engines see the right details, and
 * direct links work on any static host. Also writes robots.txt, and sitemap.xml once site.url is set.
 *
 * With a backend connected it reads the published products from there. A product added
 * later still opens (through 404.html), and gets its own file at the next build.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadEnv } from 'vite'
import { pagesFor, metaFor, slash } from '../src/utils/seo.js'
import { resolveContent } from '../src/content/resolve.js'
import { fetchPublished } from '../src/content/repositories/publicApi.js'
import { site } from '../src/data/site.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const env = loadEnv('production', root, 'VITE_')
const url = (env.VITE_SUPABASE_URL || '').replace(/\/+$/, '')
const raw = url && env.VITE_SUPABASE_PUBLISHABLE_KEY
  ? await fetchPublished(url, env.VITE_SUPABASE_PUBLISHABLE_KEY)
  : JSON.parse(await readFile(new URL('../src/content/seed.json', import.meta.url), 'utf8'))
const content = resolveContent(raw)
const pages = pagesFor(content)
const routes = Object.keys(pages)

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
// Visitors see the catalogue at once from this copy, then the live one replaces it.
const copy = JSON.stringify({ ...raw, media: raw.media.map(({ id, url, alt }) => ({ id, url, alt })) }).replace(/</g, '\\u003c')
const template = (await readFile(join(dist, 'index.html'), 'utf8')).replace('<div id="root"></div>', () => `<div id="root"></div>\n    <script id="tt-content" type="application/json">${copy}</script>`)
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

/** Facts for search engines. Prices are left out, because offers change between two builds. */
function facts(path, m) {
  const org = { '@type': 'Organization', '@id': `${site.url}/#organization`, name: site.name, url: `${site.url}/`, logo: `${site.url}/apple-touch-icon.png`, email: site.contact.email, telephone: site.contact.phone.replace(/\s/g, '') }
  if (path === '/') return [org, { '@type': 'WebSite', name: site.name, url: `${site.url}/`, publisher: { '@id': org['@id'] } }]
  const [, base, slug, batch] = path.split('/')
  const lists = { ebooks: ['Music eBooks', content.ebooks], courses: ['Online music courses', content.courses], 'live-classes': ['Live music classes', content.liveClasses] }
  const item = !batch && lists[base]?.[1].find((i) => i.slug === slug)
  if (!item) return null
  const crumbs = [['Home', '/'], [lists[base][0], `/${base}`], [item.title, path]]
  const about = { name: item.title, description: m.description, url: m.url, image: m.image }
  return [
    { '@type': 'BreadcrumbList', itemListElement: crumbs.map(([name, to], i) => ({ '@type': 'ListItem', position: i + 1, name, item: site.url + slash(to) })) },
    base === 'ebooks' ? { '@type': 'Book', bookFormat: 'https://schema.org/EBook', publisher: org, ...about } : { '@type': 'Course', provider: org, ...about },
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
  if (path === '/') page = page.replace('</head>', '  <link rel="preload" as="image" type="image/webp" href="/assets/scene/v2-ring.webp" />\n  </head>')
  if (!m.found) page = page.replace('</head>', '  <meta name="robots" content="noindex" />\n  </head>')
  return page
}

for (const route of [...routes, '/admin']) {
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
