import PageHero from '../components/PageHero.jsx'
import Catalogue from '../components/Catalogue.jsx'
import ProductCard from '../components/ProductCard.jsx'
import Book3D from '../components/Book3D.jsx'
import Button from '../components/Button.jsx'
import PartnerCta from '../components/PartnerCta.jsx'
import Reveal from '../components/Reveal.jsx'
import { asset } from '../utils/links.js'
import { categoriesFor, featured } from '../content/resolve.js'
import { useContent } from '../content/ContentProvider.jsx'

export default function EbooksPage() {
  const content = useContent()
  const { ebooks } = content
  const picks = featured(ebooks)
  // The page samples come from the newest featured eBook that has preview images.
  const spotlight = picks.find((b) => b.previewPages.length > 0)
  return (
    <>
      <PageHero title="Music, on the page" text="eBooks and practice material you can open beside your instrument, with clear notation and a sensible order."
        art={picks.length > 0 && <div className="book-fan">{picks.slice(0, 2).map((b, i) => <Book3D key={b.id} book={b} size="lg" eager tilt={i ? 'right' : 'left'} />)}</div>} />
      <section className="section">
        <div className="container">
          <div className="intro">
            <h2>Find your next eBook</h2>
            <p>Each eBook covers one area of music properly: note patterns, raags, theory or songs. Choose a category to narrow the list, or search for a topic.</p>
          </div>
          <Catalogue status={content.status} items={ebooks} noun="eBook" nounPlural="eBooks" layout={ebooks.length < 3 ? 'pair cards--books' : 'grid cards--books'}
            filters={[{ key: 'category', label: 'Category', options: categoriesFor(content, 'ebooks') }]}
            renderItem={(i) => <ProductCard key={i.id} item={i} />} />
        </div>
      </section>
      {spotlight && (
        <section className="section section--tint">
          <Reveal className="container spotlight">
            <div className="spotlight__pages">
              {spotlight.previewPages.slice(-2).map((p) => <img key={p.imageId} src={asset(p.image)} alt={`Page from ${spotlight.title}: ${p.caption}`} width="900" height="1200" loading="lazy" />)}
            </div>
            <div>
              <h2>Look inside the {spotlight.title}</h2>
              <p className="lead">{spotlight.longDescription || spotlight.description}</p>
              <Button to={`/ebooks/${spotlight.slug}`}>See the {spotlight.title}</Button>
            </div>
          </Reveal>
        </section>
      )}
      <PartnerCta compact title="Written something musicians could use?" text="Publish your eBook, notation or practice material with Tarana Talks. Tell us about it and we will help you prepare the page." />
    </>
  )
}
