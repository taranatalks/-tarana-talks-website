import { Link } from 'react-router-dom'
import DetailLayout from './DetailLayout.jsx'
import { DetailSection } from './sections/parts.jsx'
import ComboCard from '../components/ComboCard.jsx'
import ComboCover from '../components/ComboCover.jsx'
import CoverImage from '../components/CoverImage.jsx'
import Banner from '../components/Banner.jsx'
import Button from '../components/Button.jsx'
import SectionHeading from '../components/SectionHeading.jsx'
import { productTypes } from '../content/model.js'
import { useContent } from '../content/ContentProvider.jsx'
import { formatPrice } from '../utils/format.js'

/** The page of one combo offer. Everything about the products comes from the products themselves. */
export default function ComboTemplate({ item }) {
  const { combos } = useContent()
  const money = (n) => formatPrice(n, item.currency)
  const more = combos.filter((c) => c.id !== item.id).slice(0, 3)
  return (
    <DetailLayout
      item={item}
      parent={{ to: '/combos', label: 'Combo Offers' }}
      tags={['Combo offer', `${item.items.length} products`]}
      media={<div className="frame">{item.image ? <Banner item={item} kind="courses" alt={item.title} ratio={16 / 10} /> : <ComboCover item={item} alt={`Covers of ${item.items.map((i) => i.title).join(', ')}`} eager />}</div>}
      buy={{ label: 'Buy Combo', title: 'Get the combo', includes: item.items.map((i) => i.title), promise: 'One payment. Every link comes in one email.' }}
      related={more.length > 0 && (
        <section className="section"><div className="container">
          <SectionHeading title="More combo offers" action={<Button to="/combos" variant="outline">See all combo offers</Button>} />
          <div className={`cards cards--${more.length === 1 ? 'one' : more.length === 2 ? 'pair' : 'grid'}`}>{more.map((c) => <ComboCard key={c.id} item={c} />)}</div>
        </div></section>
      )}
    >
      <DetailSection title="Everything in this combo">
        <ol className="combo-list">
          {item.items.map((i) => (
            <li key={i.id}>
              <CoverImage item={i} className={`combo-list__cover combo-list__cover--${i.type}`} sizes="180px" />
              <div>
                <h3>{i.title}</h3>
                <p className="combo-list__kind">{[i.type === 'ebooks' ? 'eBook' : 'Course', i.level, i.person?.name].filter(Boolean).join(', ')}</p>
                {i.description && <p>{i.description}</p>}
                <p className="combo-list__foot"><span>By itself <strong>{money(i.price)}</strong></span> <Link className="text-link" to={`${productTypes[i.type].base}/${i.slug}`}>See this {productTypes[i.type].noun}<span className="visually-hidden">: {i.title}</span></Link></p>
              </div>
            </li>
          ))}
        </ol>
      </DetailSection>
      {item.longDescription && <DetailSection title="About this combo"><div className="copy">{item.longDescription.split(/\n{2,}/).map((p) => <p key={p}>{p}</p>)}</div></DetailSection>}
      <DetailSection title="What you save">
        <table className="combo-sum"><tbody>
          {item.items.map((i) => <tr key={i.id}><th scope="row">{i.title}</th><td>{money(i.price)}</td></tr>)}
          <tr className="combo-sum__total"><th scope="row">Bought one by one</th><td><s>{money(item.originalPrice)}</s></td></tr>
          <tr className="combo-sum__price"><th scope="row">Combo price</th><td>{money(item.price)}</td></tr>
          <tr className="combo-sum__save"><th scope="row">You save</th><td>{money(item.saved)}{item.offer?.percent > 0 && ` (${item.offer.percent}%)`}</td></tr>
        </tbody></table>
      </DetailSection>
      <DetailSection title="What you receive">
        <ol className="howto">
          <li><h3>Pay once</h3><p>Through Razorpay, with any UPI app, a card or net banking.</p></li>
          <li><h3>Get one email</h3><p>It has a separate link for each of the {item.items.length} products, usually within 10 minutes.</p></li>
          <li><h3>Start learning</h3><p>Each link opens in Google Drive, on your phone, tablet or computer.</p></li>
        </ol>
      </DetailSection>
    </DetailLayout>
  )
}

/** Someone followed a link to a combo that is not on sale any more. */
export function ComboClosed({ item }) {
  return (
    <div className="container page-status">
      <h1>This combo offer is not available now</h1>
      <p>{item.items.length > 0 ? 'You can still get its products one by one:' : 'You can still choose any eBook or course by itself.'}</p>
      {item.items.length > 0 && <ul className="combo-closed">{item.items.map((i) => <li key={i.id}><Link className="text-link" to={`${productTypes[i.type].base}/${i.slug}`}>{i.title}</Link></li>)}</ul>}
      <div className="btn-row"><Button to="/combos">See combo offers</Button><Button to="/ebooks" variant="outline">See eBooks</Button></div>
    </div>
  )
}
