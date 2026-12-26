import { pic } from '../utils/images.js'
import PageHero from '../components/PageHero.jsx'
import Catalogue from '../components/Catalogue.jsx'
import CourseCard from '../components/CourseCard.jsx'
import PartnerCta from '../components/PartnerCta.jsx'
import { levels } from '../data/taxonomy.js'
import { categoriesFor } from '../content/resolve.js'
import { useContent } from '../content/ContentProvider.jsx'

export default function CoursesPage() {
  const content = useContent()
  const { courses } = content
  return (
    <>
      <PageHero title="Courses that move in order" text="Recorded lessons that build on each other. Start at your level, pause when you need to and repeat what is difficult."
        art={<img {...pic('/assets/scene/category-courses.webp', '(max-width: 720px) 70vw, 420px')} alt="" width="1100" height="900" />} />
      <section className="section">
        <div className="container">
          <h2 className="visually-hidden">All courses</h2>
          <Catalogue status={content.status} items={courses} noun="course" nounPlural="courses" layout={courses.length < 3 ? 'pair' : 'grid'}
            filters={[{ key: 'category', label: 'Instrument', options: categoriesFor(content, 'courses') }, { key: 'level', label: 'Level', options: levels }]}
            renderItem={(i) => <CourseCard key={i.id} item={i} />} />
        </div>
      </section>
      <PartnerCta compact title="Teach your course here" text="If you have recorded lessons, or a course you want to record, we can help you present it on Tarana Talks." />
    </>
  )
}
