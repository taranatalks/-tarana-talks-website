import { InstructorPortrait } from '../components/InstructorCard.jsx'
import { SampleNote } from '../components/Price.jsx'
import SectionHeading from '../components/SectionHeading.jsx'
import ProductCard from '../components/ProductCard.jsx'
import CourseCard from '../components/CourseCard.jsx'
import LiveClassCard from '../components/LiveClassCard.jsx'
import { CheckList } from './sections/parts.jsx'
import { useContent } from '../content/ContentProvider.jsx'

/** Profile page. Everything the instructor offers is collected automatically. */
export default function InstructorTemplate({ person }) {
  const { ebooks, courses, liveClasses } = useContent()
  const own = (list) => list.filter((i) => i.instructorId === person.id || i.batches?.some((b) => b.instructorId === person.id))
  const groups = [
    { title: 'Live classes', list: own(liveClasses), render: (i) => <LiveClassCard key={i.id} item={i} wide />, layout: 'single' },
    { title: 'Courses', list: own(courses), render: (i) => <CourseCard key={i.id} item={i} />, layout: 'pair' },
    { title: 'eBooks', list: own(ebooks), render: (i) => <ProductCard key={i.id} item={i} />, layout: 'pair cards--books' },
  ].filter((g) => g.list.length)
  return (
    <>
      <section className="profile">
        <div className="container profile__row">
          <InstructorPortrait person={person} size="lg" />
          <div>
            <h1>{person.name}</h1>
            {person.role && <p className="detail-hero__by">{person.role}</p>}
            {(person.bio || person.shortBio || '').split(/\n{2,}/).filter(Boolean).map((p) => <p key={p}>{p}</p>)}
            {person.approach?.length > 0 && <><h2 className="profile__sub">Approach to teaching</h2><CheckList items={person.approach} /></>}
            <SampleNote item={person} />
          </div>
        </div>
      </section>
      {groups.map((g, i) => (
        <section className={`section ${i % 2 ? 'section--tint' : ''}`} key={g.title}>
          <div className="container">
            <SectionHeading title={g.title} />
            <div className={`cards cards--${g.layout}`}>{g.list.map(g.render)}</div>
          </div>
        </section>
      ))}
    </>
  )
}
