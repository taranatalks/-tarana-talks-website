import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Award, BookOpen, Boxes, FileHeart, Handshake, ChartColumn, CircleCheck, CircleAlert, ExternalLink, LayoutDashboard, LogOut, Menu, MonitorPlay, Settings as Cog, Star, Users, Video, X } from 'lucide-react'
import Logo from '../components/Logo.jsx'
import Button from '../components/Button.jsx'
import { useAdmin } from './AdminContext.jsx'

const links = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/crm', label: 'CRM & Analytics', icon: ChartColumn },
  { to: '/admin/ebooks', label: 'eBooks', icon: BookOpen },
  { to: '/admin/courses', label: 'Courses', icon: MonitorPlay },
  { to: '/admin/live-classes', label: 'Live Classes', icon: Video },
  { to: '/admin/combos', label: 'Combo Offers', icon: Boxes },
  { to: '/admin/reviews', label: 'Reviews', icon: Star },
  { to: '/admin/certificates', label: 'Certificate Management', icon: Award },
  { to: '/admin/partners', label: 'Partner Enquiries', icon: Handshake },
  { to: '/admin/instructors', label: 'Instructors', icon: Users },
  { to: '/admin/pages', label: 'Pages', icon: FileHeart },
  { to: '/admin/settings', label: 'Settings', icon: Cog },
]

export default function Shell() {
  const { mode, user, signOut, notify, notice, closeNotice, status, reload } = useAdmin()
  const [open, setOpen] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const { pathname } = useLocation()
  const logOut = async () => {
    setLeaving(true)
    try { await signOut() } catch (error) { setLeaving(false); notify(`You are still signed in. ${error.message}`, 'error') }
  }
  useEffect(() => { setOpen(false); window.scrollTo({ top: 0, behavior: 'instant' }) }, [pathname])

  return (
    <div className={`admin admin-shell ${open ? 'is-menu-open' : ''}`}>
      <aside className="side">
        <div className="side__top">
          <Link to="/admin" aria-label="Dashboard overview"><Logo tone="white" height={38} /></Link>
          {mode !== 'demo' && <button type="button" className="side__logout" onClick={logOut} disabled={leaving}><LogOut size={18} aria-hidden="true" />Logout</button>}
          <button type="button" className="icon-btn side__toggle" aria-expanded={open} aria-controls="admin-menu" aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen(!open)}>{open ? <X size={22} /> : <Menu size={22} />}</button>
        </div>
        <div className="side__menu" id="admin-menu">
          <nav aria-label="Dashboard">
            <ul>{links.map(({ to, label, icon: Icon, end }) => <li key={to}><NavLink to={to} end={end}><Icon size={19} aria-hidden="true" />{label}</NavLink></li>)}</ul>
          </nav>
          <ul className="side__end">
            <li><Link to="/"><ExternalLink size={19} aria-hidden="true" />View website</Link></li>
            {mode === 'demo' && <li><button type="button" onClick={signOut}><LogOut size={19} aria-hidden="true" />Leave demo</button></li>}
          </ul>
        </div>
      </aside>
      <main className="admin-main" id="main">
        {user && (
          <div className="account">
            <p><strong>{user.email}</strong> <span>{user.permanent ? 'Stays signed in on this device until you log out' : 'Signed in for this visit only'}</span></p>
            <button type="button" className="btn btn--outline btn--sm" onClick={logOut} disabled={leaving}><LogOut size={17} aria-hidden="true" />{leaving ? 'Logging out' : 'Logout'}</button>
          </div>
        )}
        {mode === 'demo' && <p className="demo-note"><strong>Demo mode.</strong> Changes are saved in this browser only. Visitors will not see them.</p>}
        {status === 'loading' && <p role="status" className="loading">Loading your catalogue</p>}
        {status === 'error' && <div className="panel" role="alert"><h2>Your catalogue could not be loaded</h2><p>Check your connection, then try again.</p><Button onClick={reload}>Try again</Button></div>}
        {status === 'ready' && <Outlet />}
      </main>
      <div className="notices" aria-live="polite">
        {notice && (
          <p className={`notice notice--${notice.tone}`}>
            {notice.tone === 'error' ? <CircleAlert size={20} aria-hidden="true" /> : <CircleCheck size={20} aria-hidden="true" />}
            <span>{notice.text}</span>
            <button type="button" className="icon-btn" onClick={closeNotice} aria-label="Dismiss"><X size={16} /></button>
          </p>
        )}
      </div>
    </div>
  )
}
