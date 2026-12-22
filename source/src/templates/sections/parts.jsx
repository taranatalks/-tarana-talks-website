import { Check } from 'lucide-react'
import InstructorCard from '../../components/InstructorCard.jsx'

/* Building blocks shared by the eBook, course and live class templates. */

export function DetailSection({ title, text, children, id }) {
  return (
    <section className="detail-section" id={id}>
      <h2>{title}</h2>
      {text && <p className="detail-section__text">{text}</p>}
      {children}
    </section>
  )
}

export const CheckList = ({ items }) => (
  <ul className="checklist">
    {items.map((t) => <li key={t}><Check size={18} strokeWidth={2.5} aria-hidden="true" /><span>{t}</span></li>)}
  </ul>
)

export const DetailList = ({ items }) => (
  <ul className="detail-list">
    {items.map((i) => <li key={i.title}><h3>{i.title}</h3><p>{i.detail}</p></li>)}
  </ul>
)

export const PersonSection = ({ title, person }) =>
  person ? <DetailSection title={title}><InstructorCard person={person} /></DetailSection> : null
