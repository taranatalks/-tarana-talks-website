import DetailLayout from './DetailLayout.jsx'
import Sections from './sections/index.jsx'
import RelatedItems from './RelatedItems.jsx'
import Book3D from '../components/Book3D.jsx'

/** Master template for every eBook. Section order is in layouts.js. */
export default function EbookTemplate({ item }) {
  const facts = [...(item.facts || [])]
  if (item.level) facts.splice(2, 0, { label: 'Level', value: item.level })
  return (
    <DetailLayout
      item={item}
      parent={{ to: '/ebooks', label: 'eBooks' }}
      tags={['eBook', item.category]}
      byline={item.person && `by ${item.person.name}`}
      media={<Book3D book={item} size="lg" eager />}
      facts={facts}
      buy={{ label: 'Buy eBook', title: 'Get the eBook', includes: item.includes }}
      related={<RelatedItems item={item} />}
    >
      <Sections item={item} />
    </DetailLayout>
  )
}
