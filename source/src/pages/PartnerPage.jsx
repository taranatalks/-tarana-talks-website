import WhatsAppButton from '../components/WhatsAppButton.jsx'
import CtaSection from '../components/CtaSection.jsx'
import SectionHeading from '../components/SectionHeading.jsx'
import Script from '../components/Script.jsx'
import Reveal from '../components/Reveal.jsx'
import { asset } from '../utils/links.js'

const who = [
  ['Music instructors', 'You teach regularly, in person or online.'],
  ['Instrument teachers', 'You specialise in one instrument, from tabla to violin.'],
  ['Musicians', 'You perform, and want to pass on what you know.'],
  ['Music educators', 'You teach in a school, college or studio.'],
  ['Digital content creators', 'You already make music lessons or explainers.'],
  ['Workshop organisers', 'You bring learners together around a topic.'],
]
const offers = [
  { title: 'eBooks', text: 'Method books, theory and song collections.', image: '/assets/scene/category-ebooks.webp' },
  { title: 'Online courses', text: 'Recorded lessons arranged into modules.', image: '/assets/scene/category-courses.webp' },
  { title: 'Live classes', text: 'Group or one-to-one teaching online.', image: '/assets/scene/category-live.webp' },
]
const more = [
  { title: 'Digital resources', text: 'Notation, practice sheets and backing tracks.' },
  { title: 'Workshops', text: 'Single sessions on one focused subject.' },
]
const steps = [
  { title: 'Contact us', text: 'Send a message on WhatsApp and introduce yourself.' },
  { title: 'Discuss your offering', text: 'We talk about what you teach, the format, pricing and terms.' },
  { title: 'Complete onboarding', text: 'You share your details and material. We prepare the page.' },
  { title: 'Get your offering published', text: 'You review the page, and it goes live on Tarana Talks.' },
]
const why = [
  { title: 'A page made for your work', text: 'We build your product page for you, in the same design as the rest of the platform.' },
  { title: 'No seller dashboard to learn', text: 'You talk to a person. Changes are made for you when you ask.' },
  { title: 'Room for more than one format', text: 'Start with an eBook and add a course or live class later.' },
  { title: 'Learners who came for music', text: 'Your offering sits beside other music education, not among unrelated products.' },
]

export default function PartnerPage() {
  return (
    <>
      <section className="partner partner--hero">
        <div className="container partner__row">
          <div className="partner__copy">
            <h1>Your Expertise Deserves a Bigger <Script>Stage.</Script></h1>
            <p className="lead">Join Tarana Talks and share your musical knowledge with a growing community of learners.</p>
            <div className="btn-row">
              <WhatsAppButton>Become a Partner</WhatsAppButton>
              <a className="text-link text-link--light" href="#how-it-works" onClick={(e) => {
                e.preventDefault()
                document.getElementById('how-it-works').scrollIntoView({ behavior: 'smooth' })
              }}>How it works</a>
            </div>
          </div>
          <img className="partner__art" src={asset('/assets/scene/stage.webp')} alt="A microphone, guitar and tabla on a round stage" width="1500" height="1300" />
        </div>
      </section>

      <section className="section">
        <div className="container split">
          <SectionHeading title="Who can join?" text="Any instrument, any tradition. What matters is that you can teach it well." />
          <dl className="who">{who.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>
        </div>
      </section>

      <section className="section section--tint">
        <div className="container">
          <SectionHeading title="What can you offer?" />
          <Reveal className="offers">
            {offers.map((o) => (
              <div className="offer" key={o.title}>
                <img src={asset(o.image)} alt="" width="1100" height="900" loading="lazy" />
                <h3>{o.title}</h3><p>{o.text}</p>
              </div>
            ))}
            {more.map((o) => <div className="offer offer--text" key={o.title}><h3>{o.title}</h3><p>{o.text}</p></div>)}
          </Reveal>
        </div>
      </section>

      <section className="section" id="how-it-works">
        <div className="container">
          <SectionHeading title="How it works" text="No forms and no account to create. It starts with a conversation." />
          <ol className="steps">{steps.map((s, i) => <li key={s.title}><span>Step {i + 1}</span><h3>{s.title}</h3><p>{s.text}</p></li>)}</ol>
        </div>
      </section>

      <section className="section why">
        <div className="container why__row">
          <div className="why__intro">
            <h2>Why Tarana Talks?</h2>
            <img src={asset('/assets/scene/hero-guitar.webp')} alt="" loading="lazy" className="why__art" />
          </div>
          <ul className="why__list">{why.map((r) => <li key={r.title}><h3>{r.title}</h3><p>{r.text}</p></li>)}</ul>
        </div>
      </section>

      <CtaSection title="Let's Create Something Musical Together." text="Tell us what you play, what you teach and what you would like to publish." left="keys" right="mic">
        <WhatsAppButton variant="primary">Connect on WhatsApp</WhatsAppButton>
      </CtaSection>
    </>
  )
}
