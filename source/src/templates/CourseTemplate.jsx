import { Play } from 'lucide-react'
import DetailLayout from './DetailLayout.jsx'
import Sections from './sections/index.jsx'
import RelatedItems from './RelatedItems.jsx'
import CoverImage from '../components/CoverImage.jsx'
import { levels } from '../data/taxonomy.js'
import { isWebLink } from '../content/model.js'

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
  const image = <CoverImage item={item} alt={`${item.title} course`} ratio="16 / 10" eager />
  return (
    <DetailLayout
      item={item}
      parent={{ to: '/courses', label: 'Courses' }}
      tags={['Online course', item.category]}
      byline={item.person && `with ${item.person.name}`}
      media={
        <div className="frame">
          {isWebLink(item.previewVideoUrl)
            ? <a href={item.previewVideoUrl} target="_blank" rel="noopener noreferrer">{image}<span className="frame__play"><Play size={20} fill="currentColor" aria-hidden="true" /> Watch preview</span></a>
            : image}
          <LevelScale level={item.level} />
        </div>
      }
      facts={[
        item.level && { label: 'Level', value: item.level },
        item.duration && { label: 'Duration', value: item.duration },
        ...(item.facts || []),
      ].filter(Boolean)}
      buy={{ label: 'Get this course', title: 'Course pricing', includes: item.includes }}
      related={<RelatedItems item={item} />}
    >
      <Sections item={item} />
    </DetailLayout>
  )
}
