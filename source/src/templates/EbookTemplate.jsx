import DetailLayout from './DetailLayout.jsx'
import Sections from './sections/index.jsx'
import RelatedProduct from './RelatedProduct.jsx'
import Book3D from '../components/Book3D.jsx'
import { languageName } from '../data/languages.js'

/** Master template for every eBook. Section order is in layouts.js. */
export default function EbookTemplate({ item }) {
  // The languages on sale are the truth, whatever was typed under Quick facts.
  const spoken = (item.languages || []).map((l) => languageName(l.code)).join(' and ')
  const facts = (item.facts || []).map((f) => (spoken && /^language$/i.test(f.label?.trim()) ? { ...f, value: spoken } : f))
  if (item.level) facts.splice(2, 0, { label: 'Level', value: item.level })
  return (
    <DetailLayout
      item={item}
      parent={{ to: '/ebooks', label: 'eBooks' }}
      tags={[item.category]}
      byline={item.person && `by ${item.person.name}`}
      media={<Book3D book={item} size="lg" eager />}
      facts={facts}
      preview={item.preview}
      noun="eBook"
      buy={{ label: 'Buy eBook', title: 'Get the eBook', includes: item.includes, promise: 'One payment. The PDF link comes to your email.' }}
      related={<RelatedProduct item={item} />}
    >
      <Sections item={item} />
    </DetailLayout>
  )
}
