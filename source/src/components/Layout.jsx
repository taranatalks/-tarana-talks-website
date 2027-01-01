import { useEffect, useMemo } from 'react'
import { Outlet, useLocation, useNavigationType } from 'react-router-dom'
import Navbar from './Navbar.jsx'
import Footer from './Footer.jsx'
import PartnerHost from './PartnerHost.jsx'
import PaymentHelp from './PaymentHelp.jsx'
import AdConsent from './AdConsent.jsx'
import { rememberSource } from '../utils/shop.js'
import { metaPage } from '../utils/meta.js'
import { picturesAhead } from '../utils/ahead.js'
import { metaFor, pagesFor } from '../utils/seo.js'
import { useContent } from '../content/ContentProvider.jsx'

function setMeta(attr, name, content) {
  let tag = document.head.querySelector(`meta[${attr}="${name}"]`)
  if (!tag) {
    tag = document.createElement('meta')
    tag.setAttribute(attr, name)
    document.head.append(tag)
  }
  tag.content = content
}

export default function Layout() {
  const { pathname, hash, key } = useLocation()
  const navigation = useNavigationType()
  const content = useContent()
  const pages = useMemo(() => pagesFor(content), [content])

  useEffect(() => {
    const meta = metaFor(pathname, pages)
    if (content.status === 'loading' && !meta.found) return
    document.title = meta.title
    setMeta('name', 'description', meta.description)
    setMeta('property', 'og:title', meta.title)
    setMeta('property', 'og:description', meta.description)
    setMeta('property', 'og:image', meta.image)
    setMeta('name', 'robots', meta.found ? 'index, follow' : 'noindex')
  }, [pathname, pages, content.status])

  useEffect(rememberSource, [])
  useEffect(() => metaPage(), [pathname])
  useEffect(picturesAhead, [pathname])

  // Scroll to "#section" links, otherwise start new pages at the top.
  useEffect(() => {
    const target = hash && document.getElementById(hash.slice(1))
    if (target) target.scrollIntoView({ behavior: 'smooth' })
  }, [hash, key])
  useEffect(() => {
    if (!hash && navigation !== 'POP') window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname]) // eslint-disable-line

  return (
    <>
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main').focus() }}>Skip to content</a>
      <Navbar />
      <main id="main" tabIndex={-1}><Outlet /></main>
      <Footer />
      <PaymentHelp />
      <PartnerHost />
      <AdConsent />
    </>
  )
}
