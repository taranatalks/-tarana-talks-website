import { useEffect } from 'react'
import { useParams } from 'react-router-dom'
import EbookTemplate from '../templates/EbookTemplate.jsx'
import CourseTemplate from '../templates/CourseTemplate.jsx'
import LiveClassTemplate from '../templates/LiveClassTemplate.jsx'
import InstructorTemplate from '../templates/InstructorTemplate.jsx'
import NotFoundPage from './NotFoundPage.jsx'
import ComboTemplate, { ComboClosed } from '../templates/ComboTemplate.jsx'
import Button from '../components/Button.jsx'
import { useContent } from '../content/ContentProvider.jsx'
import { track } from '../utils/shop.js'
import { metaView } from '../utils/meta.js'
import { findBySlug } from '../content/resolve.js'

/** Finds the item for the current URL and hands it to its template. */
const fromSlug = (collection, Template, prop = 'item') =>
  function DetailPage() {
    const { slug, batch } = useParams()
    const content = useContent()
    const item = findBySlug(content[collection], slug)
    const id = prop === 'item' ? item?.id : null
    useEffect(() => { if (id) { track('page_view', id); metaView(collection, item) } }, [id]) // eslint-disable-line
    if (item && (!batch || item.batches?.some((b) => b.slug === batch))) return <Template key={slug} {...{ [prop]: item, batchSlug: batch }} />
    if (content.status === 'loading') return <div className="container page-status" role="status">Loading</div>
    if (content.status === 'error') {
      return (
        <div className="container page-status" role="alert">
          <h1>This page could not be loaded</h1>
          <p>Check your connection, then try again.</p>
          <Button onClick={content.refresh}>Try again</Button>
        </div>
      )
    }
    const closed = collection === 'combos' && findBySlug(content.combosOff, slug)
    if (closed) return <ComboClosed item={closed} />
    return <NotFoundPage />
  }

export const EbookPage = fromSlug('ebooks', EbookTemplate)
export const CoursePage = fromSlug('courses', CourseTemplate)
export const LiveClassPage = fromSlug('liveClasses', LiveClassTemplate)
export const ComboPage = fromSlug('combos', ComboTemplate)
export const InstructorPage = fromSlug('instructors', InstructorTemplate, 'person')
