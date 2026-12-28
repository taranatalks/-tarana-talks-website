import DetailLayout from './DetailLayout.jsx'
import Sections from './sections/index.jsx'
import RelatedProduct from './RelatedProduct.jsx'
import Banner from '../components/Banner.jsx'
import { levels } from '../data/taxonomy.js'
import { VideoPreview } from '../components/FreePreview.jsx'

/** Three-step indicator, so visitors can place the course at a glance. */
function LevelScale({ level }) {
  if (!levels.includes(level)) return null
  return (
    <ol className="level-scale" aria-label={`Level: ${level}`}>
      {levels.map((l) => <li key={l} className={l === level ? 'is-current' : ''}>{l}</li>)}
    </ol>
  )
}

/** Master template for every course. Section order is in layouts.js. */
export default function CourseTemplate({ item }) {
  // A video plays in the large picture, which is the first thing on the page. Any other preview sits under the price.
  const video = item.preview?.type === 'video' && item.preview
  return (
    <DetailLayout
      item={item}
      parent={{ to: '/courses', label: 'Courses' }}
      tags={[item.category]}
      byline={item.person && `with ${item.person.name}`}
      media={
        <div className="frame">
          <Banner item={item} kind="courses" alt={`${item.title} course`} ratio={16 / 10}
            video={video && ((image) => <VideoPreview preview={video} title={item.title} first="Watch the first lecture free" small="Free preview, no sign-up" cover={image} />)} />
          {video?.note && <p className="preview-note">{video.note}</p>}
          <LevelScale level={item.level} />
        </div>
      }
      facts={[
        item.level && { label: 'Level', value: item.level },
        item.duration && { label: 'Duration', value: item.duration },
        ...(item.facts || []),
      ].filter(Boolean)}
      preview={!video && item.preview}
      noun="course"
      watch={video && 'Watch free'}
      buy={{ label: 'Get this course', title: 'Course pricing', includes: item.includes, promise: 'One payment. The lessons link comes to your email.' }}
      related={<RelatedProduct item={item} />}
    >
      <Sections item={item} />
    </DetailLayout>
  )
}
