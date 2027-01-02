import { late, page } from './utils/late.jsx'
import { Suspense } from 'react'
import { matchRoutes } from 'react-router-dom'
import Layout from './components/Layout.jsx'

// Each page has a file of its own, so a visitor downloads only the page being opened.
const HomePage = page(() => import('./pages/HomePage.jsx'))
const EbooksPage = page(() => import('./pages/EbooksPage.jsx'))
const CoursesPage = page(() => import('./pages/CoursesPage.jsx'))
const LiveClassesPage = page(() => import('./pages/LiveClassesPage.jsx'))
const CombosPage = page(() => import('./pages/CombosPage.jsx'))
const PartnerPage = page(() => import('./pages/PartnerPage.jsx'))
const FounderPage = page(() => import('./pages/FounderPage.jsx'))
const LegalPage = page(() => import('./pages/LegalPage.jsx'))
const AboutPage = page(() => import('./pages/AboutPage.jsx'))
const ContactPage = page(() => import('./pages/ContactPage.jsx'))
const VerifyPage = page(() => import('./pages/VerifyPage.jsx'))
const NotFoundPage = page(() => import('./pages/NotFoundPage.jsx'))
const detail = () => import('./pages/DetailPages.jsx')
const EbookPage = page(detail, 'EbookPage')
const CoursePage = page(detail, 'CoursePage')
const LiveClassPage = page(detail, 'LiveClassPage')
const ComboPage = page(detail, 'ComboPage')
const InstructorPage = page(detail, 'InstructorPage')

// Downloaded only when /admin is opened, so visitors never load it.
const AdminApp = late(() => import('./admin/AdminApp.jsx'))

export const routes = [
  {
    element: <Layout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/ebooks', element: <EbooksPage /> },
      { path: '/ebooks/:slug', element: <EbookPage /> },
      { path: '/courses', element: <CoursesPage /> },
      { path: '/courses/:slug', element: <CoursePage /> },
      { path: '/live-classes', element: <LiveClassesPage /> },
      { path: '/live-classes/:slug', element: <LiveClassPage /> },
      { path: '/live-classes/:slug/:batch', element: <LiveClassPage /> },
      { path: '/combos', element: <CombosPage /> },
      { path: '/combos/:slug', element: <ComboPage /> },
      { path: '/instructors/:slug', element: <InstructorPage /> },
      { path: '/become-a-partner', element: <PartnerPage /> },
      { path: '/founder', element: <FounderPage /> },
      { path: '/about', element: <AboutPage /> },
      { path: '/contact', element: <ContactPage /> },
      { path: '/verify-certificate', element: <VerifyPage /> },
      { path: '/refund-policy', element: <LegalPage type="refund" /> },
      { path: '/delivery-policy', element: <LegalPage type="delivery" /> },
      { path: '/privacy-policy', element: <LegalPage type="privacy" /> },
      { path: '/terms', element: <LegalPage type="terms" /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  { path: '/admin/*', element: <Suspense fallback={null}><AdminApp /></Suspense> },
]

const pages = routes[0].children.map((r) => r.element.type)
/** Fetches the file of the page at this address. */
export const ready = (path, base) => Promise.all((matchRoutes(routes, path, base) || []).map((m) => m.route.element.type.get?.()))
/** Fetches every page's file: while the site is built, and in a quiet moment after the first page. */
export const allReady = () => Promise.all(pages.map((p) => p.get()))
