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
  '/about': { title: 'About us', description: 'What Tarana Talks offers, who runs it and how to reach us.' },
  '/contact': { title: 'Contact us', description: 'Reach Tarana Talks by email, phone or WhatsApp about a product, an order or a class.' },
  '/verify-certificate': { title: 'Check a certificate', description: 'Enter a Certificate ID to confirm that it was issued by Tarana Talks.' },
  '/refund-policy': { title: 'Refund and cancellation policy', description: 'When Tarana Talks refunds eBooks, recorded courses and live classes, and how to ask.' },
  '/delivery-policy': { title: 'Delivery policy', description: 'How and when your eBooks, courses and class details reach you.' },
  '/privacy-policy': { title: 'Privacy policy', description: 'How Tarana Talks handles personal information.' },
  '/terms': { title: 'Terms and conditions', description: 'The terms for using Tarana Talks.' },
}

/** All pages for the given catalogue (see content/resolve.js), keyed by address. */
export function pagesFor(content) {
  const pages = { ...fixedPages }
  if (content.combos?.length) pages['/combos'] = { title: 'Combo offers', description: 'Music eBooks and courses put together for one lower price. One payment, and every link comes in one email.' }
  const add = (base, list) => list.forEach((i) => {
    pages[`${base}/${i.slug}`] = { title: i.title, description: i.description || site.description, image: i.image || i.items?.find((p) => p.image)?.image }
  })
  add('/ebooks', content.ebooks)
  add('/courses', content.courses)
  add('/live-classes', content.liveClasses)
  add('/combos', content.combos || [])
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

/** The host adds a slash to every page address, so the address we name has one too. */
export const slash = (path) => (path === '/' ? path : `${path}/`)

export function metaFor(path, pages) {
  const clean = path.replace(/\/+$/, '') || '/'
  if (clean === '/admin' || clean.startsWith('/admin/')) return { title: `Dashboard | ${site.name}`, description: '', image: '', url: '', found: false }
  const page = pages[clean] || { title: 'Page not found', description: site.description }
  const image = page.image || site.ogImage
  return {
    title: clean === '/' ? page.title : `${page.title} | ${site.name}`,
    description: page.description,
    image: /^https?:/.test(image) ? image : site.url + image,
    url: site.url ? site.url + slash(page.canonical || clean) : '',
    found: clean in pages,
  }
}
