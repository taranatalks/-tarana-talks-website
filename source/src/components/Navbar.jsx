import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import Logo from './Logo.jsx'
import Button from './Button.jsx'
import Script from './Script.jsx'
import { navigationFor } from '../data/site.js'
import { useContent } from '../content/ContentProvider.jsx'

export default function Navbar() {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const { key } = useLocation()
  const content = useContent()
  const founder = content.pages?.founder

  useEffect(() => setOpen(false), [key])
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  useEffect(() => {
    document.documentElement.classList.toggle('no-scroll', open)
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    const wide = window.matchMedia('(min-width: 1041px)')
    const onWide = () => wide.matches && setOpen(false)
    window.addEventListener('keydown', onKey)
    wide.addEventListener('change', onWide)
    return () => {
      window.removeEventListener('keydown', onKey)
      wide.removeEventListener('change', onWide)
      document.documentElement.classList.remove('no-scroll')
    }
  }, [open])

  const links = navigationFor(content).map((n) => (
    <li key={n.to}><NavLink to={n.to} end={n.to === '/'}>{n.label}</NavLink></li>
  ))

  return (
    <header className={`navbar ${scrolled ? 'is-scrolled' : ''} ${open ? 'is-open' : ''}`}>
      <div className="container navbar__row">
        <div className="navbar__brand">
          <Link to="/" className="navbar__logo" aria-label="Tarana Talks, home"><Logo height={46} /></Link>
          {founder && <Link to="/founder" className="navbar__sign" aria-label={`Tarana Talks ${founder.signature || `by ${founder.title}`}, meet the founder`}><Script>{founder.signature || `by ${founder.title}`}</Script></Link>}
        </div>
        <nav className="navbar__links" aria-label="Main"><ul>{links}</ul></nav>
        <Button to="/#explore" size="sm" className="navbar__cta">Explore</Button>
        <button type="button" className="navbar__toggle" aria-expanded={open} aria-controls="mobile-menu"
          aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen(!open)}>
          {open ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>
      <div className="navbar__sheet" id="mobile-menu" inert={!open}>
        <nav aria-label="Mobile" className="container">
          <ul>{links}{founder && <li><NavLink to="/founder">Our Founder</NavLink></li>}</ul>
          <Button to="/#explore">Explore Learning</Button>
        </nav>
      </div>
    </header>
  )
}
