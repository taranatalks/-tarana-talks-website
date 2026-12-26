import { Link } from 'react-router-dom'
import PageHero from '../components/PageHero.jsx'
import BusinessTrust from '../components/BusinessTrust.jsx'
import { useContent } from '../content/ContentProvider.jsx'

export default function AboutPage() {
  const { pages } = useContent()
  const founder = pages?.founder
  return (
    <>
      <PageHero title="About Tarana Talks" text="A music education platform for eBooks, online courses and live classes, made by people who teach and play." />
      <section className="section">
        <div className="container prose">
          <div>
            <h2>What we offer</h2>
            <ul>
              <li><Link className="text-link" to="/ebooks">Music eBooks</Link> with practice material you can keep on your music stand.</li>
              <li><Link className="text-link" to="/courses">Recorded courses</Link> with lessons in a clear order, to follow at your own pace.</li>
              <li><Link className="text-link" to="/live-classes">Live online classes</Link> with a teacher who hears you play and responds.</li>
            </ul>
          </div>
          {founder && <div><h2>Who runs it</h2><p>Tarana Talks was founded by {founder.title}. <Link className="text-link" to="/founder">Read the founder's story</Link>.</p></div>}
          <div><h2>For teachers and musicians</h2><p>Independent educators can publish eBooks, courses and classes with us. <Link className="text-link" to="/become-a-partner">See how partnership works</Link>.</p></div>
          <div><h2>Reach us</h2><p>Our email, phone and WhatsApp are on the <Link className="text-link" to="/contact">contact page</Link>.</p></div>
        </div>
      </section>
      <BusinessTrust />
    </>
  )
}
