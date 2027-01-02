import { late } from '../utils/late.jsx'
import { Suspense, useCallback, useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { mode } from '../content/repositories/config.js'
import { AdminProvider } from './AdminContext.jsx'
import SignIn from './SignIn.jsx'
import Shell from './Shell.jsx'
import Overview from './Overview.jsx'
import ItemList from './ItemList.jsx'
import Editor from './Editor.jsx'
import Pages from './Pages.jsx'
import Settings from './Settings.jsx'
import DraftPreview from './DraftPreview.jsx'
import './admin.css'

const Reviews = late(() => import('./Reviews.jsx'))
const Certificates = late(() => import('./certificates/Certificates.jsx'))
const Partners = late(() => import('./Partners.jsx'))
const Meta = late(() => import('./Meta.jsx'))
const CrmPage = late(() => import('./crm/CrmPage.jsx'))
const loadBackend = () => import('../content/repositories/supabaseRepository.js')
const loadDemo = () => import('../content/repositories/demoRepository.js')

/**
 * Entry point for /admin. This gate only decides which screen to show.
 * The protection is on the server: without a valid admin session, the database
 * refuses every change and never returns drafts.
 */
export default function AdminApp() {
  const [session, setSession] = useState({ status: mode === 'backend' ? 'checking' : 'signed-out' })

  useEffect(() => {
    document.title = 'Dashboard | Tarana Talks'
    let tag = document.head.querySelector('meta[name="robots"]')
    if (!tag) { tag = document.createElement('meta'); tag.name = 'robots'; document.head.append(tag) }
    tag.content = 'noindex, nofollow'
  }, [])

  useEffect(() => {
    if (mode !== 'backend') return
    let stop = () => {}
    let active = true
    loadBackend().then(async ({ session: login, supabaseRepository }) => {
      if (!active) return
      const check = async () => {
        const user = await login.start()
        if (active) setSession((s) => (!user ? { status: 'signed-out' } : s.status === 'signed-in' && s.user.email === user.email ? s : { status: 'signed-in', user, repository: supabaseRepository }))
      }
      // Signed out, here or in another tab. A fresh page leaves nothing of the dashboard for the Back button.
      const off = login.onEnded(() => { setSession({ status: 'checking' }); setTimeout(() => window.location.replace(import.meta.env.BASE_URL + 'admin/'), 0) })
      const back = (e) => { if (e.persisted) { setSession({ status: 'checking' }); check().catch(() => window.location.reload()) } }
      const look = () => { if (document.visibilityState === 'visible') login.check().catch(() => {}) }
      window.addEventListener('pageshow', back)
      document.addEventListener('visibilitychange', look)
      stop = () => { off(); window.removeEventListener('pageshow', back); document.removeEventListener('visibilitychange', look) }
      await check()
    }).catch((error) => active && setSession({ status: 'signed-out', error: error.message }))
    return () => { active = false; stop() }
  }, [])

  const signIn = async (email, password, pin) => {
    const { session: login, supabaseRepository } = await loadBackend()
    const user = await login.signIn(email, password, pin)
    setSession({ status: 'signed-in', user, repository: supabaseRepository })
  }
  const openDemo = async () => {
    const { demoRepository } = await loadDemo()
    setSession({ status: 'signed-in', user: null, repository: demoRepository })
  }
  const signOut = useCallback(async () => {
    if (mode === 'backend') return (await loadBackend()).session.signOut() // the page then starts afresh, above
    setSession({ status: 'signed-out' })
    window.history.replaceState(null, '', import.meta.env.BASE_URL + 'admin')
  }, [])

  if (session.status === 'checking') return <div className="admin admin-wait" role="status">Checking your session</div>
  if (session.status !== 'signed-in') return <SignIn mode={mode} initialError={session.error} onSignIn={signIn} onOpenDemo={openDemo} />

  return (
    <AdminProvider repository={session.repository} user={session.user} onSignOut={signOut}>
      <Routes>
        <Route path="preview/:path/:id/:batchId?" element={<DraftPreview />} />
        <Route element={<Shell />}>
          <Route index element={<Overview />} />
          <Route path="crm/:tab?" element={mode === 'backend' ? <Suspense fallback={<p className="loading" role="status">Loading</p>}><CrmPage /></Suspense> : <div className="panel panel--empty"><h1>CRM & Analytics</h1><p>Sales and customer records need the live backend. They are not part of the demo.</p></div>} />
          <Route path="reviews" element={mode === 'backend' ? <Suspense fallback={<p className="loading" role="status">Loading</p>}><Reviews /></Suspense> : <div className="panel panel--empty"><h1>Reviews</h1><p>Customer reviews need the live backend. They are not part of the demo.</p></div>} />
          <Route path="certificates/:id?" element={mode === 'backend' ? <Suspense fallback={<p className="loading" role="status">Loading</p>}><Certificates /></Suspense> : <div className="panel panel--empty"><h1>Certificate Management</h1><p>Certificates need the live backend. They are not part of the demo.</p></div>} />
          <Route path="partners" element={mode === 'backend' ? <Suspense fallback={<p className="loading" role="status">Loading</p>}><Partners /></Suspense> : <div className="panel panel--empty"><h1>Partner Enquiries</h1><p>Enquiries need the live backend. They are not part of the demo.</p></div>} />
          <Route path="settings" element={<Settings />} />
          <Route path="settings/upi-payment" element={<Editor collection="pages" slug="payment-help" />} />
          <Route path="settings/business-verification" element={<Editor collection="pages" slug="business-verification" />} />
          <Route path="settings/meta" element={mode === 'backend' ? <Suspense fallback={<p className="loading" role="status">Loading</p>}><Meta /></Suspense> : <div className="panel panel--empty"><h1>Meta Pixel and Conversions API</h1><p>This needs the live backend. It is not part of the demo.</p></div>} />
          <Route path="pages" element={<Pages />} />
          <Route path="live-classes/:classId/batches/:id" element={<Editor collection="batches" />} />
          <Route path=":path" element={<ItemList />} />
          <Route path=":path/:id" element={<Editor />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>
      </Routes>
    </AdminProvider>
  )
}
