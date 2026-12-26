import { pic } from '../utils/images.js'
import PageHero from '../components/PageHero.jsx'
import Catalogue from '../components/Catalogue.jsx'
import LiveClassCard from '../components/LiveClassCard.jsx'
import PartnerCta from '../components/PartnerCta.jsx'
import { classTypes } from '../data/taxonomy.js'
import { categoriesFor } from '../content/resolve.js'
import { useContent } from '../content/ContentProvider.jsx'

export default function LiveClassesPage() {
  const content = useContent()
  const { liveClasses } = content
  return (
    <>
      <PageHero title="Play it live, with a teacher" text="Join a class online, hear others play and get feedback on your own sound."
        art={<img {...pic('/assets/scene/category-live.webp', '(max-width: 720px) 70vw, 420px')} alt="" width="1100" height="900" />} />
      <section className="section">
        <div className="container">
          <h2 className="visually-hidden">All live classes</h2>
          <Catalogue status={content.status} items={liveClasses} noun="class" nounPlural="classes" layout={liveClasses.length < 3 ? 'single' : 'grid'}
            filters={[{ key: 'category', label: 'Instrument', options: categoriesFor(content, 'liveClasses') }, { key: 'classType', label: 'Class type', options: classTypes }]}
            renderItem={(i) => <LiveClassCard key={i.id} item={i} wide={liveClasses.length < 3} />} />
        </div>
      </section>
      <PartnerCta compact title="Run your own classes with us" text="Offer group classes, individual lessons or workshops for your instrument. We set up the class page and share it with learners." />
    </>
  )
}
