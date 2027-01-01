import HeroScene from '../components/HeroScene.jsx'
import Achievement from '../components/Achievement.jsx'
import Script from '../components/Script.jsx'
import PartnerButton from '../components/PartnerButton.jsx'
import Button from '../components/Button.jsx'
import ExploreButton from '../components/ExploreButton.jsx'
import CategoryCard from '../components/CategoryCard.jsx'
import SectionHeading from '../components/SectionHeading.jsx'
import ProductCard from '../components/ProductCard.jsx'
import CourseCard from '../components/CourseCard.jsx'
import ComboCard from '../components/ComboCard.jsx'
import LiveClassCard from '../components/LiveClassCard.jsx'
import TestimonialCard from '../components/TestimonialCard.jsx'
import PartnerCta from '../components/PartnerCta.jsx'
import BusinessTrust from '../components/BusinessTrust.jsx'
import CtaSection from '../components/CtaSection.jsx'
import StringDivider from '../components/StringDivider.jsx'
import Reveal from '../components/Reveal.jsx'
import { pic } from '../utils/images.js'
import { achievement, numberOk } from '../data/achievement.js'
import { testimonials } from '../data/testimonials.js'
import { featured } from '../content/resolve.js'
import { useContent } from '../content/ContentProvider.jsx'

const categories = [
  { to: '/ebooks', way: 'Read it', title: 'Explore eBooks', text: 'Practice material and theory you can keep on your music stand.', cta: 'Browse eBooks', image: '/assets/scene/category-ebooks.webp', tone: 'lilac' },
  { to: '/courses', way: 'Watch it', title: 'Discover Courses', text: 'Recorded lessons in a clear order. Pause and repeat as you need.', cta: 'Browse courses', image: '/assets/scene/category-courses.webp', tone: 'dark' },
  { to: '/live-classes', way: 'Play it live', title: 'Join Live Classes', text: 'Learn with a teacher who hears you play and responds.', cta: 'See live classes', image: '/assets/scene/category-live.webp', tone: 'white' },
]

const reasons = [
  { title: 'Learn from passionate music educators', text: 'Every eBook, course and class is made by someone who teaches or plays.' },
  { title: 'Explore structured learning resources', text: 'Material is arranged in order, so you know what to practise next.' },
  { title: 'Discover courses across musical disciplines', text: 'We begin with flute, and add instruments as educators join.' },
  { title: 'Learn at your own pace', text: 'Read, pause and repeat whenever it suits your day.' },
  { title: 'Connect with instructors', text: 'Live classes give you direct feedback on how you sound.' },
]

export default function HomePage() {
  const content = useContent()
  const ebooks = featured(content.ebooks).slice(0, 4)
  const courses = featured(content.courses).slice(0, 4)
  const liveClasses = featured(content.liveClasses).slice(0, 2)
  const combos = content.combos.slice(0, 3)
  const proud = { ...achievement, ...content.pages?.achievement }
  return (
    <>
      <section className="hero">
        <div className="container hero__row">
          <div className="hero__copy">
            <h1>Where <Script>Music</Script> <br />Meets Learning.</h1>
            <p className="lead">Discover music courses, learn from passionate instructors and explore resources designed to bring your musical journey to life.</p>
            <div className="btn-row">
              <ExploreButton to="/#explore">Explore Learning</ExploreButton>
              <PartnerButton variant="outline" icon={null} />
            </div>
          </div>
          <HeroScene />
        </div>
      </section>
      <StringDivider />

      {proud.on !== false && numberOk(proud.number) && <Achievement number={proud.number} title={proud.title} text={proud.text} stats={(proud.stats || []).filter((x) => x.value && x.label)} />}

      <section className="section sand" id="explore">
        <div className="container">
          <SectionHeading title="Three ways to learn" text="Read it, watch it or play it live. Many learners will use all three." />
          <div className="categories">
            {categories.map((c, i) => <Reveal key={c.to} delay={i * 90}><CategoryCard {...c} place={i} /></Reveal>)}
          </div>
        </div>
      </section>

      {ebooks.length > 0 && (
        <section className="section section--tint">
          <div className="container split">
            <SectionHeading title="Featured eBooks" text="Clear notation and practice you can start today."
              action={<Button to="/ebooks" variant="outline">See all eBooks</Button>} />
            <Reveal className={`cards cards--${ebooks.length === 1 ? 'one' : 'pair'} cards--books`}>
              {ebooks.map((i) => <ProductCard key={i.id} item={i} />)}
            </Reveal>
          </div>
        </section>
      )}

      {courses.length > 0 && (
        <section className="section sand sand--left">
          <div className="container">
            <SectionHeading title="Featured courses" text="Begin with your first note, or refine what you already play."
              action={<Button to="/courses" variant="outline">See all courses</Button>} />
            <Reveal className={`cards cards--${courses.length === 1 ? 'one' : 'pair'}`}>
              {courses.map((i) => <CourseCard key={i.id} item={i} />)}
            </Reveal>
          </div>
        </section>
      )}

      {combos.length > 0 && (
        <section className="section section--tint" id="combos">
          <div className="container">
            <SectionHeading title="Combo Offers" text="Several products together, for less than buying them one by one."
              action={<Button to="/combos" variant="outline">See all combo offers</Button>} />
            <Reveal className={`cards cards--${combos.length === 1 ? 'one' : combos.length === 2 ? 'pair' : 'grid'}`}>
              {combos.map((i) => <ComboCard key={i.id} item={i} />)}
            </Reveal>
          </div>
        </section>
      )}

      {liveClasses.length > 0 && (
        <section className="section section--soft">
          <div className="container">
            <SectionHeading title="Learn live, together" text="Regular classes with an instructor and other learners."
              action={<Button to="/live-classes" variant="outline">See all live classes</Button>} />
            <Reveal className="cards cards--single">
              {liveClasses.map((i) => <LiveClassCard key={i.id} item={i} wide cta="Join Class" />)}
            </Reveal>
          </div>
        </section>
      )}

      <section className="section why sand sand--left">
        <div className="container why__row">
          <div className="why__intro">
            <h2>Why Tarana Talks?</h2>
            <img {...pic('/assets/scene/hero-guitar.webp', '(max-width: 900px) 200px, 325px')} alt="" loading="lazy" className="why__art" />
          </div>
          <ul className="why__list">
            {reasons.map((r) => <li key={r.title}><h3>{r.title}</h3><p>{r.text}</p></li>)}
          </ul>
        </div>
      </section>

      <BusinessTrust />

      {testimonials.length > 0 && (
        <section className="section section--tint">
          <div className="container">
            <SectionHeading title="From our learners" />
            <div className="cards cards--grid">{testimonials.map((t) => <TestimonialCard key={t.name} {...t} />)}</div>
          </div>
        </section>
      )}

      <PartnerCta />

      <CtaSection title={<>Your next <Script>note</Script> starts here.</>} text="Pick an eBook, a course or a class, and begin with one short practice session.">
        <Button to="/courses">Explore courses</Button>
        <Button to="/live-classes" variant="outline">See live classes</Button>
      </CtaSection>
    </>
  )
}
