import SectionHeading from '../components/SectionHeading.jsx'
import ProductCard from '../components/ProductCard.jsx'
import CourseCard from '../components/CourseCard.jsx'
import LiveClassCard from '../components/LiveClassCard.jsx'
import Button from '../components/Button.jsx'
import { productTypes } from '../content/model.js'
import { related } from '../content/resolve.js'
import { useContent } from '../content/ContentProvider.jsx'

const cards = { ebooks: ProductCard, courses: CourseCard, liveClasses: LiveClassCard }

/** Related products of the same type. Suggests courses when there is nothing else of that type yet. */
export default function RelatedItems({ item }) {
  const content = useContent()
  const { type } = item
  let list = related(content[type], item)
  let key = type
  let title = `Related ${productTypes[type].plural}`
  if (!list.length) {
    key = 'courses'
    list = content.courses.filter((c) => c.categoryId === item.categoryId).slice(0, 2)
    title = 'Keep learning between classes'
  }
  if (!list.length) return null
  const Card = cards[key]
  return (
    <section className="section">
      <div className="container">
        <SectionHeading title={title} action={<Button to={productTypes[key].base} variant="outline">See all {productTypes[key].plural}</Button>} />
        <div className={`cards cards--${list.length === 1 ? 'one' : list.length < 3 ? 'pair' : 'grid'} ${key === 'ebooks' ? 'cards--books' : ''}`}>
          {list.map((i) => <Card key={i.id} item={i} />)}
        </div>
      </div>
    </section>
  )
}
