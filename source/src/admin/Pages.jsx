import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { PageHeader } from './ui.jsx'
import { useAdmin } from './AdminContext.jsx'

const about = {
  achievement: ['Achievement on the homepage', 'The large 3D number after the opening, and the words below it.', '/'],
  founder: ['Founder page', 'Your name, photograph, story, vision and philosophy.', '/founder'],
  'certificate-guide': ['How to get your certificate', 'The steps on every course and live class page.', '/courses'],
  tribute: ['Tribute on the eBooks page', 'The photograph and quotation of Pandit Ravi Shankar.', '/ebooks'],
}

/** Pages with their own words, as opposed to products. Each is one record. */
export default function Pages() {
  const { content } = useAdmin()
  return (
    <>
      <PageHeader title="Pages" />
      <ul className="page-links">
        {Object.entries(about).map(([slug, [title, text]]) => {
          const page = content.pages.find((p) => p.slug === slug)
          return page && <li key={slug}><Link to={`/admin/pages/${page.id}`}><span><strong>{title}</strong><span>{text}</span></span><ChevronRight size={20} aria-hidden="true" /></Link></li>
        })}
      </ul>
      <p className="panel__text">Looking for your QR code or certificate? They are under <Link to="/admin/settings" className="text-link">Settings</Link>.</p>
    </>
  )
}
