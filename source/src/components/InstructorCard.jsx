import { pic } from '../utils/images.js'
import { Link } from 'react-router-dom'
import { initials } from '../utils/format.js'

export function InstructorPortrait({ person, size = 'md' }) {
  return (
    <div className={`portrait portrait--${size}`}>
      {person.photo
        ? <img {...pic(person.photo, size === 'lg' ? 'clamp(200px, 28vw, 360px)' : '(max-width: 520px) 92px, 120px')} alt={person.name} loading="lazy" width="400" height="400" />
        : <span aria-hidden="true">{initials(person.name)}</span>}
    </div>
  )
}

export default function InstructorCard({ person }) {
  return (
    <div className="instructor-card">
      <InstructorPortrait person={person} />
      <div>
        <h3>{person.name}</h3>
        <p className="instructor-card__role">{person.role}</p>
        <p>{person.shortBio}</p>
        <Link className="text-link" to={`/instructors/${person.slug}`}>View profile</Link>
      </div>
    </div>
  )
}
