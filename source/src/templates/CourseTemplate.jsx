import DetailLayout from './DetailLayout.jsx'
import Sections from './sections/index.jsx'
import RelatedItems from './RelatedItems.jsx'
import Banner from '../components/Banner.jsx'
import { levels } from '../data/taxonomy.js'
import VideoPlayer from '../components/VideoPlayer.jsx'
import { youtubeId } from '../utils/youtube.js'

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
  const lecture = youtubeId(item.previewVideoUrl)
  return (
    <DetailLayout
      item={item}
      parent={{ to: '/courses', label: 'Courses' }}
      tags={[item.category]}
      byline={item.person && `with ${item.person.name}`}
      media={
        <div className="frame">
          <Banner item={item} kind="courses" alt={`${item.title} course`} ratio={16 / 10}
            video={lecture && ((image) => <VideoPlayer id={lecture} title={`First lecture of ${item.title}`} label="Watch the first lecture free" note="The full lecture, no sign-up">{image}</VideoPlayer>)} />
          <LevelScale level={item.level} />
        </div>
      }
      facts={[
        item.level && { label: 'Level', value: item.level },
        item.duration && { label: 'Duration', value: item.duration },
        ...(item.facts || []),
      ].filter(Boolean)}
      look={lecture && { label: 'Watch lecture 1 free', video: true }}
      buy={{ label: 'Get this course', title: 'Course pricing', includes: item.includes, promise: 'One payment. The lessons link comes to your email.' }}
      related={<RelatedItems item={item} />}
    >
      <Sections item={item} />
    </DetailLayout>
  )
}
