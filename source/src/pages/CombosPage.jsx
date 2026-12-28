import { pic } from '../utils/images.js'
import PageHero from '../components/PageHero.jsx'
import Button from '../components/Button.jsx'
import ComboCard from '../components/ComboCard.jsx'
import { useContent } from '../content/ContentProvider.jsx'

export default function CombosPage() {
  const { combos, status } = useContent()
  return (
    <>
      <PageHero title="Learn more, pay less" text="Our eBooks and courses, put together for one lower price. One payment, and every link comes in one email."
        art={<img {...pic('/assets/scene/category-ebooks.webp', '(max-width: 720px) 70vw, 420px')} alt="" width="1100" height="900" />} />
      <section className="section">
        <div className="container">
          <h2 className="visually-hidden">All combo offers</h2>
          {combos.length ? <div className={`cards cards--${combos.length === 1 ? 'one' : combos.length === 2 ? 'pair' : 'grid'}`}>{combos.map((i) => <ComboCard key={i.id} item={i} />)}</div>
            : status === 'loading' ? <p className="loading" role="status">Loading combo offers</p>
              : <div className="empty"><h3>No combo offers right now</h3><p>You can still choose any eBook or course by itself.</p><div className="btn-row"><Button to="/ebooks">See eBooks</Button><Button to="/courses" variant="outline">See courses</Button></div></div>}
        </div>
      </section>
    </>
  )
}
