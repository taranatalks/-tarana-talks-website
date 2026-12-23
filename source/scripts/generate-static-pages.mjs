/**
 * Runs after `vite build`. Writes one HTML file per page with its own title, description
 * and social preview, so shared links and search engines see the right details, and
 * direct links work on any static host. Also writes sitemap.xml once site.url is set.
 *
 * With a backend connected it reads the published products from there. A product added
 * later still opens (through 404.html), and gets its own file at the next build.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadEnv } from 'vite'
import { pagesFor, metaFor } from '../src/utils/seo.js'
import { resolveContent } from '../src/content/resolve.js'
import { fetchPublished } from '../src/content/repositories/publicApi.js'
import { site } from '../src/data/site.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const env = loadEnv('production', root, 'VITE_')
const url = (env.VITE_SUPABASE_URL || '').replace(/\/+$/, '')
const raw = url && env.VITE_SUPABASE_PUBLISHABLE_KEY
  ? await fetchPublished(url, env.VITE_SUPABASE_PUBLISHABLE_KEY)
  : JSON.parse(await readFile(new URL('../src/content/seed.json', import.meta.url), 'utf8'))
const pages = pagesFor(resolveContent(raw))
const routes = Object.keys(pages)

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
// Visitors see the catalogue at once from this copy, then the live one replaces it.
const copy = JSON.stringify({ ...raw, media: raw.media.map(({ id, url, alt }) => ({ id, url, alt })) }).replace(/</g, '\\u003c')
const template = (await readFile(join(dist, 'index.html'), 'utf8')).replace('<div id="root"></div>', () => `<div id="root"></div>\n    <script id="tt-content" type="application/json">${copy}</script>`)
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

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
  const urls = routes.map((r) => `  <url><loc>${site.url}${r}</loc></url>`).join('\n')
  await writeFile(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`)
}
console.log(`Wrote ${routes.length} pages${site.url ? ' and sitemap.xml' : ''}`)
