/** Page titles and descriptions for every route. Also used at build time (scripts/). */
import { site } from '../data/site.js'

const fixedPages = {
  '/': {
    title: 'Tarana Talks | Music eBooks, courses and live classes',
    description: 'Discover music courses, learn from passionate instructors and explore resources designed to bring your musical journey to life.',
  },
  '/ebooks': { title: 'Music eBooks', description: 'Music eBooks and practice material with clear notation, organised by instrument and topic.' },
  '/courses': { title: 'Online music courses', description: 'Pre-recorded music courses you can follow at your own pace, from beginner to advanced.' },
  '/live-classes': { title: 'Live music classes', description: 'Learn music live online in group classes, individual lessons and workshops.' },
  '/become-a-partner': { title: 'Become a partner', description: 'Join Tarana Talks and share your musical knowledge through eBooks, courses, live classes and workshops.' },
  '/founder': { title: 'Our founder', description: 'Meet the founder of Tarana Talks, and read why it began and what it stands for.' },
  '/privacy-policy': { title: 'Privacy policy', description: 'How Tarana Talks handles personal information.' },
  '/terms': { title: 'Terms and conditions', description: 'The terms for using Tarana Talks.' },
}

/** All pages for the given catalogue (see content/resolve.js), keyed by address. */
export function pagesFor(content) {
  const pages = { ...fixedPages }
  const add = (base, list) => list.forEach((i) => {
    pages[`${base}/${i.slug}`] = { title: i.title, description: i.description || site.description, image: i.image }
  })
  add('/ebooks', content.ebooks)
  add('/courses', content.courses)
  add('/live-classes', content.liveClasses)
  content.liveClasses.forEach((c) => c.batches.length > 1 && c.batches.forEach((b) => {
    pages[`/live-classes/${c.slug}/${b.slug}`] = { title: `${c.title}, ${b.title}`, description: c.description || site.description, image: b.image || c.image, canonical: `/live-classes/${c.slug}` }
  }))
  const founder = content.pages?.founder
  if (founder) pages['/founder'] = { title: `${founder.title}, ${founder.role || 'founder'}`, description: founder.intro?.slice(0, 160) || fixedPages['/founder'].description, image: founder.photo }
  content.instructors.forEach((i) => {
    pages[`/instructors/${i.slug}`] = { title: i.role ? `${i.name}, ${i.role}` : i.name, description: i.shortBio || site.description, image: i.photo }
  })
  return pages
}

export function metaFor(path, pages) {
  const clean = path.replace(/\/+$/, '') || '/'
  if (clean === '/admin' || clean.startsWith('/admin/')) return { title: `Dashboard | ${site.name}`, description: '', image: '', url: '', found: false }
  const page = pages[clean] || { title: 'Page not found', description: site.description }
  const image = page.image || site.ogImage
  return {
    title: clean === '/' ? page.title : `${page.title} | ${site.name}`,
    description: page.description,
    image: /^https?:/.test(image) ? image : site.url + image,
    url: site.url ? site.url + (page.canonical || clean) : '',
    found: clean in pages,
  }
}
