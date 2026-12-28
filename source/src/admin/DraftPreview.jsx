import { useEffect, useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ContentOverride } from '../content/ContentProvider.jsx'
import { resolveContent } from '../content/resolve.js'
import { useAdmin } from './AdminContext.jsx'
import { byPath } from './schemas.js'
import EbookTemplate from '../templates/EbookTemplate.jsx'
import CourseTemplate from '../templates/CourseTemplate.jsx'
import LiveClassTemplate from '../templates/LiveClassTemplate.jsx'
import ComboTemplate from '../templates/ComboTemplate.jsx'

const templates = { ebooks: EbookTemplate, courses: CourseTemplate, liveClasses: LiveClassTemplate, combos: ComboTemplate }

/** The real public template, filled with the saved draft. Only visible inside the dashboard. */
export default function DraftPreview() {
  const { path, id, batchId } = useParams()
  const { content, status } = useAdmin()
  const collection = byPath(path)
  const site = useMemo(() => ({ ...resolveContent(content, { includeDrafts: true }), status: 'ready' }), [content])
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }) }, [id, batchId])
  if (status !== 'ready') return <p className="admin admin-wait" role="status">Loading the preview</p>
  const item = site[collection]?.find((r) => r.id === id)
  const Template = templates[collection]
  const back = batchId ? `/admin/live-classes/${id}/batches/${batchId}` : `/admin/${path}/${id}`
  return (
    <>
      <div className="admin preview-bar"><p>Preview of the {item?.status === 'published' ? 'saved' : 'draft'} page</p><Link to={back} className="btn btn--accent btn--sm">Back to editing</Link></div>
      {item && Template
        ? <ContentOverride value={site}><main><Template item={item} batchSlug={item.batches?.find((b) => b.id === batchId)?.slug} /></main></ContentOverride>
        : <p className="admin admin-wait">This item no longer exists.</p>}
    </>
  )
}
