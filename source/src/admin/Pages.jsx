import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { PageHeader } from './ui.jsx'
import { useAdmin } from './AdminContext.jsx'

const about = {
  founder: ['Founder page', 'Your name, photograph, story, vision and philosophy.', '/founder'],
  'payment-help': ['Payment help', 'The "Having payment issues?" button, your QR code, UPI ID, instructions and WhatsApp number.', null],
  tribute: ['Tribute on the eBooks page', 'The photograph and quotation of Pandit Ravi Shankar.', '/ebooks'],
}

/** Pages with their own words, as opposed to products. Each is one record. */
export default function Pages() {
  const { content } = useAdmin()
  return (
    <>
      <PageHeader title="Pages and payment help" />
      <ul className="page-links">
        {Object.entries(about).map(([slug, [title, text]]) => {
          const page = content.pages.find((p) => p.slug === slug)
          return page && <li key={slug}><Link to={`/admin/pages/${page.id}`}><span><strong>{title}</strong><span>{text}</span></span><ChevronRight size={20} aria-hidden="true" /></Link></li>
        })}
      </ul>
    </>
  )
}
