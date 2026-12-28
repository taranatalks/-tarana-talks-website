import { late } from './utils/late.jsx'
import { Suspense } from 'react'
import Layout from './components/Layout.jsx'
import HomePage from './pages/HomePage.jsx'
import EbooksPage from './pages/EbooksPage.jsx'
import CoursesPage from './pages/CoursesPage.jsx'
import LiveClassesPage from './pages/LiveClassesPage.jsx'
import CombosPage from './pages/CombosPage.jsx'
import PartnerPage from './pages/PartnerPage.jsx'
import FounderPage from './pages/FounderPage.jsx'
import LegalPage from './pages/LegalPage.jsx'
import AboutPage from './pages/AboutPage.jsx'
import ContactPage from './pages/ContactPage.jsx'
import NotFoundPage from './pages/NotFoundPage.jsx'
import { EbookPage, CoursePage, LiveClassPage, ComboPage, InstructorPage } from './pages/DetailPages.jsx'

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
      { path: '/refund-policy', element: <LegalPage type="refund" /> },
      { path: '/delivery-policy', element: <LegalPage type="delivery" /> },
      { path: '/privacy-policy', element: <LegalPage type="privacy" /> },
      { path: '/terms', element: <LegalPage type="terms" /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  { path: '/admin/*', element: <Suspense fallback={null}><AdminApp /></Suspense> },
]
